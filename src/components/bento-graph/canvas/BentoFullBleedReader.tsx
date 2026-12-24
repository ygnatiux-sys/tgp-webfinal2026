// src/components/bento-graph/canvas/BentoFullBleedReader.tsx
// Paso 1: Lector Editorial Full-Bleed estilo The Marginalian + Minimapa SVG GPS Sincronizado
// - Columna de lectura centrada (~700px), retrato sin recorte superior, puentes en 2 columnas clickeables
// - Minimapa GPS en esquina inferior derecha en escritorio (ilumina y pulsa el nodo al hacer hover; plegado en celular)
// - Sincroniza ?autor=<id> para Esc, botón Atrás del navegador y compartir enlaces directos sin perder el zoom del grafo.

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { BentoNode, BentoEdge, EcosystemLink } from '../../../lib/bentoGraphDb';
import type { VisualNode } from '../layouts/mindmapLayout';
import {
  EDGE_CATEGORY_META,
  normalizeConnectorAndCategory
} from '../../../lib/graphOntology';

const FONT_PAIRINGS = [
  { id: 'gloock-jakarta', serif: "'Gloock', Georgia, serif", sans: "'Plus Jakarta Sans', system-ui, sans-serif" },
  { id: 'bodoni-inter', serif: "'Bodoni Moda', Georgia, serif", sans: "'Inter', system-ui, sans-serif" },
  { id: 'newsreader-outfit', serif: "'Newsreader', Georgia, serif", sans: "'Outfit', system-ui, sans-serif" },
  { id: 'cinzel-jakarta', serif: "'Cinzel', Georgia, serif", sans: "'Plus Jakarta Sans', system-ui, sans-serif" },
  { id: 'literata-outfit', serif: "'Literata', Georgia, serif", sans: "'Outfit', system-ui, sans-serif" },
  { id: 'gloock-inter', serif: "'Gloock', Georgia, serif", sans: "'Inter', system-ui, sans-serif" }
];

function pickFontPairing(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return FONT_PAIRINGS[h % FONT_PAIRINGS.length];
}

function runWithViewTransition(fn: () => void) {
  if (typeof document !== 'undefined' && typeof (document as any).startViewTransition === 'function') {
    try {
      (document as any).startViewTransition(() => {
        fn();
      });
      return;
    } catch {}
  }
  fn();
}

interface BentoFullBleedReaderProps {
  selectedEntity: VisualNode;
  nodes: BentoNode[];
  edges: BentoEdge[];
  selectedPhotos: string[];
  activeCarouselIdx: number;
  selectedCityInfo: { cityName: string } | null;
  selectedNodeTopics: string[];
  selectedMetrics?: {
    communityName?: string;
    degree: number;
    weightedDegree: number;
    betweenness: string | number;
    isBridgeThinker?: boolean;
  };
  ecosystemLinks: EcosystemLink[];
  onClose: () => void;
  onSelectNodeById?: (nodeId: string) => void;
}

