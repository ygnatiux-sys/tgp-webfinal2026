// src/components/atlas/AtlasPilotApp.tsx
// Cabina unificada de salas del Atlas TGP (FASE 1.5):
// - Sistema Material You (Modo Noche calmado + Modo Día pastel) con interruptor Sol / Luna.
// - Lienzo 100% full-bleed fijo detrás (cero saltos de cámara); barra superior y riel izquierdo flotan
//   por encima con ocultamiento progresivo tras 3,5 s y reaparición con retardo intencional de 280 ms.
// - Salvaguardas: nunca ocultar con popovers/cajones abiertos, desactivado en táctiles, botón Fijar/Soltar.
// - Fetch a /api/v1/puzzles/:slug con credentials: 'include' (sin puertas traseras).

import React, { useState, useEffect, useRef, Suspense, lazy, useMemo, useCallback } from 'react';
import mapa08Data from '../../data/atlas/mapa-08-cards.json';
import mapa08Geo from '../../data/atlas/mapa-08-geo.geojson?raw';
import { getAtlasHomeHref, getAtlasSalaHref } from '../../lib/atlasNavigation';
import { ATLAS_SALAS_CATALOG, getAtlasSalaBySlug } from '../../data/atlas/atlas-salas-catalog';
import {
  fromMapa08Json,
  fromD1PuzzlePayload,
  type AtlasGraphData,
  type AtlasEntityNode
} from '../../lib/atlasGraphAdapter';
import { getAtlasTheme, toggleAtlasTheme, type AtlasTheme } from '../../lib/atlasTheme';
import { AtlasLocalEntityPlate } from './AtlasLocalEntityPlate';
import { EntityGalleryViewer } from '../shared/EntityGalleryViewer';
import { extractPrimaryReadingOrder, extractRoomBibliography } from './lenses/bookgramLayout';
import { buildNodeContrast } from './lenses/tensionLayout';
import { buildTraceSynthesis, type TraceDepthMode } from './lenses/flowsintTrace';
import {
  DEFAULT_FACET_FILTER,
  DOMINIO_LABELS,
  ESCALON_FILTER_OPTIONS,
  ESTATUTO_LABELS,
  SOPORTE_LABELS,
  extractRoomFacets,
  isFacetFilterActive,
  type FacetFilterState
} from './lenses/facetFilters';
import { CriticalDispatchCard } from './lenses/CriticalDispatchCard';

const CausalFlowCanvas = lazy(() =>
  import('../visual-core/CausalFlowCanvas').then((m) => ({ default: m.CausalFlowCanvas }))
);
const CleanGeoMap = lazy(() =>
  import('../visual-core/CleanGeoMap').then((m) => ({ default: m.CleanGeoMap }))
);
const AtlasMagnitudesD3 = lazy(() =>
  import('./AtlasMagnitudesD3').then((m) => ({ default: m.AtlasMagnitudesD3 }))
);
const AtlasInstitucionalCytoscape = lazy(() =>
  import('./AtlasInstitucionalCytoscape').then((m) => ({ default: m.AtlasInstitucionalCytoscape }))
);
const AtlasRadiografiaSigma = lazy(() =>
  import('./AtlasRadiografiaSigma').then((m) => ({ default: m.AtlasRadiografiaSigma }))
);
const AtlasEpochGallery = lazy(() =>
  import('./lenses/AtlasEpochGallery').then((m) => ({ default: m.AtlasEpochGallery }))
);

type AtlasTab = 'causal-geo' | 'geo-full' | 'd3-sankey' | 'cytoscape' | 'sigma';
type RightDrawerMode = 'none' | 'territorio' | 'expediente' | 'bibliografia' | 'contraste' | 'sintesis';

export type AtlasLensId =
  | 'causal'
  | 'flowsint'
  | 'brober'
  | 'chartdb'
  | 'doubleloop'
  | 'ameliorate'
  | 'bookgram'
  | 'epoch-gallery';

const ATLAS_LENSES: Array<{ id: AtlasLensId; label: string; desc: string; ready: boolean }> = [
  { id: 'causal', label: 'Mapa causal base', desc: 'Carriles paralelos y zoom semántico', ready: true },
  { id: 'flowsint', label: 'Expediente forense', desc: 'Foco de vecindario y línea temporal', ready: true },
  { id: 'brober', label: 'Galería visual', desc: 'Láminas fotográficas de archivo', ready: true },
  { id: 'epoch-gallery', label: 'Galería epocal', desc: 'Lectura cronológica en fichas Bento sin líneas cruzadas', ready: true },
  { id: 'chartdb', label: 'Esquema de atributos', desc: 'Fichas-tabla estructuradas por campos', ready: true },
  { id: 'doubleloop', label: 'Fuerzas e impacto', desc: 'Árbol causal horizontal y nodos bisagra', ready: true },
  { id: 'ameliorate', label: 'Tensiones y tesis', desc: 'Rupturas, críticas, continuidades y evidencia', ready: true },
  { id: 'bookgram', label: 'Lecturas y fuentes', desc: 'Constelación bibliográfica y obras primarias', ready: true },
];

const MAPA08_GRAPH_DATA: AtlasGraphData = fromMapa08Json(mapa08Data, mapa08Geo);
const AUTO_HIDE_MS = 3500;
const EDGE_REVEAL_DELAY_MS = 280;

function resolveSlugFromLocation(propSlug?: string): string {
  if (propSlug) return propSlug.toLowerCase();
  if (typeof window === 'undefined') return 'la-expansion-ultramarina';
  const match = window.location.pathname.match(/\/sala\/([a-z0-9-]+)/i);
  if (match?.[1]) return match[1].toLowerCase();
  return 'la-expansion-ultramarina';
}

interface AtlasPilotAppProps {
  backHref?: string;
  salaSlug?: string;
  salaTitle?: string;
}

