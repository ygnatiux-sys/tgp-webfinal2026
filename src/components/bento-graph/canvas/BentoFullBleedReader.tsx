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
  const [gpsVisible, setGpsVisible] = useState<boolean>(false);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);
  const [isVerticalPortrait, setIsVerticalPortrait] = useState<boolean>(false);
  const [railVisible, setRailVisible] = useState<boolean>(false);
  const [railPinned, setRailPinned] = useState<boolean>(false);
  const [trail, setTrail] = useState<Array<{ id: string; label: string }>>(() => [
    { id: selectedEntity.id, label: selectedEntity.label }
  ]);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const railEnterTimerRef = useRef<number | null>(null);
  const railLeaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (railEnterTimerRef.current !== null) window.clearTimeout(railEnterTimerRef.current);
      if (railLeaveTimerRef.current !== null) window.clearTimeout(railLeaveTimerRef.current);
    };
  }, []);

  const handleRailSensorEnter = () => {
    if (railLeaveTimerRef.current !== null) {
      window.clearTimeout(railLeaveTimerRef.current);
      railLeaveTimerRef.current = null;
    }
    if (railVisible) return;
    railEnterTimerRef.current = window.setTimeout(() => {
      setRailVisible(true);
    }, 220);
  };

  const handleRailSensorLeave = () => {
    if (railEnterTimerRef.current !== null) {
      window.clearTimeout(railEnterTimerRef.current);
      railEnterTimerRef.current = null;
    }
  };

  const handleRailMouseEnter = () => {
    if (railLeaveTimerRef.current !== null) {
      window.clearTimeout(railLeaveTimerRef.current);
      railLeaveTimerRef.current = null;
    }
    setRailVisible(true);
  };

  const handleRailMouseLeave = () => {
    if (railPinned) return;
    if (railLeaveTimerRef.current !== null) window.clearTimeout(railLeaveTimerRef.current);
    railLeaveTimerRef.current = window.setTimeout(() => {
      setRailVisible(false);
    }, 900);
  };

  const showReaderRail = railVisible || railPinned;

  useEffect(() => {
    setIsVerticalPortrait(false);
    setGpsVisible(false);
    setTrail((prev) => {
      const idx = prev.findIndex((item) => item.id === selectedEntity.id);
      if (idx >= 0) return prev.slice(0, idx + 1);
      return [...prev.slice(-4), { id: selectedEntity.id, label: selectedEntity.label }];
    });
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    setIsScrolled(false);
  }, [selectedEntity.id, selectedEntity.label]);

  const handleHeroImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) {
      setIsVerticalPortrait(naturalHeight >= naturalWidth);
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
          .tgp-hero-depth {
            transform-origin: center top;
            animation: tgpHeroDepth linear both;
            animation-timeline: --tgp-reader-tl;
            animation-range: 0px 420px;
          }
          @keyframes tgpHeroDepth {
            from { transform: scale(1) translateY(0); opacity: 1; filter: blur(0px); }
            to { transform: scale(0.94) translateY(-10px); opacity: 0.45; filter: blur(2.5px); }
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tgp-reader-progress, .tgp-hero-depth {
            animation: none !important;
          }
          .tgp-reader-progress { display: none !important; }
        }
      `}</style>

      {/* SENSOR + FRAME PROGRESIVO IZQUIERDO DENTRO DE FICHA (soft fade/slide sin conflicto de hover) */}
      {!showReaderRail && (
        <div
          onMouseEnter={handleRailSensorEnter}
          onMouseLeave={handleRailSensorLeave}
          aria-hidden="true"
          className="hidden sm:flex fixed inset-y-0 left-0 w-5 z-[74] items-center justify-start pl-1 pointer-events-auto"
        >
          <span className="w-1 h-14 rounded-full bg-white/25 transition-opacity duration-300" />
        </div>
      )}

      <nav
        data-grafo-reader-rail="true"
        aria-label="Navegación rápida de la ficha"
        onMouseEnter={handleRailMouseEnter}
        onMouseLeave={handleRailMouseLeave}
        className={`hidden sm:flex fixed left-3 top-1/2 -translate-y-1/2 z-[75] flex-col items-center gap-1.5 p-1.5 rounded-2xl bg-[#1e2026]/90 backdrop-blur-xl border border-white/14 shadow-[0_16px_40px_rgba(0,0,0,0.5)] transition-[transform,opacity] duration-300 ease-out ${
          showReaderRail
            ? 'translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-[calc(100%+16px)] opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={handleSafeClose}
          title="Salir de la ficha y volver al Grafo (Esc)"
          aria-label="Volver al Grafo"
          className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#B3D9FF] hover:bg-[#96CAFF] text-[#0C2340] transition cursor-pointer shadow-xs"
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="w-6 h-px bg-white/12 my-0.5" />

        <button
          type="button"
          onClick={() => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          title="Subir al inicio de la ficha"
          aria-label="Subir al inicio"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#c9ced8] hover:bg-white/10 hover:text-white transition cursor-pointer"
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>

        <button
          type="button"
          onClick={() => carouselRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          title="Ir a constelación inmediata"
          aria-label="Ir a constelación"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#c9ced8] hover:bg-white/10 hover:text-white transition cursor-pointer"
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <circle cx="12" cy="12" r="8.5" strokeDasharray="3 3" />
          </svg>
        </button>

        <button
          type="button"
          onClick={() => setGpsVisible((v) => !v)}
          title={gpsVisible ? 'Ocultar radar de vecinos' : 'Mostrar radar de vecinos'}
          aria-label="Radar de vecinos"
          aria-pressed={gpsVisible}
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
            gpsVisible
              ? 'bg-[#7cb3f8]/25 text-[#a8c7fa]'
              : 'text-[#c9ced8] hover:bg-white/10 hover:text-white'
          }`}
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
          </svg>
        </button>

        <div className="w-6 h-px bg-white/12 my-0.5" />

        <button
          type="button"
          onClick={() => setRailPinned((v) => !v)}
          title={railPinned ? 'Desfijar marco progresivo' : 'Fijar marco progresivo'}
          aria-label={railPinned ? 'Desfijar marco' : 'Fijar marco'}
          aria-pressed={railPinned}
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
            railPinned
              ? 'bg-[#7cb3f8]/25 text-[#a8c7fa]'
              : 'text-[#c9ced8] hover:bg-white/10 hover:text-white'
          }`}
        >
          <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 17v5" />
            <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
          </svg>
        </button>
      </nav>

      {/* Barra superior sticky mínima con Breadcrumb Trail interactivo + progreso */}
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

            {trail.length > 1 ? (
              <nav aria-label="Recorrido de lectura" className="flex items-center gap-1.5 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {trail.map((item, idx) => {
                  const isCurrent = idx === trail.length - 1;
                  return (
                    <React.Fragment key={item.id}>
                      {idx > 0 && <span className="text-white/30 text-xs shrink-0">→</span>}
                      {isCurrent ? (
                        <span
                          className="text-sm sm:text-base text-[#f5f3ee] truncate max-w-[200px]"
                          style={{ fontFamily: fontPair.serif }}
                        >
                          {item.label}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectNodeById && runWithViewTransition(() => onSelectNodeById(item.id))}
                          className="text-xs font-inter text-[#9fa4ae] hover:text-[#7cb3f8] truncate max-w-[140px] cursor-pointer transition shrink-0"
                        >
                          {item.label}
                        </button>
                      )}
                    </React.Fragment>
                  );
                })}
              </nav>
            ) : (
              <span
                className={`text-base sm:text-lg text-[#f5f3ee] truncate transition-opacity duration-300 ${
                  isScrolled ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
                style={{ fontFamily: fontPair.serif }}
                aria-hidden={!isScrolled}
              >
                {selectedEntity.label}
              </span>
            )}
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

      {/* CONTENEDOR EDITORIAL CENTRADO (IMAX 16:10 Hero + Cuerpo 72ch + Constelación) */}
      <article className="max-w-[1160px] mx-auto px-4 sm:px-8 py-6 sm:py-9 pb-28 space-y-12">
        {/* HERO IMAX ESTILO AppleShowcaseBento con Scroll-Driven Depth Stack + View Transition */}
        <section
          className="tgp-hero-depth relative w-full min-h-[440px] md:min-h-[500px] lg:min-h-[540px] rounded-[28px] overflow-hidden bg-[#1b1c20] border border-white/10 shadow-[0_30px_70px_-15px_rgba(0,0,0,0.65)] flex items-center"
          style={{ viewTransitionName: 'tgp-reader-hero' } as React.CSSProperties}
        >
          {/* 1. Capa de imagen derecha (66%) */}
          {heroPhoto && (
            <div className="absolute right-0 top-0 bottom-0 w-full md:w-[66%] overflow-hidden bg-[#18191d] flex items-center justify-end">
              <img
                src={heroPhoto}
                alt={selectedEntity.label}
                onLoad={handleHeroImageLoad}
                className={
                  isVerticalPortrait
                    ? 'h-full w-auto max-w-full object-contain object-right'
                    : 'w-full h-full object-cover object-center'
                }
              />
            </div>
          )}

          {/* 2. Máscara de fusión izquierda → derecha (idéntica a AppleShowcaseBento en grafito) */}
          <div
            className="pointer-events-none absolute inset-0 z-10 hidden md:block"
            style={{
              background:
                'linear-gradient(90deg, #1b1c20 0%, #1b1c20 32%, rgba(27,28,32,0.82) 44%, rgba(27,28,32,0.40) 56%, rgba(27,28,32,0.12) 68%, rgba(27,28,32,0) 80%)'
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 z-10 md:hidden"
            style={{
              background:
                'linear-gradient(180deg, rgba(27,28,32,0.35) 0%, rgba(27,28,32,0.78) 48%, #1b1c20 82%)'
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background: 'radial-gradient(circle at 0% 0%, rgba(124,179,248,0.14) 0%, transparent 52%)'
            }}
          />

          {/* 3. Contenido editorial izquierdo */}
          <div className="relative z-20 w-full md:w-[56%] lg:w-[52%] p-6 sm:p-10 lg:p-12 flex flex-col justify-center gap-4">
            <div className="flex flex-wrap items-center gap-2 font-inter text-[11px] tracking-[0.08em] text-[#9fa4ae]">
              <span className="italic opacity-80" style={{ fontFamily: fontPair.serif }}>
                Grafo TGP
              </span>
              <span className="opacity-35">·</span>
              <span className="uppercase tracking-[0.14em] text-[#7cb3f8] font-semibold">
                {selectedEntity.type}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/8 border border-white/10 text-[10px] text-[#e6e4de]/85">
                {clusterName}
              </span>
            </div>

            <div className="space-y-2">
              <h1
                className="text-3xl sm:text-4xl lg:text-[3.2rem] text-[#f5f3ee] leading-[1.03] tracking-tight font-normal drop-shadow-sm"
                style={{ fontFamily: fontPair.serif, textWrap: 'balance' }}
              >
                {selectedEntity.label}
              </h1>
              <h2 className="text-sm sm:text-[15.5px] text-[#e6e4de]/85 font-normal leading-snug line-clamp-2 max-w-lg">
                {subtitleLine}
              </h2>
            </div>

            {/* Propiedades compactas + enlaces #7cb3f8 */}
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 pt-3 border-t border-white/10 text-[12.5px] max-w-lg">
              <div>
                <dt className="font-inter text-[10px] uppercase tracking-[0.12em] text-[#9fa4ae]">Ubicación</dt>
                <dd className="text-[#e6e4de] truncate">
                  {selectedCityInfo?.cityName || [rawNodeAny?.city_name, rawNodeAny?.region].filter(Boolean).join(', ') || 'Transversal'}
                </dd>
              </div>
              <div>
                <dt className="font-inter text-[10px] uppercase tracking-[0.12em] text-[#9fa4ae]">Cronología</dt>
                <dd className="text-[#e6e4de] truncate">{cleanEpoch || 'Sin fecha cerrada'}</dd>
              </div>
              <div>
                <dt className="font-inter text-[10px] uppercase tracking-[0.12em] text-[#9fa4ae]">Obra / Eje</dt>
                <dd className="text-[#e6e4de] truncate">{keyWork || selectedEntity.type}</dd>
              </div>
              {selectedMetrics && (
                <div>
                  <dt className="font-inter text-[10px] uppercase tracking-[0.12em] text-[#9fa4ae]">Red</dt>
                  <dd className="text-[#e6e4de] font-mono text-[11.5px] truncate">
                    {selectedMetrics.degree} vínc. · P {selectedMetrics.weightedDegree} · C {selectedMetrics.betweenness}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 font-inter text-[11.5px]">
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
              {imageSourceHref && (
                <a
                  href={imageSourceHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#7cb3f8] hover:underline"
                >
                  {imageCreditText} ↗
                </a>
              )}
            </div>
          </div>
        </section>

        {/* CUERPO DEL INFORME (centrado debajo del Hero, max-w-[72ch]) */}
        <section className="max-w-[72ch] mx-auto space-y-4">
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
          <section className="max-w-[72ch] mx-auto space-y-5 border-t border-white/[0.08] pt-8">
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

      {/* FLOATING AMBIENT RADIAL MINIMAP (radar translúcido 56px que se expande al hover: clic vecino salta, clic centro vuelve al grafo) */}
      <div
        className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2 select-none"
        onMouseEnter={() => setGpsVisible(true)}
        onMouseLeave={() => setGpsVisible(false)}
      >
        <aside
          className={`w-[236px] rounded-2xl bg-[#1b1c20]/90 backdrop-blur-2xl border border-white/14 shadow-[0_24px_65px_rgba(0,0,0,0.68)] p-3 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            gpsVisible
              ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
              : 'opacity-0 translate-y-2 scale-95 pointer-events-none'
          }`}
          aria-label="Radar radial de constelación"
          aria-hidden={!gpsVisible}
        >
          <div className="flex items-center justify-between font-inter text-[10px] uppercase tracking-[0.14em] text-[#9fa4ae] mb-1.5">
            <span className="text-[#7cb3f8] font-semibold">Radar · {minimapData.points.length}</span>
            <span className="text-[9.5px] opacity-75">Centro = Grafo</span>
          </div>

          <svg viewBox="0 0 250 172" className="w-full h-[144px] rounded-xl bg-[#141519]/90 border border-white/8">
            <ellipse
              cx={minimapData.cx}
              cy={minimapData.cy}
              rx={minimapData.points.length > 6 ? 86 : 74}
              ry={minimapData.points.length > 6 ? 60 : 52}
              fill="none"
              stroke="rgba(124,179,248,0.16)"
              strokeDasharray="2 3"
            />

            {minimapData.points.map((pt) => {
              const active = hoveredTargetId === pt.id;
              return (
                <line
                  key={`line-${pt.id}`}
                  x1={minimapData.cx}
                  y1={minimapData.cy}
                  x2={pt.x}
                  y2={pt.y}
                  stroke={active ? '#a8c7fa' : '#7cb3f8'}
                  strokeOpacity={active ? 0.95 : hoveredTargetId ? 0.16 : 0.36}
                  strokeWidth={active ? 2 : 1}
                />
              );
            })}

            {minimapData.points.map((pt) => {
              const active = hoveredTargetId === pt.id;
              return (
                <g
                  key={`pt-${pt.id}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredTargetId(pt.id)}
                  onMouseLeave={() => setHoveredTargetId(null)}
                  onClick={() => onSelectNodeById && runWithViewTransition(() => onSelectNodeById(pt.id))}
                >
                  {active && (
                    <circle cx={pt.x} cy={pt.y} r={11} fill="none" stroke="#a8c7fa" strokeWidth={1.5} opacity={0.8} />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={active ? 6 : 4.2}
                    fill={active ? '#a8c7fa' : '#7cb3f8'}
                    opacity={active ? 1 : hoveredTargetId ? 0.38 : 0.85}
                  />
                  <title>Saltar a {pt.label}</title>
                </g>
              );
            })}

            {/* Centro interactivo: clic hace zoom-out de vuelta al grafo */}
            <g className="cursor-pointer" onClick={handleSafeClose}>
              <circle cx={minimapData.cx} cy={minimapData.cy} r={10} fill="#7cb3f8" fillOpacity={0.22} />
              <circle cx={minimapData.cx} cy={minimapData.cy} r={5.2} fill="#7cb3f8" stroke="#1b1c20" strokeWidth={1.5} />
              <title>Volver al grafo completo</title>
            </g>
          </svg>

          <div className="mt-2 font-inter text-[11px] text-center truncate text-[#e6e4de]/85">
            {hoveredPoint ? (
              <span className="text-[#7cb3f8]">→ {hoveredPoint.label}</span>
            ) : (
              <span>{selectedEntity.label}</span>
            )}
          </div>
        </aside>

        {/* Mini-radar ambiental circular 56px (en reposo solo puntos luminosos translúcidos) */}
        <button
          type="button"
          onClick={() => setGpsVisible((prev) => !prev)}
          title="Radar de constelación (clic o hover para explorar vecinos / centro para volver al grafo)"
          aria-label="Abrir radar de constelación"
          className="w-14 h-14 rounded-full bg-[#1b1c20]/82 hover:bg-[#24262c]/95 backdrop-blur-xl border border-white/15 hover:border-[#7cb3f8]/55 shadow-[0_12px_32px_rgba(0,0,0,0.55)] flex items-center justify-center cursor-pointer transition-all duration-300"
        >
          <svg viewBox="0 0 56 56" className="w-12 h-12">
            <circle cx="28" cy="28" r="19" fill="none" stroke="rgba(124,179,248,0.22)" strokeDasharray="2 2" />
            {minimapData.points.slice(0, 8).map((pt, idx, arr) => {
              const ang = (idx / Math.max(1, arr.length)) * Math.PI * 2 - Math.PI / 2;
              const x = 28 + Math.cos(ang) * 18;
              const y = 28 + Math.sin(ang) * 18;
              return (
                <g key={`mini-${pt.id}`}>
                  <line x1="28" y1="28" x2={x} y2={y} stroke="#7cb3f8" strokeOpacity="0.32" strokeWidth="0.9" />
                  <circle cx={x} cy={y} r="2.2" fill="#a8c7fa" opacity="0.88" />
                </g>
              );
            })}
            <circle cx="28" cy="28" r="5.5" fill="#7cb3f8" fillOpacity="0.24" />
            <circle cx="28" cy="28" r="3" fill="#7cb3f8" />
          </svg>
        </button>
      </div>
    </div>
  );

  if (mounted && typeof document !== 'undefined') {
    return createPortal(readerNode, document.body);
  }
  return readerNode;
};