export const BentoFullBleedReader: React.FC<BentoFullBleedReaderProps> = ({
  selectedEntity,
  nodes,
  edges,
  selectedPhotos,
  activeCarouselIdx,
  selectedCityInfo,
  selectedNodeTopics,
  selectedMetrics,
  ecosystemLinks,
  onClose,
  onSelectNodeById
}) => {
  const [hoveredTargetId, setHoveredTargetId] = useState<string | null>(null);
  const [mobileMapOpen, setMobileMapOpen] = useState<boolean>(false);
  const [gpsVisible, setGpsVisible] = useState<boolean>(false);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);
  const [isSiteLandscape, setIsSiteLandscape] = useState<boolean>(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setIsSiteLandscape(false);
    setGpsVisible(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    setIsScrolled(false);
  }, [selectedEntity.id]);

  const isPlaceNode = useMemo(() => {
    const rawSub = String((selectedEntity.rawNode as any)?.subtipo_entidad || selectedEntity.type || '').toLowerCase();
    return /(lugar|sitio|place|region|ciudad|templo|monumento)/.test(rawSub);
  }, [selectedEntity.rawNode, selectedEntity.type]);

  const handleHeroImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (isPlaceNode && naturalWidth > 0 && naturalHeight > 0 && naturalWidth / naturalHeight > 1.35) {
      setIsSiteLandscape(true);
    } else {
      setIsSiteLandscape(false);
    }
  };

  // GPS Constelación queda cerrado por defecto: solo abre/cierra al hacer clic en el botón

  const entityEdges = useMemo(
    () => edges.filter((e) => e.source_id === selectedEntity.id || e.target_id === selectedEntity.id),
    [edges, selectedEntity.id]
  );

  // Armar el visor visual de cards: primero todos los puentes directos (con retrato real),
  // y si tiene menos de 3, completar con los siguientes autores de su misma constelación para que el visor nunca quede plano.
  const visorCards = useMemo(() => {
    const directIds = new Set<string>([selectedEntity.id]);
    const list: {
      key: string;
      nodeId: string;
      label: string;
      photo: string;
      epoch: string;
      badge: string;
      badgeColor: string;
      badgeBg: string;
      badgeBorder: string;
      direction: string;
      excerpt: string;
      book?: string;
      isDirect: boolean;
    }[] = [];

    for (const e of entityEdges) {
      const isSource = e.source_id === selectedEntity.id;
      const otherId = isSource ? e.target_id : e.source_id;
      const otherNode = nodes.find((n) => n.id === otherId);
      if (!otherNode) continue;
      directIds.add(otherId);
      const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
      const catMeta = EDGE_CATEGORY_META[norm.category] || EDGE_CATEGORY_META.ANALITICA;
      list.push({
        key: e.id,
        nodeId: otherId,
        label: otherNode.label,
        photo: otherNode.primary_image_url || '',
        epoch: otherNode.epoch || '',
        badge: norm.relationType,
        badgeColor: catMeta.color,
        badgeBg: catMeta.badgeBg,
        badgeBorder: catMeta.badgeBorder,
        direction: isSource ? '→ Hacia' : '← Desde',
        excerpt: e.relation_label || otherNode.summary || '',
        book: e.book_or_source_title || e.evidence_book || undefined,
        isDirect: true
      });
    }

    if (list.length < 3) {
      const activeHubs = new Set(selectedEntity.rawNode?.hub_ids || []);
      const peers = nodes.filter(
        (n) =>
          !directIds.has(n.id) &&
          (activeHubs.size === 0 || (n.hub_ids || []).some((h) => activeHubs.has(h)))
      );
      for (const p of peers.slice(0, Math.max(3, 4 - list.length))) {
        list.push({
          key: `peer-${p.id}`,
          nodeId: p.id,
          label: p.label,
          photo: p.primary_image_url || '',
          epoch: p.epoch || '',
          badge: 'Siguiente en constelación',
          badgeColor: '#DFBE82',
          badgeBg: 'rgba(223,190,130,0.12)',
          badgeBorder: 'rgba(223,190,130,0.32)',
          direction: '· Explorar',
          excerpt: p.summary || '',
          isDirect: false
        });
      }
    }
    return list;
  }, [entityEdges, nodes, selectedEntity.id, selectedEntity.rawNode]);

  const scrollVisor = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  // Sincronización con ?autor=<id> (permite Esc, botón Atrás en celular y compartir enlace directo)
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('autor') !== selectedEntity.id) {
        url.searchParams.set('autor', selectedEntity.id);
        window.history.pushState({ fullBleedAutor: selectedEntity.id }, '', url.toString());
      }
    } catch {}
  }, [selectedEntity.id]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.target && /INPUT|TEXTAREA|SELECT/.test((ev.target as HTMLElement).tagName)) return;
      if (ev.key === 'Escape') handleSafeClose();
      else if (ev.key === 'ArrowLeft') scrollVisor(-1);
      else if (ev.key === 'ArrowRight') scrollVisor(1);
    };
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      if (!params.get('autor')) {
        runWithViewTransition(() => onClose());
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
    };
  }, [onClose]);

  const handleSafeClose = () => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('autor')) {
        url.searchParams.delete('autor');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {}
    runWithViewTransition(() => onClose());
  };

  // Posiciones geométricas livianas para el Minimapa GPS (centro = autor activo, anillo = vecinos directos)
  const minimapData = useMemo(() => {
    const cx = 125;
    const cy = 86;
    const neighborMap = new Map<string, { id: string; label: string; color: string }>();
    for (const e of entityEdges) {
      const otherId = e.source_id === selectedEntity.id ? e.target_id : e.source_id;
      if (neighborMap.has(otherId)) continue;
      const nodeObj = nodes.find((n) => n.id === otherId);
      const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
      const catMeta = EDGE_CATEGORY_META[norm.category] || EDGE_CATEGORY_META.ANALITICA;
      neighborMap.set(otherId, {
        id: otherId,
        label: nodeObj?.label || otherId,
        color: catMeta.color
      });
    }
    const neighbors = Array.from(neighborMap.values());
    const points = neighbors.map((nb, idx) => {
      const angle = (idx / Math.max(1, neighbors.length)) * Math.PI * 2 - Math.PI / 2;
      const rx = neighbors.length > 6 ? 86 : 74;
      const ry = neighbors.length > 6 ? 60 : 52;
      return {
        ...nb,
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry
      };
    });
    return { cx, cy, points };
  }, [entityEdges, nodes, selectedEntity.id]);

  const fontPair = useMemo(
    () => pickFontPairing(String(selectedEntity.id || selectedEntity.label || 'tgp')),
    [selectedEntity.id, selectedEntity.label]
  );

  const hoveredPoint = minimapData.points.find((p) => p.id === hoveredTargetId) || null;
  const heroPhoto = selectedPhotos[activeCarouselIdx] || selectedPhotos[0] || '';
  const rawNodeAny = (selectedEntity.rawNode || {}) as Record<string, any>;

  const parsedEnriched = useMemo(() => {
    const raw = rawNodeAny?.enriched_data;
    if (!raw) return null;
    if (typeof raw === 'object') return raw as Record<string, any>;
    try {
      return JSON.parse(String(raw)) as Record<string, any>;
    } catch {
      return null;
    }
  }, [rawNodeAny]);

  const keyWork = useMemo(() => {
    const obras = parsedEnriched?.obras_clave;
    if (Array.isArray(obras) && obras.length > 0) return String(obras[0]);
    const match = (selectedEntity.epoch || '').match(/\(([^)]+)\)/);
    return match ? match[1] : '';
  }, [parsedEnriched, selectedEntity.epoch]);

  const subtitleLine = useMemo(() => {
    if (parsedEnriched?.rol_en_puzzle) return String(parsedEnriched.rol_en_puzzle);
    if (parsedEnriched?.corriente) return String(parsedEnriched.corriente);
    const firstSentence = String(selectedEntity.summary || '').split(/[.!?]\s/)[0]?.trim();
    return firstSentence ? `${firstSentence}${firstSentence.endsWith('.') ? '' : '.'}` : selectedEntity.type;
  }, [parsedEnriched, selectedEntity.summary, selectedEntity.type]);

  const cleanEpoch = (selectedEntity.epoch || '').replace(/\s*\([^)]*\)/g, '').trim();
  const datosDuros =
    parsedEnriched?.datos_duros && typeof parsedEnriched.datos_duros === 'object'
      ? Object.entries(parsedEnriched.datos_duros)
      : [];
  const extendedExtract =
    typeof parsedEnriched?.extracto_wiki_es === 'string' && parsedEnriched.extracto_wiki_es.trim()
      ? parsedEnriched.extracto_wiki_es.trim()
      : null;

  const wikidataQid = rawNodeAny?.wikidata_qid ? String(rawNodeAny.wikidata_qid).trim() : '';
  const wikidataUrl =
    rawNodeAny?.wikidata_url || (wikidataQid ? `https://www.wikidata.org/wiki/${encodeURIComponent(wikidataQid)}` : '');
  const imageCreditText = [rawNodeAny?.img_autor, rawNodeAny?.img_licencia].filter(Boolean).join(' · ') || 'Archivo visual · TGP';
  const imageSourceHref = rawNodeAny?.img_source_url || wikidataUrl || '';
  const clusterName = selectedMetrics?.communityName || 'Red General';

  const readerNode = (
    <div
      ref={scrollContainerRef}
      onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 220)}
      className="tgp-reader-scroll fixed inset-0 z-[70] bg-[#1b1c20] text-[#e6e4de] overflow-y-auto select-text"
      style={{ fontFamily: fontPair.sans }}
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha editorial de ${selectedEntity.label}`}
    >
      <style>{`
        .tgp-reader-scroll {
          scroll-timeline-name: --tgp-reader-tl;
          scroll-timeline-axis: y;
        }
        .tgp-reader-progress {
          transform-origin: left center;
          transform: scaleX(0);
        }
        @supports (animation-timeline: scroll()) {
          .tgp-reader-progress {
            animation: tgpReaderProgress linear both;
            animation-timeline: --tgp-reader-tl;
          }
          @keyframes tgpReaderProgress {
            from { transform: scaleX(0); }
            to { transform: scaleX(1); }
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tgp-reader-progress {
            animation: none !important;
            display: none !important;
          }
        }
      `}</style>

      {/* Barra superior sticky mínima con título compacto al bajar + línea de progreso */}
      <header className="sticky top-0 z-30 bg-[#1b1c20]/92 backdrop-blur-md border-b border-white/10">
        <div className="px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleSafeClose}
              className="px-3.5 py-1.5 rounded-full bg-[#24262c] hover:bg-[#2a2d35] border border-white/15 hover:border-[#7cb3f8]/45 text-xs font-mono text-[#e6e4de] hover:text-[#7cb3f8] cursor-pointer transition shrink-0"
            >
              ← Volver al Grafo <span className="hidden sm:inline">(Esc)</span>
            </button>

            <span
              className={`text-base sm:text-lg text-[#f5f3ee] truncate transition-opacity duration-300 ${
                isScrolled ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
              style={{ fontFamily: fontPair.serif }}
              aria-hidden={!isScrolled}
            >
              {selectedEntity.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-[11px] font-mono text-[#9fa4ae]">
              Lectura editorial · {entityEdges.length} puentes
            </span>
          </div>
        </div>
        <div className="h-[2px] w-full bg-white/[0.06] overflow-hidden">
          <div className="tgp-reader-progress h-full w-full bg-[#7cb3f8]" />
        </div>
      </header>

      {/* CONTENEDOR EDITORIAL CENTRADO (max-width: 1000px, aire lateral, fondo liso sin bandas) */}
      <article className="max-w-[1000px] mx-auto px-4 sm:px-8 py-8 sm:py-11 pb-28 space-y-10">
        {/* ENCABEZADO ESTILO NOTION (Split Header 2 columnas por defecto; cover corto si lugar apaisado) */}
        {isPlaceNode && isSiteLandscape && heroPhoto ? (
          <header className="space-y-6">
            <div className="relative w-full h-[220px] sm:h-[240px] rounded-[8px] overflow-hidden bg-[#141519] border border-white/10">
              <img
                src={heroPhoto}
                alt={selectedEntity.label}
                onLoad={handleHeroImageLoad}
                className="w-full h-full object-cover object-center"
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 50%, transparent 56%, rgba(20,21,25,0.45) 88%, rgba(20,21,25,0.8) 100%)'
                }}
              />
            </div>
            <div className="space-y-3">
              <div className="font-inter text-[11px] tracking-[0.1em] text-[#9fa4ae]">
                Grafo TGP <span className="opacity-45">/</span> {clusterName} <span className="opacity-45">/</span>{' '}
                <span className="text-[#e6e4de]">{selectedEntity.type}</span>
              </div>
              <h1
                className="text-3xl sm:text-5xl text-[#f5f3ee] leading-[1.06] font-normal"
                style={{ fontFamily: fontPair.serif, textWrap: 'balance' }}
              >
                {selectedEntity.label}
              </h1>
              <h2 className="text-[15px] sm:text-base text-[#9fa4ae] font-normal leading-snug line-clamp-1">
                {subtitleLine}
              </h2>
            </div>
          </header>
        ) : (
          <header className="grid grid-cols-1 md:grid-cols-[34%_1fr] gap-7 md:gap-9 items-start">
            {/* Columna izquierda (~34%, retrato vertical 3:4 intacto con difuminado sutil estilo La Orejona) */}
            <div className="space-y-2.5 max-w-[320px] md:max-w-none mx-auto w-full">
              <div className="relative w-full aspect-[3/4] rounded-[8px] overflow-hidden bg-[#141519] border border-white/10 shadow-[0_18px_42px_rgba(0,0,0,0.42)] flex items-center justify-center">
                {heroPhoto ? (
                  <>
                    <img
                      src={heroPhoto}
                      alt={selectedEntity.label}
                      onLoad={handleHeroImageLoad}
                      className="w-full h-full object-cover object-top"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(ellipse at 50% 42%, transparent 56%, rgba(20,21,25,0.42) 86%, rgba(20,21,25,0.78) 100%)'
                      }}
                    />
                  </>
                ) : (
                  <span className="text-5xl text-white/15" style={{ fontFamily: fontPair.serif }}>
                    {selectedEntity.label.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 font-inter text-[11px] text-[#9fa4ae] leading-snug">
                <span className="truncate">{imageCreditText}</span>
                {imageSourceHref && (
                  <a
                    href={imageSourceHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#7cb3f8] hover:underline shrink-0"
                  >
                    archivo ↗
                  </a>
                )}
              </div>
            </div>

            {/* Columna derecha (~66%, estructura Notion tipo Ulaca) */}
            <div className="min-w-0 space-y-5">
              <div className="space-y-2.5">
                <div className="font-inter text-[11px] tracking-[0.08em] text-[#9fa4ae]">
                  Grafo TGP <span className="opacity-45">/</span> {clusterName} <span className="opacity-45">/</span>{' '}
                  <span className="text-[#e6e4de]">{selectedEntity.type}</span>
                </div>

                <h1
                  className="text-3xl sm:text-[42px] text-[#f5f3ee] leading-[1.06] font-normal"
                  style={{ fontFamily: fontPair.serif, textWrap: 'balance' }}
                >
                  {selectedEntity.label}
                </h1>

                <h2 className="text-[14.5px] sm:text-[15.5px] text-[#9fa4ae] font-normal leading-snug line-clamp-1">
                  {subtitleLine}
                </h2>
              </div>

              {/* Tabla de Propiedades clave-valor estilo Notion */}
              <dl className="border-t border-white/[0.08] text-[13px]">
                <div className="py-2.5 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
                  <dt className="w-[160px] shrink-0 font-inter text-[11.5px] text-[#9fa4ae]">
                    Ubicación / Origen
                  </dt>
                  <dd className="text-[#e6e4de] min-w-0">
                    {selectedCityInfo?.cityName || [rawNodeAny?.city_name, rawNodeAny?.region].filter(Boolean).join(', ') || 'Transversal'}
                  </dd>
                </div>

                <div className="py-2.5 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
                  <dt className="w-[160px] shrink-0 font-inter text-[11.5px] text-[#9fa4ae]">
                    Cronología / Época
                  </dt>
                  <dd className="text-[#e6e4de] min-w-0">
                    {cleanEpoch || 'Sin fecha cerrada'}
                  </dd>
                </div>

                <div className="py-2.5 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
                  <dt className="w-[160px] shrink-0 font-inter text-[11.5px] text-[#9fa4ae]">
                    Obra clave / Categoría
                  </dt>
                  <dd className="text-[#e6e4de] min-w-0">
                    {keyWork || selectedEntity.type}
                  </dd>
                </div>

                <div className="py-2.5 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
                  <dt className="w-[160px] shrink-0 font-inter text-[11.5px] text-[#9fa4ae]">
                    Clúster Louvain
                  </dt>
                  <dd className="text-[#e6e4de] min-w-0">
                    {clusterName}
                    {selectedMetrics?.isBridgeThinker ? ' · Pensador Puente' : ''}
                  </dd>
                </div>

                {selectedMetrics && (
                  <div className="py-2.5 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
                    <dt className="w-[160px] shrink-0 font-inter text-[11.5px] text-[#9fa4ae]">
                      Métricas de red
                    </dt>
                    <dd className="text-[#e6e4de] font-mono text-[12px] min-w-0">
                      {selectedMetrics.degree} vínculos · Peso {selectedMetrics.weightedDegree} · Centralidad {selectedMetrics.betweenness}
                    </dd>
                  </div>
                )}

                <div className="py-2.5 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
                  <dt className="w-[160px] shrink-0 font-inter text-[11.5px] text-[#9fa4ae]">
                    Enlaces / Referencias
                  </dt>
                  <dd className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0">
                    {wikidataQid && (
                      <a
                        href={wikidataUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#7cb3f8] hover:underline font-medium"
                      >
                        Wikidata {wikidataQid} ↗
                      </a>
                    )}
                    {ecosystemLinks.slice(0, 3).map((lnk, idx) => (
                      <a
                        key={`${lnk.url}-${idx}`}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#7cb3f8] hover:underline"
                      >
                        {lnk.titulo} ↗
                      </a>
                    ))}
                    {!wikidataQid && ecosystemLinks.length === 0 && (
                      <span className="text-[#9fa4ae]">Archivo interno TGP</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </header>
        )}

        {/* Divisor horizontal sutil */}
        <hr className="border-0 border-t border-white/[0.08]" />

        {/* SÍNTESIS Y TESIS CENTRAL (sin duplicar párrafos arriba, max-w-[72ch]) */}
        <section className="max-w-[72ch] space-y-4">
          <div className="font-inter text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7cb3f8]">
            Síntesis y Tesis Central
          </div>
          <p
            className="text-[16px] sm:text-[17px] text-[#e6e4de] leading-[1.78] font-normal whitespace-pre-line"
            style={{ textWrap: 'pretty' }}
          >
            {selectedEntity.summary || 'Sin síntesis disponible para esta entidad.'}
          </p>

          {selectedNodeTopics.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {selectedNodeTopics.map((topic) => (
                <span
                  key={topic}
                  className="px-3 py-1 rounded-full font-inter text-[11px] bg-[#24262c] border border-white/10 text-[#9fa4ae]"
                >
                  {topic}
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Bloque de Dossier / Cuerpo Extendido */}
        {(extendedExtract || datosDuros.length > 0) && (
          <section className="max-w-[72ch] space-y-5 border-t border-white/[0.08] pt-8">
            <h3 className="font-inter text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7cb3f8]">
              Dossier y Evidencia Documental
            </h3>

            {extendedExtract && (
              <blockquote
                className="border-l-2 border-[#7cb3f8] pl-4 text-[15px] text-[#e6e4de]/85 leading-[1.75]"
                style={{ textWrap: 'pretty' }}
              >
                {extendedExtract}
              </blockquote>
            )}

            {datosDuros.length > 0 && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-[#24262c] border border-white/10 p-5">
                {datosDuros.map(([k, v]) => (
                  <div key={k} className="space-y-1">
                    <dt className="font-inter text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9fa4ae]">
                      {k.replace(/_/g, ' ')}
                    </dt>
                    <dd className="text-[13.5px] text-[#f5f3ee] leading-snug">
                      {Array.isArray(v) ? v.join(', ') : String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}

        {/* CONTINUAR EL RECORRIDO · CONSTELACIÓN INMEDIATA (tarjetas alineadas con flex-col + mt-auto) */}
        <section className="space-y-5 border-t border-white/[0.08] pt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-inter text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#7cb3f8]">
                Continuar el Recorrido · Constelación Inmediata ({entityEdges.length} puentes)
              </div>
              <p className="text-xs text-[#9fa4ae]">
                Deslizá o usá las flechas ‹ › · Tocá una tarjeta para saltar a su ficha.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollVisor(-1)}
                aria-label="Tarjetas anteriores"
                className="w-9 h-9 rounded-full bg-[#24262c] hover:bg-[#2a2d35] border border-white/15 hover:border-[#7cb3f8]/50 text-[#e6e4de] hover:text-white flex items-center justify-center cursor-pointer opacity-75 hover:opacity-100 transition"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => scrollVisor(1)}
                aria-label="Tarjetas siguientes"
                className="w-9 h-9 rounded-full bg-[#24262c] hover:bg-[#2a2d35] border border-white/15 hover:border-[#7cb3f8]/50 text-[#e6e4de] hover:text-white flex items-center justify-center cursor-pointer opacity-75 hover:opacity-100 transition"
              >
                ›
              </button>
            </div>
          </div>

          <div
            ref={carouselRef}
            className="grid grid-flow-col auto-cols-[minmax(270px,1fr)] md:auto-cols-[calc((100%-40px)/3)] gap-5 overflow-x-auto px-1 py-2 -mx-1 snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {visorCards.map((card) => {
              const isHovered = hoveredTargetId === card.nodeId;
              const shortEpoch = (card.epoch || '').split('(')[0].trim();
              return (
                <button
                  key={card.key}
                  type="button"
                  onMouseEnter={() => card.isDirect && setHoveredTargetId(card.nodeId)}
                  onMouseLeave={() => setHoveredTargetId(null)}
                  onClick={() => {
                    if (onSelectNodeById) {
                      setHoveredTargetId(null);
                      runWithViewTransition(() => onSelectNodeById(card.nodeId));
                    }
                  }}
                  className={`group relative isolate snap-start w-full h-full text-left rounded-[18px] overflow-hidden border transition-[background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer flex flex-col bg-[#24262c] ${
                    isHovered
                      ? 'border-[#7cb3f8]/50 bg-[#2a2d35] shadow-[0_18px_42px_rgba(0,0,0,0.45)]'
                      : 'border-white/10 hover:border-[#7cb3f8]/40 hover:bg-[#2a2d35] hover:shadow-[0_14px_36px_rgba(0,0,0,0.4)]'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full bg-[#202227] overflow-hidden border-b border-white/8 shrink-0">
                    {card.photo ? (
                      <img
                        src={card.photo}
                        alt={card.label}
                        loading="lazy"
                        className="w-full h-full object-cover object-top will-change-transform transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                      />
                    ) : (
                      <div
                        className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#2a2d35] to-[#202227] text-4xl text-white/15"
                        style={{ fontFamily: fontPair.serif }}
                      >
                        {card.label.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className="p-5 flex-1 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-inter text-[10px]">
                      <span className="rounded-full px-2.5 py-0.5 font-medium uppercase tracking-wider bg-[#1b1c20]/85 border border-white/15 text-[#e6e4de]">
                        {card.badge}
                      </span>
                      <span className="text-[#9fa4ae] truncate">
                        {card.direction}{shortEpoch ? ` · ${shortEpoch}` : ''}
                      </span>
                    </div>

                    <h3
                      className="text-xl sm:text-[22px] text-[#f5f3ee] group-hover:text-[#7cb3f8] transition-colors duration-300 leading-snug font-normal"
                      style={{ fontFamily: fontPair.serif }}
                    >
                      {card.label}
                    </h3>

                    {card.excerpt && (
                      <p className="text-xs text-[#e6e4de]/75 group-hover:text-[#e6e4de]/90 leading-relaxed line-clamp-3 transition-colors duration-300">
                        {card.excerpt}
                      </p>
                    )}

                    <div className="mt-auto pt-3 border-t border-white/8 flex items-center justify-between gap-2 font-inter text-[11px] opacity-80 group-hover:opacity-100 transition-opacity duration-300">
                      <span className="text-[#9fa4ae] group-hover:text-[#e6e4de] truncate pr-2 transition-colors">
                        {card.book || 'Ver ficha completa'}
                      </span>
                      <span className="text-[#7cb3f8] shrink-0 text-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5">
                        ›
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </article>

      {/* BOTÓN DISCRETO DE GPS CONSTELACIÓN (cerrado por defecto; solo abre/cierra al clic) */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2 select-none">
        <aside
          className={`w-[248px] rounded-2xl bg-[#24262c]/95 backdrop-blur-xl border border-white/14 shadow-[0_24px_65px_rgba(0,0,0,0.65)] p-3 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            gpsVisible
              ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
              : 'opacity-0 translate-y-3 scale-95 pointer-events-none'
          }`}
          aria-label="Minimapa GPS conceptual"
          aria-hidden={!gpsVisible}
        >
          <div className="flex items-center justify-between font-inter text-[10px] uppercase tracking-[0.14em] text-[#9fa4ae] mb-1.5">
            <span className="text-[#8bb4e0] font-semibold">GPS Constelación</span>
            <span>{minimapData.points.length} vecinos</span>
          </div>

          <svg viewBox="0 0 250 172" className="w-full h-[148px] rounded-xl bg-[#1b1c20] border border-white/8">
            {/* Órbita guía */}
            <ellipse
              cx={minimapData.cx}
              cy={minimapData.cy}
              rx={minimapData.points.length > 6 ? 86 : 74}
              ry={minimapData.points.length > 6 ? 60 : 52}
              fill="none"
              stroke="rgba(230,228,222,0.1)"
              strokeDasharray="2 3"
            />

            {/* Líneas radiales */}
            {minimapData.points.map((pt) => {
              const active = hoveredTargetId === pt.id;
              return (
                <line
                  key={`line-${pt.id}`}
                  x1={minimapData.cx}
                  y1={minimapData.cy}
                  x2={pt.x}
                  y2={pt.y}
                  stroke={active ? '#a8c7fa' : '#8bb4e0'}
                  strokeOpacity={active ? 0.95 : hoveredTargetId ? 0.14 : 0.35}
                  strokeWidth={active ? 2.2 : 1}
                />
              );
            })}

            {/* Nodos vecinos */}
            {minimapData.points.map((pt) => {
              const active = hoveredTargetId === pt.id;
              return (
                <g
                  key={`pt-${pt.id}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredTargetId(pt.id)}
                  onMouseLeave={() => setHoveredTargetId(null)}
                  onClick={() => onSelectNodeById?.(pt.id)}
                >
                  {active && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={11}
                      fill="none"
                      stroke="#a8c7fa"
                      strokeWidth={1.5}
                      opacity={0.75}
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={active ? 6 : 4}
                    fill={active ? '#a8c7fa' : '#8bb4e0'}
                    opacity={active ? 1 : hoveredTargetId ? 0.35 : 0.8}
                  />
                  <title>{pt.label}</title>
                </g>
              );
            })}

            {/* Nodo activo central */}
            <circle cx={minimapData.cx} cy={minimapData.cy} r={8.5} fill="#8bb4e0" fillOpacity={0.22} />
            <circle cx={minimapData.cx} cy={minimapData.cy} r={5} fill="#8bb4e0" stroke="#1b1c20" strokeWidth={1.5} />
          </svg>

          <div className="mt-2 font-inter text-[11px] text-center truncate text-[#e6e4de]/80">
            {hoveredPoint ? (
              <span className="text-[#a8c7fa]">→ {hoveredPoint.label}</span>
            ) : (
              <span>{selectedEntity.label}</span>
            )}
          </div>
        </aside>

        {/* Micro-píldora ambiental que permite invocar el GPS solo si el usuario lo busca */}
        <button
          type="button"
          onClick={() => setGpsVisible((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#24262c]/90 px-3 py-1.5 font-inter text-[10px] uppercase tracking-[0.14em] text-[#e6e4de]/75 backdrop-blur-md shadow-lg transition-[opacity,border-color,color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-100 hover:border-[#8bb4e0]/50 hover:text-white cursor-pointer ${
            gpsVisible ? 'opacity-90 border-[#8bb4e0]/40 text-[#a8c7fa]' : 'opacity-45'
          }`}
        >
          <span>⌖</span>
          <span>GPS · {minimapData.points.length}</span>
        </button>
      </div>
    </div>
  );

  if (mounted && typeof document !== 'undefined') {
    return createPortal(readerNode, document.body);
  }
  return readerNode;
};