export const AtlasPilotApp: React.FC<AtlasPilotAppProps> = ({
  backHref,
  salaSlug,
  salaTitle,
}) => {
  const activeSlug = useMemo(() => resolveSlugFromLocation(salaSlug), [salaSlug]);
  const isLocalMapa08 =
    activeSlug === 'la-expansion-ultramarina' || activeSlug === 'mapa-08-expansion-ultramarina';
  const catalogMeta = useMemo(() => getAtlasSalaBySlug(activeSlug), [activeSlug]);

  const [homeHref, setHomeHref] = useState<string>(backHref || '/atlas/');
  const [theme, setTheme] = useState<AtlasTheme>(() => getAtlasTheme());
  const [graphData, setGraphData] = useState<AtlasGraphData | null>(() =>
    isLocalMapa08 ? MAPA08_GRAPH_DATA : null
  );
  const [loading, setLoading] = useState<boolean>(!isLocalMapa08);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AtlasTab>('causal-geo');
  const [lensId, setLensId] = useState<AtlasLensId>('causal');
  const [perspective, setPerspective] = useState<string>('todos');
  const [selectedCard, setSelectedCard] = useState<AtlasEntityNode | null>(() =>
    isLocalMapa08 ? MAPA08_GRAPH_DATA.nodes[8] || MAPA08_GRAPH_DATA.nodes[0] || null : null
  );
  const [rightDrawer, setRightDrawer] = useState<RightDrawerMode>('none');
  const [lensesOpen, setLensesOpen] = useState<boolean>(false);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [cleanCanvas, setCleanCanvas] = useState<boolean>(false);
  const [localPlateNode, setLocalPlateNode] = useState<AtlasEntityNode | null>(null);
  const [activeSourceFilter, setActiveSourceFilter] = useState<string | null>(null);
  const [bibliographyTab, setBibliographyTab] = useState<'frecuencia' | 'ruta'>('frecuencia');
  const [focusNodeRequest, setFocusNodeRequest] = useState<{ id: string; seq: number } | null>(null);
  const [traceSynthesisDepth, setTraceSynthesisDepth] = useState<TraceDepthMode>(1);
  const [facetFilter, setFacetFilter] = useState<FacetFilterState>(DEFAULT_FACET_FILTER);

  // Barra superior fija por defecto (desanclable desde el riel izquierdo o con Lienzo limpio)
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(false);
  const [chromePinned, setChromePinned] = useState<boolean>(true);
  const [chromeVisible, setChromeVisible] = useState<boolean>(true);
  const interactiveSalas = useMemo(
    () => ATLAS_SALAS_CATALOG.filter((s) => s.estado === 'interactiva'),
    []
  );
  const chromeHoveredRef = useRef<boolean>(false);
  const hideTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);

  const hasOpenOverlay = lensesOpen || filtersOpen || rightDrawer !== 'none';

  useEffect(() => {
    setHomeHref(getAtlasHomeHref());
    if (typeof window !== 'undefined' && window.matchMedia) {
      setIsTouchDevice(window.matchMedia('(pointer: coarse)').matches);
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (isTouchDevice || chromePinned || hasOpenOverlay || cleanCanvas || chromeHoveredRef.current) {
      return;
    }
    hideTimerRef.current = window.setTimeout(() => {
      if (!chromeHoveredRef.current) {
        setChromeVisible(false);
      }
    }, AUTO_HIDE_MS);
  }, [isTouchDevice, chromePinned, hasOpenOverlay, cleanCanvas]);

  useEffect(() => {
    if (isTouchDevice || chromePinned || hasOpenOverlay) {
      clearTimers();
      setChromeVisible(true);
      return;
    }
    if (!cleanCanvas) {
      scheduleAutoHide();
    }
    return clearTimers;
  }, [isTouchDevice, chromePinned, hasOpenOverlay, cleanCanvas, scheduleAutoHide, clearTimers]);

  const handleChromeMouseEnter = () => {
    chromeHoveredRef.current = true;
    clearTimers();
    setChromeVisible(true);
  };

  const handleChromeMouseLeave = () => {
    chromeHoveredRef.current = false;
    scheduleAutoHide();
  };

  const handleEdgeSensorEnter = () => {
    if (cleanCanvas || chromeVisible) return;
    if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current);
    revealTimerRef.current = window.setTimeout(() => {
      setChromeVisible(true);
    }, EDGE_REVEAL_DELAY_MS);
  };

  const handleEdgeSensorLeave = () => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  };

  // Carga dinámica desde Cloudflare D1 con credentials: 'include' (compatible con Zero Trust Access)
  useEffect(() => {
    if (isLocalMapa08) {
      setGraphData(MAPA08_GRAPH_DATA);
      setSelectedCard(MAPA08_GRAPH_DATA.nodes[8] || MAPA08_GRAPH_DATA.nodes[0] || null);
      setLoading(false);
      setErrorMsg(null);
      return;
    }

    let alive = true;
    setLoading(true);
    setErrorMsg(null);
    setActiveTab('causal-geo');
    setPerspective('todos');
    setRightDrawer('none');
    setLensesOpen(false);

    fetch(`/api/v1/puzzles/${encodeURIComponent(activeSlug)}`, { credentials: 'include' })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error || `No se pudo cargar la sala "${activeSlug}".`);
        }
        return json;
      })
      .then((payload) => {
        if (!alive) return;
        const adapted = fromD1PuzzlePayload(payload, salaTitle || catalogMeta?.titulo);
        setGraphData(adapted);
        setSelectedCard(adapted.nodes[0] || null);
        if (typeof document !== 'undefined') {
          document.title = `${adapted.titulo} · TGP Atlas`;
        }
      })
      .catch((err) => {
        if (!alive) return;
        setErrorMsg(err?.message || 'Error consultando los datos de esta sala.');
        setGraphData(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [activeSlug, isLocalMapa08, salaTitle, catalogMeta?.titulo]);

  // Cerrar cajón derecho, ficha local o popover de lentes con tecla Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLocalPlateNode(null);
        setRightDrawer('none');
        setLensesOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (activeTab !== 'causal-geo' && lensesOpen) {
      setLensesOpen(false);
    }
  }, [activeTab, lensesOpen]);

  const capabilities = graphData?.capabilities || {
    hasGeo: false,
    hasFlows: false,
    hasInstitutional: false
  };

  const visibleTabs = useMemo(() => {
    const tabs: Array<{ id: AtlasTab; label: string }> = [
      { id: 'causal-geo', label: 'Mapa causal' }
    ];
    if (capabilities.hasGeo) tabs.push({ id: 'geo-full', label: 'Territorio' });
    if (capabilities.hasFlows) tabs.push({ id: 'd3-sankey', label: 'Flujos' });
    if (capabilities.hasInstitutional) tabs.push({ id: 'cytoscape', label: 'Institucional' });
    tabs.push({ id: 'sigma', label: 'Red de vínculos' });
    return tabs;
  }, [capabilities.hasGeo, capabilities.hasFlows, capabilities.hasInstitutional]);

  const toggleDrawer = (mode: Exclude<RightDrawerMode, 'none'>) => {
    setLensesOpen(false);
    setRightDrawer((prev) => (prev === mode ? 'none' : mode));
  };

  const handleSelectTab = (nextTab: AtlasTab) => {
    setActiveTab(nextTab);
    setLensesOpen(false);
    if (nextTab !== 'causal-geo') {
      setRightDrawer('none');
    }
  };

  const handleToggleTheme = () => {
    setTheme(toggleAtlasTheme());
  };

  const isLensesAvailable = activeTab === 'causal-geo';
  // Limpieza automática al cambiar de lente o de sala (evitar filtros o cajones huérfanos)
  useEffect(() => {
    if (lensId !== 'bookgram') {
      setActiveSourceFilter(null);
      setRightDrawer((prev) => (prev === 'bibliografia' ? 'none' : prev));
    }
    if (lensId !== 'ameliorate') {
      setRightDrawer((prev) => (prev === 'contraste' ? 'none' : prev));
    }
    if (lensId !== 'flowsint') {
      setRightDrawer((prev) => (prev === 'sintesis' ? 'none' : prev));
    }
  }, [lensId]);

  useEffect(() => {
    setActiveSourceFilter(null);
    setBibliographyTab('frecuencia');
    setTraceSynthesisDepth(1);
    setFacetFilter(DEFAULT_FACET_FILTER);
    setRightDrawer((prev) =>
      prev === 'bibliografia' || prev === 'contraste' || prev === 'sintesis' ? 'none' : prev
    );
  }, [activeSlug]);

  useEffect(() => {
    if (!selectedCard && (rightDrawer === 'contraste' || rightDrawer === 'sintesis')) {
      setRightDrawer('none');
    }
  }, [selectedCard, rightDrawer]);

  const jumpToNode = useCallback((node: AtlasEntityNode) => {
    setSelectedCard(node);
    setFocusNodeRequest({ id: node.id, seq: Date.now() });
  }, []);

  const cards = graphData?.nodes || [];
  const edges = graphData?.edges || [];
  const roomFacets = useMemo(() => extractRoomFacets(cards), [cards]);
  const hasActiveFacets = isFacetFilterActive(facetFilter);
  const bibliographyData = useMemo(() => extractRoomBibliography(cards, edges), [cards, edges]);
  const primaryReadingOrder = useMemo(
    () => extractPrimaryReadingOrder(cards, bibliographyData.nodeMeta),
    [cards, bibliographyData.nodeMeta]
  );
  const nodeContrast = useMemo(
    () => (selectedCard ? buildNodeContrast(selectedCard.id, cards, edges) : null),
    [selectedCard, cards, edges]
  );
  const traceSynthesis = useMemo(
    () =>
      selectedCard
        ? buildTraceSynthesis(selectedCard.id, cards, edges, traceSynthesisDepth)
        : null,
    [selectedCard, cards, edges, traceSynthesisDepth]
  );
  const perspectives = graphData?.perspectives || [{ id: 'todos', label: 'Todos' }];
  const displayTitle = graphData?.titulo || salaTitle || catalogMeta?.titulo || activeSlug.replace(/-/g, ' ');
  const showChrome = !cleanCanvas && (chromeVisible || chromePinned || hasOpenOverlay || isTouchDevice);

  return (
    <div className="atlas-root relative w-screen h-screen bg-[var(--atlas-bg)] text-[var(--atlas-text)] font-['Plus_Jakarta_Sans',sans-serif] overflow-hidden">
      {/* LIENZO FULL-BLEED FIJO AL 100% DEL VIEWPORT (CERO SALTOS DE CÁMARA) */}
      <main className="absolute inset-0 w-full h-full">
        {loading ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-xs text-[var(--atlas-muted)]">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--atlas-accent)] animate-pulse" />
            <span>Cargando sala «{displayTitle}»…</span>
          </div>
        ) : errorMsg || !graphData ? (
          <div className="w-full h-full flex items-center justify-center p-6">
            <div
              className="max-w-md w-full rounded-[22px] bg-[var(--atlas-surface)] border border-[color:var(--atlas-border)] p-7 text-center space-y-4"
              style={{ boxShadow: 'var(--atlas-shadow)' }}
            >
              <h2 className="font-['Gloock',serif] text-2xl text-[var(--atlas-text-strong)]">
                Sala no disponible todavía
              </h2>
              <p className="text-sm text-[var(--atlas-muted)] leading-relaxed">
                {errorMsg || 'Esta sala aún no tiene nodos aprobados para mostrar en el Atlas.'}
              </p>
              <a
                href={homeHref}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--atlas-accent)] hover:bg-[var(--atlas-accent-strong)] text-[var(--atlas-accent-ink)] text-xs font-semibold transition-colors no-underline"
              >
                ← Volver a todas las salas
              </a>
            </div>
          </div>
        ) : cards.length === 0 ? (
          <div className="w-full h-full flex items-center justify-center p-6">
            <div
              className="max-w-md w-full rounded-[22px] bg-[var(--atlas-surface)] border border-[color:var(--atlas-border)] p-7 text-center space-y-4"
              style={{ boxShadow: 'var(--atlas-shadow)' }}
            >
              <h2 className="font-['Gloock',serif] text-2xl text-[var(--atlas-text-strong)]">{displayTitle}</h2>
              <p className="text-sm text-[var(--atlas-muted)]">
                Esta sala existe en D1 pero todavía no tiene vínculos aprobados para graficar.
              </p>
              <a
                href={homeHref}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--atlas-accent)] hover:bg-[var(--atlas-accent-strong)] text-[var(--atlas-accent-ink)] text-xs font-semibold transition-colors no-underline"
              >
                ← Volver al Atlas
              </a>
            </div>
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center text-xs text-[var(--atlas-muted)]">
                Cargando sala interactiva…
              </div>
            }
          >
            {activeTab === 'causal-geo' && lensId === 'epoch-gallery' && (
              <AtlasEpochGallery
                salaSlug={activeSlug}
                salaTitle={displayTitle}
                cards={cards}
                edges={edges}
                perspective={perspective}
                facetFilter={facetFilter}
                selectedId={selectedCard?.id || null}
                onSelectCard={(card) => {
                  setSelectedCard(card);
                  if (!cleanCanvas) {
                    setRightDrawer('expediente');
                  }
                }}
              />
            )}

            {activeTab === 'causal-geo' && lensId !== 'epoch-gallery' && (
              <div className="w-full h-full">
                <CausalFlowCanvas
                  cards={cards}
                  edges={edges}
                  perspective={perspective}
                  selectedId={selectedCard?.id || null}
                  lensId={lensId}
                  cleanCanvas={cleanCanvas}
                  salaTitle={displayTitle}
                  facetFilter={facetFilter}
                  activeSourceFilter={activeSourceFilter}
                  focusNodeRequest={focusNodeRequest}
                  onClearSourceFilter={() => setActiveSourceFilter(null)}
                  onOpenBibliography={() =>
                    setRightDrawer((prev) => (prev === 'bibliografia' ? 'none' : 'bibliografia'))
                  }
                  onOpenContrast={() =>
                    setRightDrawer((prev) => (prev === 'contraste' ? 'none' : 'contraste'))
                  }
                  onOpenTraceSynthesis={(depth) => {
                    setTraceSynthesisDepth(depth);
                    setRightDrawer((prev) => (prev === 'sintesis' ? 'none' : 'sintesis'));
                  }}
                  onTraceDepthChange={(depth) => setTraceSynthesisDepth(depth)}
                  onClearSelection={() => setSelectedCard(null)}
                  onSelectCard={(card) => {
                    const enriched = cards.find((c) => c.id === card.id) || (card as AtlasEntityNode);
                    setSelectedCard(enriched);
                    if (lensId !== 'flowsint' && !cleanCanvas && rightDrawer === 'none') {
                      setRightDrawer('expediente');
                    }
                  }}
                />
              </div>
            )}

            {activeTab === 'geo-full' && graphData.geojson && (
              <CleanGeoMap
                geojson={graphData.geojson}
                perspective={perspective as any}
                focusCoords={selectedCard?.coords || null}
                focusLabel={selectedCard ? `${selectedCard.portName}${selectedCard.year ? ` (${selectedCard.year})` : ''}` : undefined}
                onSelectNodeId={(nid) => {
                  const found = cards.find((c) => c.id === nid);
                  if (found) setSelectedCard(found);
                }}
              />
            )}

            {activeTab === 'd3-sankey' && capabilities.hasFlows && <AtlasMagnitudesD3 />}
            {activeTab === 'cytoscape' && capabilities.hasInstitutional && (
              <AtlasInstitucionalCytoscape cards={cards} edges={edges} />
            )}
            {activeTab === 'sigma' && <AtlasRadiografiaSigma cards={cards} edges={edges} />}
          </Suspense>
        )}
      </main>

      {/* SENSORES INVISIBLES DE BORDE (retardo intencional 280 ms para reaparición sin disparos accidentales) */}
      {!showChrome && !cleanCanvas && !isTouchDevice && (
        <>
          <div
            onMouseEnter={handleEdgeSensorEnter}
            onMouseLeave={handleEdgeSensorLeave}
            className="fixed top-0 inset-x-0 h-5 z-30"
            aria-hidden="true"
          />
          <div
            onMouseEnter={handleEdgeSensorEnter}
            onMouseLeave={handleEdgeSensorLeave}
            className="fixed inset-y-0 left-0 w-5 z-30"
            aria-hidden="true"
          />
        </>
      )}

      {/* CABECERA FLOTANTE SUPERPUESTA (opacity + pointer-events sin mover el lienzo) */}
      {!cleanCanvas && (
        <header
          onMouseEnter={handleChromeMouseEnter}
          onMouseLeave={handleChromeMouseLeave}
          className={`absolute top-0 inset-x-0 z-30 px-3.5 sm:px-5 py-2.5 bg-[var(--atlas-surface-glass)] backdrop-blur-xl border-b border-[color:var(--atlas-border)] flex flex-wrap items-center justify-between gap-3 transition-opacity duration-500 ${
            showChrome ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-wrap">
            <a
              href={homeHref}
              title="Volver al portal de Salas, Mapa Macro y Ensayos"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)] text-xs font-medium text-[var(--atlas-text-strong)] hover:text-[var(--atlas-accent)] transition-colors shrink-0 no-underline"
            >
              <span aria-hidden="true">←</span>
              <span>Macro &amp; Ensayos</span>
            </a>

            {/* Selector rápido de Sala */}
            <label className="inline-flex items-center gap-1.5 min-w-0">
              <span className="sr-only">Cambiar de sala</span>
              <select
                aria-label="Cambiar de sala del Atlas"
                value={activeSlug}
                onChange={(e) => {
                  const targetSlug = e.target.value;
                  if (!targetSlug || targetSlug === activeSlug) return;
                  window.location.href = getAtlasSalaHref(targetSlug);
                }}
                className="max-w-[190px] sm:max-w-[260px] truncate px-3 py-1.5 rounded-full bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] focus:border-[color:var(--atlas-accent)] text-xs sm:text-[13px] font-['Gloock',serif] text-[var(--atlas-text-strong)] outline-none cursor-pointer"
              >
                {!interactiveSalas.some((s) => s.slug === activeSlug) && (
                  <option value={activeSlug}>{displayTitle}</option>
                )}
                {interactiveSalas.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.titulo}
                  </option>
                ))}
              </select>
            </label>

            {/* Selector rápido de Lente (sin recargar) */}
            {activeTab === 'causal-geo' && (
              <label className="inline-flex items-center gap-1.5">
                <span className="sr-only">Cambiar lente de lectura</span>
                <select
                  aria-label="Cambiar lente de lectura"
                  value={lensId}
                  onChange={(e) => setLensId(e.target.value as AtlasLensId)}
                  className="max-w-[175px] sm:max-w-[210px] truncate px-3 py-1.5 rounded-full bg-[var(--atlas-accent-soft)] border border-[color:var(--atlas-accent-border)] text-xs font-medium text-[var(--atlas-accent)] outline-none cursor-pointer"
                >
                  {ATLAS_LENSES.filter((l) => l.ready).map((l) => (
                    <option key={l.id} value={l.id} className="bg-[var(--atlas-surface)] text-[var(--atlas-text-strong)]">
                      Lente: {l.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Enlace rápido a Grafo junto al encabezado de la sala */}
            {!isLocalMapa08 && (
              <a
                href={`https://grafo.thegreatpuzzleproject.com/?puzzle=${encodeURIComponent(activeSlug)}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir esta sala en el taller analítico de grafo.thegreatpuzzleproject.com"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-accent-soft)] border border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)] text-[11.5px] font-medium text-[var(--atlas-accent)] transition-colors shrink-0 no-underline"
              >
                <span>Abrir en Grafo</span>
                <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filtro rápido por escalón de fuente (solo en salas con feed_despacho) */}
            {roomFacets.hasFeedDespacho && (
              <div
                role="group"
                aria-label="Filtrar por escalón de fuente"
                className="inline-flex items-center gap-1 p-0.5 rounded-full bg-[#222413]/90 border border-[#8E8B70]/35"
              >
                {ESCALON_FILTER_OPTIONS.map((opt) => {
                  const active = facetFilter.escalon === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setFacetFilter((prev) => ({ ...prev, escalon: opt.id }))
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#C4BE95] text-[#1A1C0E] font-semibold'
                          : 'text-[#CFCBBE] hover:text-[#F5F3EE] hover:bg-white/5'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            <nav className="flex items-center gap-1.5 flex-wrap" aria-label="Vistas de la sala">
              {visibleTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-xs cursor-pointer transition border ${
                    activeTab === tab.id
                      ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] border-[color:var(--atlas-accent)] font-semibold'
                      : 'bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-accent-border)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            {/* Interruptor Sol / Luna */}
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Cambiar entre modo noche y modo día"
              title={theme === 'light' ? 'Cambiar a modo noche' : 'Cambiar a modo día pastel'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] text-xs text-[var(--atlas-text-strong)] transition-colors cursor-pointer"
            >
              <span aria-hidden="true">{theme === 'light' ? '☀' : '☾'}</span>
              <span className="hidden md:inline text-[11px] font-medium">
                {theme === 'light' ? 'Día' : 'Noche'}
              </span>
            </button>
            {roomFacets.hasCanonTgp && (
              <button
                type="button"
                onClick={() =>
                  setFacetFilter((prev) => ({ ...prev, showCanonTgp: !prev.showCanonTgp }))
                }
                aria-pressed={facetFilter.showCanonTgp}
                title="Encender o apagar la capa de tesis e hipótesis propias (Canon TGP)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                  facetFilter.showCanonTgp
                    ? 'bg-[var(--atlas-sand-soft)] text-[var(--atlas-sand)] border-[color:var(--atlas-sand)]'
                    : 'bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)]'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                <span>Canon TGP: {facetFilter.showCanonTgp ? 'ON' : 'OFF'}</span>
              </button>
            )}
          </div>
        </header>
      )}

      {/* BARRA PLEGABLE DE FILTROS (flotante debajo de la cabecera) */}
      {!cleanCanvas && filtersOpen && (activeTab === 'causal-geo' || activeTab === 'geo-full') && (
        <div
          onMouseEnter={handleChromeMouseEnter}
          onMouseLeave={handleChromeMouseLeave}
          className="absolute top-[52px] left-[52px] right-0 z-30 px-4 sm:px-5 py-2.5 bg-[var(--atlas-surface-glass)] backdrop-blur-xl border-b border-[color:var(--atlas-border)] space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] uppercase tracking-[0.14em] text-[var(--atlas-muted)] mr-1 font-medium">
                Filtro:
              </span>
              {perspectives.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPerspective(p.id)}
                  className={`px-3 py-1 rounded-full text-[11.5px] cursor-pointer transition border ${
                    perspective === p.id
                      ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)] font-medium'
                      : 'bg-transparent text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {hasActiveFacets && (
                <button
                  type="button"
                  onClick={() => setFacetFilter(DEFAULT_FACET_FILTER)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[color:var(--atlas-accent-border)] cursor-pointer"
                >
                  Limpiar facetas
                </button>
              )}
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="text-[11px] text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] px-2 py-1 cursor-pointer"
              >
                Ocultar ✕
              </button>
            </div>
          </div>

          {/* Fila de Facetas Ranganathan + Interruptor Canon TGP */}
          {(roomFacets.hasCanonTgp ||
            roomFacets.estatutos.length > 0 ||
            roomFacets.soportes.length > 0 ||
            roomFacets.dominios.length > 1) && (
            <div className="pt-2 border-t border-[color:var(--atlas-border)] flex flex-wrap items-center gap-2 text-[11px]">
              <span className="uppercase tracking-[0.14em] text-[var(--atlas-muted)] font-medium">
                Facetas:
              </span>

              <button
                type="button"
                onClick={() =>
                  setFacetFilter((prev) => ({ ...prev, showCanonTgp: !prev.showCanonTgp }))
                }
                className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                  facetFilter.showCanonTgp
                    ? 'bg-[var(--atlas-sand-soft)] text-[var(--atlas-sand)] border-[color:var(--atlas-sand)] font-medium'
                    : 'bg-transparent text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)]'
                }`}
              >
                Capa Canon TGP: {facetFilter.showCanonTgp ? 'Visible' : 'Oculta'}
                {roomFacets.canonCount > 0 ? ` (${roomFacets.canonCount})` : ''}
              </button>

              {roomFacets.estatutos.length > 0 && (
                <select
                  aria-label="Filtrar por estatuto epistémico"
                  value={facetFilter.estatuto}
                  onChange={(e) =>
                    setFacetFilter((prev) => ({ ...prev, estatuto: e.target.value }))
                  }
                  className="px-2.5 py-1 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-text-strong)] border border-[color:var(--atlas-border)] text-[11px] cursor-pointer"
                >
                  <option value="todos">Estatuto: Todos</option>
                  {roomFacets.estatutos.map((est) => (
                    <option key={est} value={est}>
                      {ESTATUTO_LABELS[est] || est}
                    </option>
                  ))}
                </select>
              )}

              {roomFacets.soportes.length > 0 && (
                <select
                  aria-label="Filtrar por soporte de evidencia"
                  value={facetFilter.soporte}
                  onChange={(e) =>
                    setFacetFilter((prev) => ({ ...prev, soporte: e.target.value }))
                  }
                  className="px-2.5 py-1 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-text-strong)] border border-[color:var(--atlas-border)] text-[11px] cursor-pointer"
                >
                  <option value="todos">Soporte: Todos</option>
                  {roomFacets.soportes.map((sop) => (
                    <option key={sop} value={sop}>
                      {SOPORTE_LABELS[sop] || sop}
                    </option>
                  ))}
                </select>
              )}

              {roomFacets.dominios.length > 1 && (
                <select
                  aria-label="Filtrar por dominio macro"
                  value={facetFilter.dominio}
                  onChange={(e) =>
                    setFacetFilter((prev) => ({ ...prev, dominio: e.target.value }))
                  }
                  className="px-2.5 py-1 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-text-strong)] border border-[color:var(--atlas-border)] text-[11px] cursor-pointer"
                >
                  <option value="todos">Dominio: Todos</option>
                  {roomFacets.dominios.map((dom) => (
                    <option key={dom} value={dom}>
                      {DOMINIO_LABELS[dom] || dom}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      )}

      {/* RIEL VERTICAL IZQUIERDO FLOTANTE (~52px) */}
      <aside
        aria-label="Herramientas de sala"
        onMouseEnter={handleChromeMouseEnter}
        onMouseLeave={handleChromeMouseLeave}
        className={`absolute left-0 top-[52px] bottom-0 w-[52px] bg-[var(--atlas-surface-glass)] backdrop-blur-xl border-r border-[color:var(--atlas-border)] flex flex-col items-center py-3 gap-2 z-40 transition-opacity duration-500 ${
          cleanCanvas
            ? 'opacity-0 pointer-events-none'
            : showChrome
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* 1. Inicio */}
        <a
          href={homeHref}
          title="Inicio · Volver al Atlas"
          aria-label="Volver al Atlas"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--atlas-muted)] hover:text-[var(--atlas-accent)] hover:bg-[var(--atlas-surface-hover)] border border-transparent hover:border-[color:var(--atlas-border)] transition-colors no-underline"
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 10.5 12 3l9 7.5" />
            <path d="M5 9.5V20h14V9.5" />
          </svg>
        </a>

        <div className="w-6 h-px bg-[var(--atlas-border)] my-0.5" />

        {/* 2. Lentes */}
        <button
          type="button"
          disabled={!isLensesAvailable}
          onClick={() => {
            if (!isLensesAvailable) return;
            setLensesOpen((v) => !v);
          }}
          title={isLensesAvailable ? 'Lentes visuales' : 'Lentes disponibles en Mapa causal'}
          aria-label="Selector de lentes visuales"
          aria-expanded={lensesOpen && isLensesAvailable}
          className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${
            !isLensesAvailable
              ? 'opacity-30 border-transparent cursor-not-allowed'
              : lensesOpen
                ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)] cursor-pointer'
                : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] border-transparent hover:border-[color:var(--atlas-border)] cursor-pointer'
          }`}
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="8" />
            <circle cx="12" cy="12" r="3" />
            <path d="M12 4v2M12 18v2M4 12h2M18 12h2" />
          </svg>
        </button>

        {/* 3. Territorio */}
        {capabilities.hasGeo && (
          <button
            type="button"
            onClick={() => toggleDrawer('territorio')}
            title="Territorio (Mapa geográfico)"
            aria-label="Abrir o cerrar mapa de territorio"
            aria-pressed={rightDrawer === 'territorio'}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
              rightDrawer === 'territorio'
                ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)]'
                : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] border-transparent hover:border-[color:var(--atlas-border)]'
            }`}
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
              <line x1="9" y1="3" x2="9" y2="18" />
              <line x1="15" y1="6" x2="15" y2="21" />
            </svg>
          </button>
        )}

        {/* 4. Filtros */}
        <button
          type="button"
          onClick={() => {
            setCleanCanvas(false);
            setFiltersOpen((v) => !v);
          }}
          title="Filtros de la sala"
          aria-label="Abrir o cerrar filtros"
          aria-pressed={filtersOpen}
          className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
            filtersOpen || perspective !== 'todos' || hasActiveFacets
              ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)]'
              : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] border-transparent hover:border-[color:var(--atlas-border)]'
          }`}
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <line x1="4" y1="6" x2="20" y2="6" />
            <line x1="7" y1="12" x2="17" y2="12" />
            <line x1="10" y1="18" x2="14" y2="18" />
          </svg>
        </button>

        {/* 5. Expediente */}
        <button
          type="button"
          onClick={() => toggleDrawer('expediente')}
          title="Expediente del hito seleccionado"
          aria-label="Abrir o cerrar expediente del hito"
          aria-pressed={rightDrawer === 'expediente'}
          className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
            rightDrawer === 'expediente'
              ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)]'
              : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] border-transparent hover:border-[color:var(--atlas-border)]'
          }`}
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="8" y1="13" x2="16" y2="13" />
            <line x1="8" y1="17" x2="13" y2="17" />
          </svg>
        </button>

        <div className="flex-1" />

        {/* 6. Fijar / Soltar barras (modo inmersivo automático) */}
        {!isTouchDevice && (
          <button
            type="button"
            onClick={() => {
              setChromePinned((prev) => {
                const next = !prev;
                if (next) setChromeVisible(true);
                return next;
              });
            }}
            title={chromePinned ? 'Soltar barras (ocultamiento automático)' : 'Fijar barras visibles'}
            aria-label="Fijar o soltar barras de navegación"
            aria-pressed={chromePinned}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
              chromePinned
                ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)]'
                : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] border-transparent hover:border-[color:var(--atlas-border)]'
            }`}
          >
            <svg className="w-[16px] h-[16px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 17v5" />
              <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 1 1 0 0 0 1-1V4H7v1a1 1 0 0 0 1 1 1 1 0 0 1 1 1z" />
            </svg>
          </button>
        )}

        {/* 7. Lienzo limpio */}
        <button
          type="button"
          onClick={() => {
            setLensesOpen(false);
            setCleanCanvas((v) => !v);
          }}
          title={cleanCanvas ? 'Restaurar interfaz' : 'Lienzo limpio (ocultar controles)'}
          aria-label="Alternar lienzo limpio"
          aria-pressed={cleanCanvas}
          className="w-9 h-9 rounded-xl flex items-center justify-center border border-transparent text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-border)] transition-colors cursor-pointer"
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
            <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
            <path d="M3 16v3a2 2 0 0 0 2 2h3" />
            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
          </svg>
        </button>
      </aside>

      {/* Botón flotante para restaurar cuando se activó Lienzo limpio */}
      {cleanCanvas && (
        <button
          type="button"
          onClick={() => {
            setCleanCanvas(false);
            setChromeVisible(true);
          }}
          className="fixed bottom-4 left-4 z-50 px-3.5 py-1.5 rounded-full bg-[var(--atlas-surface-glass)] border border-[color:var(--atlas-accent-border)] text-xs font-medium text-[var(--atlas-accent)] backdrop-blur-md cursor-pointer"
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          Mostrar interfaz
        </button>
      )}

      {/* POPOVER FLOTANTE DE LENTES */}
      {lensesOpen && isLensesAvailable && (
        <div
          role="dialog"
          aria-label="Selector de lentes del Atlas"
          className="absolute top-[64px] left-[64px] z-40 w-[290px] rounded-2xl bg-[var(--atlas-surface-glass)] backdrop-blur-xl border border-[color:var(--atlas-border)] p-3.5 space-y-2"
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          <div className="flex items-center justify-between px-1 pb-1.5 border-b border-[color:var(--atlas-border)]">
            <span className="text-[11px] uppercase tracking-[0.18em] text-[var(--atlas-accent)] font-semibold">
              Lentes de lectura
            </span>
            <button
              type="button"
              onClick={() => setLensesOpen(false)}
              className="text-xs text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] cursor-pointer"
              aria-label="Cerrar selector de lentes"
            >
              ✕
            </button>
          </div>
          <div className="space-y-1">
            {ATLAS_LENSES.map((lens) => (
              <button
                key={lens.id}
                type="button"
                disabled={!lens.ready}
                onClick={() => {
                  if (!lens.ready) return;
                  setLensId(lens.id);
                  setActiveTab('causal-geo');
                  setLensesOpen(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl border transition-colors ${
                  lensId === lens.id
                    ? 'bg-[var(--atlas-accent-soft)] border-[color:var(--atlas-accent-border)] text-[var(--atlas-text-strong)]'
                    : lens.ready
                      ? 'bg-[var(--atlas-bg-elevated)] border-transparent hover:border-[color:var(--atlas-border)] text-[var(--atlas-text)] cursor-pointer'
                      : 'bg-transparent border-transparent text-[var(--atlas-muted)] opacity-55 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                  <span>{lens.label}</span>
                  {!lens.ready && (
                    <span className="text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)]">
                      Próximo
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[var(--atlas-muted)] mt-0.5">{lens.desc}</div>
              </button>
            ))}
          </div>

          {!isLocalMapa08 && (
            <div className="pt-2 border-t border-[color:var(--atlas-border)] flex items-center justify-between gap-2 px-1">
              <span className="text-[10.5px] text-[var(--atlas-muted)]">Taller de curaduría</span>
              <a
                href={`https://grafo.thegreatpuzzleproject.com/?puzzle=${encodeURIComponent(activeSlug)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-medium text-[var(--atlas-accent)] hover:underline no-underline"
              >
                Curar en Grafo ↗
              </a>
            </div>
          )}
        </div>
      )}

      {/* CAJÓN DERECHO SUPERPUESTO (Territorio o Expediente · flotante sin empujar el grafo) */}
      {rightDrawer !== 'none' && graphData && (
        <aside
          role="complementary"
          aria-label={
            rightDrawer === 'territorio'
              ? 'Mapa de territorio'
              : rightDrawer === 'bibliografia'
                ? 'Bibliografía de la sala'
                : rightDrawer === 'contraste'
                  ? 'Contraste de posturas'
                  : rightDrawer === 'sintesis'
                    ? 'Síntesis del rastro'
                    : 'Expediente del hito'
          }
          className={`absolute inset-y-0 right-0 z-40 w-full ${
            rightDrawer === 'expediente' && selectedCard?.feedDespacho
              ? 'sm:w-[480px] lg:w-[44%] lg:min-w-[460px]'
              : 'sm:w-[400px] lg:w-[35%] lg:min-w-[380px]'
          } bg-[var(--atlas-surface-glass)] backdrop-blur-xl border-l border-[color:var(--atlas-border)] flex flex-col`}
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          <div className="shrink-0 px-5 py-3.5 border-b border-[color:var(--atlas-border)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--atlas-accent)]" />
              <span className="text-xs uppercase tracking-[0.18em] text-[var(--atlas-accent)] font-semibold">
                {rightDrawer === 'territorio'
                  ? 'Territorio'
                  : rightDrawer === 'bibliografia'
                    ? `Bibliografía (${bibliographyData.entries.length})`
                    : rightDrawer === 'contraste'
                      ? 'Contraste de posturas'
                      : rightDrawer === 'sintesis'
                        ? 'Síntesis del rastro'
                        : 'Expediente'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[var(--atlas-muted)] hidden sm:inline">Esc para cerrar</span>
              <button
                type="button"
                onClick={() => setRightDrawer('none')}
                aria-label="Cerrar panel lateral"
                className="w-7 h-7 rounded-full bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] text-xs flex items-center justify-center cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>
          </div>

          {rightDrawer === 'territorio' && graphData.geojson && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 min-h-0">
                <Suspense
                  fallback={
                    <div className="w-full h-full flex items-center justify-center text-xs text-[var(--atlas-muted)]">
                      Cargando territorio…
                    </div>
                  }
                >
                  <CleanGeoMap
                    geojson={graphData.geojson}
                    perspective={perspective as any}
                    focusCoords={selectedCard?.coords || null}
                    focusLabel={selectedCard ? `${selectedCard.portName}${selectedCard.year ? ` (${selectedCard.year})` : ''}` : undefined}
                    onSelectNodeId={(nid) => {
                      const found = cards.find((c) => c.id === nid);
                      if (found) setSelectedCard(found);
                    }}
                  />
                </Suspense>
              </div>
              {selectedCard && (
                <div className="shrink-0 p-4 border-t border-[color:var(--atlas-border)] bg-[var(--atlas-surface)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--atlas-accent)] font-medium">
                      {selectedCard.year ? `${selectedCard.year} · ` : ''}{selectedCard.portName}
                    </div>
                    <div className="text-sm font-['Gloock',serif] text-[var(--atlas-text-strong)] truncate">
                      {selectedCard.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightDrawer('expediente')}
                    className="shrink-0 px-3 py-1.5 rounded-full bg-[var(--atlas-accent-soft)] hover:bg-[var(--atlas-accent)] text-[var(--atlas-accent)] hover:text-[var(--atlas-accent-ink)] border border-[color:var(--atlas-accent-border)] text-xs font-medium cursor-pointer transition-colors"
                  >
                    Ver expediente
                  </button>
                </div>
              )}
            </div>
          )}

          {rightDrawer === 'expediente' && (
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {selectedCard ? (
                <>
                  {selectedCard.thumbnail && (
                    <div className="relative rounded-2xl overflow-hidden border border-[color:var(--atlas-border)] bg-[var(--atlas-bg-elevated)] aspect-[16/10]">
                      <img
                        src={selectedCard.thumbnail}
                        alt={selectedCard.title}
                        className="w-full h-full object-cover object-[50%_18%]"
                      />
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(180deg, transparent 55%, rgba(19,19,20,0.68) 100%)'
                        }}
                      />
                      <span className="absolute bottom-2.5 left-3 text-[10px] text-white/80 bg-[#131314]/75 px-2 py-0.5 rounded-full border border-white/[0.1]">
                        {selectedCard.imageLicense || 'Public domain / Wikimedia'}
                      </span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {selectedCard.year ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[color:var(--atlas-accent-border)] font-medium">
                          {selectedCard.year}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[color:var(--atlas-accent-border)] font-medium">
                          {selectedCard.entityType}
                        </span>
                      )}
                      {selectedCard.portName && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-text)] border border-[color:var(--atlas-border)]">
                          {selectedCard.portName}
                        </span>
                      )}
                      {selectedCard.wikidataQid && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border border-[color:var(--atlas-border)]">
                          {selectedCard.wikidataQid}
                        </span>
                      )}
                    </div>

                    <h2 className="font-['Gloock',serif] text-2xl text-[var(--atlas-text-strong)] leading-snug">
                      {selectedCard.title}
                    </h2>

                    <p className="text-xs text-[var(--atlas-muted)]">
                      {selectedCard.block} · {selectedCard.degree} {selectedCard.degree === 1 ? 'vínculo' : 'vínculos'}
                    </p>
                  </div>

                  <p className="text-sm text-[var(--atlas-text)] leading-relaxed">
                    {selectedCard.summary}
                  </p>

                  {selectedCard.feedDespacho && (
                    <CriticalDispatchCard dispatch={selectedCard.feedDespacho} />
                  )}

                  <EntityGalleryViewer
                    galeria={selectedCard.galeria}
                    textos={selectedCard.textosPrimarios}
                    entityLabel={selectedCard.title}
                  />

                  <div className="pt-4 border-t border-[color:var(--atlas-border)] flex flex-col gap-2.5">
                    {graphData.sourceKind === 'mapa08-json' ? (
                      <button
                        type="button"
                        onClick={() => setLocalPlateNode(selectedCard)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[var(--atlas-accent)] hover:bg-[var(--atlas-accent-strong)] text-[var(--atlas-accent-ink)] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <span>Abrir ficha completa</span>
                        <span aria-hidden="true">→</span>
                      </button>
                    ) : (
                      selectedCard.entityHref && (
                        <a
                          href={selectedCard.entityHref}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[var(--atlas-accent)] hover:bg-[var(--atlas-accent-strong)] text-[var(--atlas-accent-ink)] text-xs font-semibold transition-colors no-underline"
                        >
                          <span>Abrir ficha completa</span>
                          <span aria-hidden="true">→</span>
                        </a>
                      )
                    )}
                    {capabilities.hasGeo && (
                      <button
                        type="button"
                        onClick={() => setRightDrawer('territorio')}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] text-[var(--atlas-text-strong)] text-xs font-medium cursor-pointer transition-colors"
                      >
                        Ubicar en territorio
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-sm text-[var(--atlas-muted)]">
                  Seleccioná cualquier hito en el mapa para inspeccionar su expediente.
                </div>
              )}
            </div>
          )}
          {rightDrawer === 'bibliografia' && (
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
              {/* Pestañas: Por frecuencia vs Ruta de lectura */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--atlas-bg-elevated)] border border-[color:var(--atlas-border)]">
                  <button
                    type="button"
                    onClick={() => setBibliographyTab('frecuencia')}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                      bibliographyTab === 'frecuencia'
                        ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] font-semibold'
                        : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)]'
                    }`}
                  >
                    Por frecuencia
                  </button>
                  <button
                    type="button"
                    onClick={() => setBibliographyTab('ruta')}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                      bibliographyTab === 'ruta'
                        ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] font-semibold'
                        : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)]'
                    }`}
                  >
                    Ruta de lectura
                  </button>
                </div>

                {activeSourceFilter && (
                  <button
                    type="button"
                    onClick={() => setActiveSourceFilter(null)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[color:var(--atlas-accent-border)] hover:opacity-90 cursor-pointer transition-opacity shrink-0"
                  >
                    Limpiar filtro
                  </button>
                )}
              </div>

              <div className="text-xs text-[var(--atlas-muted)]">
                {bibliographyData.entries.length}{' '}
                {bibliographyData.entries.length === 1 ? 'fuente verificada' : 'fuentes verificadas'} ·{' '}
                {bibliographyData.primaryWorkCount}{' '}
                {bibliographyData.primaryWorkCount === 1 ? 'obra primaria' : 'obras primarias'}
              </div>

              {bibliographyTab === 'ruta' && (
                <div className="space-y-2.5 pb-2 border-b border-[color:var(--atlas-border)]">
                  <div className="font-inter text-[10px] uppercase tracking-[0.14em] text-[var(--atlas-sand)] font-semibold">
                    1. Obras primarias (orden cronológico)
                  </div>
                  {primaryReadingOrder.length === 0 ? (
                    <p className="text-[11.5px] text-[var(--atlas-muted)] italic">
                      Esta sala no registra nodos catalogados como obra primaria; comenzá por la bibliografía crítica de respaldo.
                    </p>
                  ) : (
                    <ol className="space-y-1.5">
                      {primaryReadingOrder.map((item, idx) => (
                        <li key={item.card.id}>
                          <button
                            type="button"
                            onClick={() => jumpToNode(item.card)}
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                              selectedCard?.id === item.card.id
                                ? 'bg-[var(--atlas-sand-soft)] border-[color:var(--atlas-sand)] text-[var(--atlas-text-strong)]'
                                : 'bg-[var(--atlas-bg-elevated)] border-[color:var(--atlas-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-sand)] text-[var(--atlas-text)]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-['Gloock',serif] text-[13.5px] text-[var(--atlas-text-strong)] leading-snug">
                                {idx + 1}. {item.card.title}
                              </span>
                              {item.yearLabel && (
                                <span className="font-inter text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--atlas-sand-soft)] text-[var(--atlas-sand)] shrink-0">
                                  {item.yearLabel}
                                </span>
                              )}
                            </div>
                            {item.subtitle && (
                              <div className="font-inter text-[10px] text-[var(--atlas-muted)] mt-0.5 truncate">
                                {item.subtitle}
                              </div>
                            )}
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {bibliographyData.entries.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[var(--atlas-bg-elevated)] border border-[color:var(--atlas-border)] space-y-1.5">
                  <p className="text-xs font-medium text-[var(--atlas-text-strong)]">
                    Sin aparato crítico diferenciado en esta sala
                  </p>
                  <p className="text-[11.5px] text-[var(--atlas-muted)] leading-relaxed">
                    Los vínculos de esta sala aún no registran citas bibliográficas individuales en D1. A medida que se incorporen fuentes por arista, aparecerán indexadas aquí para filtrarlas sobre el grafo.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {bibliographyTab === 'ruta' && (
                    <div className="font-inter text-[10px] uppercase tracking-[0.14em] text-[var(--atlas-accent)] font-semibold">
                      2. Bibliografía crítica de respaldo
                    </div>
                  )}
                  <p className="text-[11px] text-[var(--atlas-muted)]">
                    Tocá una obra o autor de referencia para iluminar en el grafo únicamente los vínculos y entidades que respalda.
                  </p>
                  <ul className="space-y-1.5">
                    {bibliographyData.entries.map((entry) => {
                      const isActive = activeSourceFilter === entry.key;
                      return (
                        <li key={entry.key}>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveSourceFilter((prev) => (prev === entry.key ? null : entry.key))
                            }
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[var(--atlas-accent-soft)] border-[color:var(--atlas-accent)] text-[var(--atlas-text-strong)]'
                                : 'bg-[var(--atlas-bg-elevated)] border-[color:var(--atlas-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-accent-border)] text-[var(--atlas-text)]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-medium leading-snug">
                                {entry.sourceText}
                              </span>
                              <span className="font-inter text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--atlas-surface)] text-[var(--atlas-accent)] border border-[color:var(--atlas-border)] shrink-0">
                                {entry.edgeIndices.length}{' '}
                                {entry.edgeIndices.length === 1 ? 'vínculo' : 'vínculos'}
                              </span>
                            </div>
                            <div className="font-inter text-[10px] text-[var(--atlas-muted)] mt-1">
                              {entry.nodeIds.length}{' '}
                              {entry.nodeIds.length === 1 ? 'entidad vinculada' : 'entidades vinculadas'}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}

          {rightDrawer === 'contraste' && selectedCard && nodeContrast && (
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
              <div className="pb-3 border-b border-[color:var(--atlas-border)] space-y-1">
                <div className="font-inter text-[10px] uppercase tracking-[0.14em] text-[var(--atlas-muted)]">
                  Entidad en foco
                </div>
                <h2 className="font-['Gloock',serif] text-lg text-[var(--atlas-text-strong)] leading-snug">
                  {selectedCard.title}
                </h2>
                <p className="text-[11px] text-[var(--atlas-muted)]">
                  Tocá cualquier entidad relacionada para centrar la cámara y comparar sus posturas.
                </p>
              </div>

              {/* Bloque 1: Quién lo desmonta / tensiona */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-inter text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[var(--atlas-terracotta)]">
                    Quién lo desmonta / tensiona
                  </span>
                  <span className="font-inter text-[10px] px-2 py-0.5 rounded-full bg-[var(--atlas-terracotta-soft)] text-[var(--atlas-terracotta)] font-semibold">
                    {nodeContrast.ruptures.length}
                  </span>
                </div>

                {nodeContrast.ruptures.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--atlas-muted)] italic px-3 py-2.5 rounded-xl bg-[var(--atlas-bg-elevated)] border border-[color:var(--atlas-border)]">
                    Sin rupturas registradas en esta sala.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {nodeContrast.ruptures.map((item) => (
                      <li key={item.edgeId}>
                        <button
                          type="button"
                          onClick={() => jumpToNode(item.otherNode)}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-terracotta)] transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-['Gloock',serif] text-[13.5px] text-[var(--atlas-text-strong)]">
                              {item.otherNode.title}
                            </span>
                            <span className="font-inter text-[9.5px] uppercase tracking-wider text-[var(--atlas-terracotta)] shrink-0">
                              {item.direction === 'incoming' ? '← entrante' : 'saliente →'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--atlas-terracotta)] font-medium">
                            {item.relationLabel}
                          </div>
                          {item.fuente && (
                            <div className="font-inter text-[10px] text-[var(--atlas-muted)] truncate">
                              Fuente: {item.fuente}
                            </div>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Bloque 2: Quién lo continúa / resuena */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-inter text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[var(--atlas-accent)]">
                    Quién lo continúa / resuena
                  </span>
                  <span className="font-inter text-[10px] px-2 py-0.5 rounded-full bg-[var(--atlas-pastel-blue)] text-[var(--atlas-accent)] font-semibold">
                    {nodeContrast.supports.length}
                  </span>
                </div>

                {nodeContrast.supports.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--atlas-muted)] italic px-3 py-2.5 rounded-xl bg-[var(--atlas-bg-elevated)] border border-[color:var(--atlas-border)]">
                    Sin continuidades ni resonancias registradas en esta sala.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {nodeContrast.supports.map((item) => {
                      const isRes = item.family === 'resonance';
                      return (
                        <li key={item.edgeId}>
                          <button
                            type="button"
                            onClick={() => jumpToNode(item.otherNode)}
                            className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)] transition-colors cursor-pointer space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-['Gloock',serif] text-[13.5px] text-[var(--atlas-text-strong)]">
                                {item.otherNode.title}
                              </span>
                              <span
                                className={`font-inter text-[9.5px] uppercase tracking-wider shrink-0 ${
                                  isRes ? 'text-[var(--atlas-lavender)]' : 'text-[var(--atlas-accent)]'
                                }`}
                              >
                                {isRes ? 'resonancia' : 'continuidad'}
                              </span>
                            </div>
                            <div
                              className={`text-[11px] font-medium ${
                                isRes ? 'text-[var(--atlas-lavender)]' : 'text-[var(--atlas-accent)]'
                              }`}
                            >
                              {item.relationLabel}
                            </div>
                            {item.fuente && (
                              <div className="font-inter text-[10px] text-[var(--atlas-muted)] truncate">
                                Fuente: {item.fuente}
                              </div>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}
          {rightDrawer === 'sintesis' && selectedCard && traceSynthesis && (
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
              <div className="pb-3 border-b border-[color:var(--atlas-border)] space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 font-inter text-[10px] uppercase tracking-[0.12em]">
                  <span className="px-2 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] font-semibold">
                    {traceSynthesis.depthLabel}
                  </span>
                  {traceSynthesis.timeSpan && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border border-[color:var(--atlas-border)]">
                      {traceSynthesis.timeSpan}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border border-[color:var(--atlas-border)]">
                    {traceSynthesis.totalNodes}{' '}
                    {traceSynthesis.totalNodes === 1 ? 'entidad' : 'entidades'}
                  </span>
                </div>

                <h2 className="font-['Gloock',serif] text-lg text-[var(--atlas-text-strong)] leading-snug">
                  {traceSynthesis.focusNode.title}
                </h2>
                <p className="text-[11px] text-[var(--atlas-muted)]">
                  Tocá cualquier vínculo o entidad alcanzada para centrar la cámara y continuar el rastro.
                </p>
              </div>

              {/* Vínculos activos del recorte */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-inter text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[var(--atlas-accent)]">
                    Vínculos activos del recorte
                  </span>
                  <span className="font-inter text-[10px] px-2 py-0.5 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border border-[color:var(--atlas-border)]">
                    {traceSynthesis.activeLinks.length}
                  </span>
                </div>

                {traceSynthesis.activeLinks.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--atlas-muted)] italic px-3 py-2.5 rounded-xl bg-[var(--atlas-bg-elevated)] border border-[color:var(--atlas-border)]">
                    Esta entidad no registra vínculos activos en el alcance actual.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {traceSynthesis.activeLinks.map((item) => (
                      <li key={item.edgeId}>
                        <button
                          type="button"
                          onClick={() => jumpToNode(item.jumpTarget)}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)] transition-colors cursor-pointer space-y-1"
                        >
                          <div className="text-[12px] font-medium text-[var(--atlas-text-strong)] leading-snug">
                            <span>{item.sourceNode.title}</span>
                            <span className="mx-1.5 text-[var(--atlas-accent)]">→</span>
                            <span>{item.targetNode.title}</span>
                          </div>
                          <div className="text-[11px] text-[var(--atlas-accent)]">
                            {item.relationLabel}
                          </div>
                          {item.fuente && (
                            <div className="font-inter text-[10px] text-[var(--atlas-muted)] truncate">
                              Fuente: {item.fuente}
                            </div>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </aside>
      )}
      {/* FICHA EDITORIAL PROPIA PARA NODOS LOCALES (Mapa #8 · sin saltar a Wikipedia) */}
      {localPlateNode && graphData && (
        <AtlasLocalEntityPlate
          node={localPlateNode}
          allNodes={cards}
          allEdges={edges}
          salaTitle={displayTitle}
          onClose={() => setLocalPlateNode(null)}
          onSelectNode={(next) => {
            setSelectedCard(next);
            setLocalPlateNode(next);
          }}
        />
      )}
    </div>
  );
};
