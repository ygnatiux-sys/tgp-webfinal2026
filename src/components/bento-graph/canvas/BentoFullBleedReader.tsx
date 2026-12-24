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
  const [gpsVisible, setGpsVisible] = useState<boolean>(true);
  const [gpsHovered, setGpsHovered] = useState<boolean>(false);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    setIsScrolled(false);
  }, [selectedEntity.id]);

  // GPS Efímero ("Pulse & Vanish"): muestra brevemente al cambiar de ficha y desaparece solo
  useEffect(() => {
    setGpsVisible(true);
    const t = window.setTimeout(() => {
      setGpsVisible(false);
    }, 3600);
    return () => window.clearTimeout(t);
  }, [selectedEntity.id]);

  // También asoma suavemente al señalar una card de conexión y se oculta al retirar el cursor
  useEffect(() => {
    if (hoveredTargetId || gpsHovered || mobileMapOpen) {
      setGpsVisible(true);
      return;
    }
    const t = window.setTimeout(() => {
      setGpsVisible(false);
    }, 1800);
    return () => window.clearTimeout(t);
  }, [hoveredTargetId, gpsHovered, mobileMapOpen]);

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

  const hoveredPoint = minimapData.points.find((p) => p.id === hoveredTargetId) || null;
  const heroPhoto = selectedPhotos[activeCarouselIdx] || selectedPhotos[0] || '';
  const heroObjectPos =
    (selectedEntity.rawNode as any)?.hero_object_position || 'center 20%';

  const parsedEnriched = useMemo(() => {
    const raw = (selectedEntity.rawNode as any)?.enriched_data;
    if (!raw) return null;
    if (typeof raw === 'object') return raw as Record<string, any>;
    try {
      return JSON.parse(String(raw)) as Record<string, any>;
    } catch {
      return null;
    }
  }, [selectedEntity.rawNode]);

  const keyWork = useMemo(() => {
    const obras = parsedEnriched?.obras_clave;
    if (Array.isArray(obras) && obras.length > 0) return String(obras[0]);
    const match = (selectedEntity.epoch || '').match(/\(([^)]+)\)/);
    return match ? match[1] : '';
  }, [parsedEnriched, selectedEntity.epoch]);

  const cleanEpoch = (selectedEntity.epoch || '').replace(/\s*\([^)]*\)/g, '').trim();
  const datosDuros =
    parsedEnriched?.datos_duros && typeof parsedEnriched.datos_duros === 'object'
      ? Object.entries(parsedEnriched.datos_duros)
      : [];
  const extendedExtract =
    typeof parsedEnriched?.extracto_wiki_es === 'string' && parsedEnriched.extracto_wiki_es.trim()
      ? parsedEnriched.extracto_wiki_es.trim()
      : null;

  const readerNode = (
    <div
      ref={scrollContainerRef}
      onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 220)}
      className="tgp-reader-scroll fixed inset-0 z-[70] bg-[#1b1c20] text-[#e6e4de] overflow-y-auto select-text"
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
      <header className="sticky top-0 z-30 bg-[#1b1c20]/90 backdrop-blur-md border-b border-white/10">
        <div className="px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleSafeClose}
              className="px-3.5 py-1.5 rounded-full bg-[#24262c] hover:bg-[#2a2d35] border border-white/15 hover:border-[#8bb4e0]/45 text-xs font-mono text-[#e6e4de] hover:text-[#a8c7fa] cursor-pointer transition shrink-0"
            >
              ← Volver al Grafo <span className="hidden sm:inline">(Esc)</span>
            </button>

            <span
              className={`font-gloock text-base sm:text-lg text-[#f5f3ee] truncate transition-opacity duration-300 ${
                isScrolled ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
              aria-hidden={!isScrolled}
            >
              {selectedEntity.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMapOpen((v) => !v)}
              className="lg:hidden px-3 py-1.5 rounded-full bg-[#24262c] border border-[#8bb4e0]/40 text-[11px] font-mono text-[#8bb4e0] cursor-pointer"
            >
              {mobileMapOpen ? 'Ocultar red' : 'Ver en red'}
            </button>
            <span className="hidden sm:inline text-[11px] font-mono text-[#9fa4ae]">
              Lectura editorial · {entityEdges.length} puentes
            </span>
          </div>
        </div>
        <div className="h-[2px] w-full bg-white/[0.06] overflow-hidden">
          <div className="tgp-reader-progress h-full w-full bg-[#8bb4e0]" />
        </div>
      </header>

      {/* FULL-BLEED HERO BANNER (100% ancho, sin bordes redondeados, sin texto truncado duplicado) */}
      <section className="relative w-full h-[clamp(260px,42dvh,360px)] md:h-[clamp(380px,56dvh,560px)] overflow-hidden bg-[#141519] border-b border-white/10">
        {heroPhoto ? (
          <img
            src={heroPhoto}
            alt={selectedEntity.label}
            className="w-full h-full object-cover"
            style={{ objectPosition: heroObjectPos }}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#24262c] via-[#1b1c20] to-[#121316]" />
        )}

        {/* Degradado oscuro suave para contraste WCAG AA (>= 4.5:1) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(27,28,32,0.22) 0%, rgba(27,28,32,0.48) 48%, rgba(27,28,32,0.96) 100%)'
          }}
        />

        {/* Kicker + Título principal H1 (sin resumen truncado) */}
        <div className="relative z-10 h-full max-w-[1140px] mx-auto px-4 sm:px-8 pb-6 sm:pb-10 flex flex-col justify-end gap-3">
          <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 font-inter text-[11px] font-medium uppercase tracking-[0.16em] text-[#e6e4de]/85">
            <span className="w-1.5 h-1.5 rounded-full bg-[#8bb4e0]" />
            <span className="text-[#a8c7fa]">{selectedEntity.type}</span>
            {selectedCityInfo && (
              <>
                <span className="opacity-45">·</span>
                <span>{selectedCityInfo.cityName}</span>
              </>
            )}
            {cleanEpoch && (
              <>
                <span className="opacity-45">·</span>
                <span>{cleanEpoch}</span>
              </>
            )}
            {keyWork && (
              <>
                <span className="opacity-45">·</span>
                <span className="text-[#e6e4de]/75">{keyWork}</span>
              </>
            )}
          </div>

          <h1
            className="font-gloock text-[#f5f3ee] tracking-tight leading-[1.04]"
            style={{
              fontSize: 'clamp(2rem, 4.4vw, 3.75rem)',
              textWrap: 'balance'
            }}
          >
            {selectedEntity.label}
          </h1>
        </div>
      </section>

      {/* CUERPO EDITORIAL (68ch óptimo de lectura, escala 8/16/24/32/48px) */}
      <article className="py-8 sm:py-12 pb-28 space-y-12">
        {/* Síntesis y Tesis Central */}
        <section className="w-[min(100%-2rem,68ch)] mx-auto space-y-4">
          <div className="font-inter text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8bb4e0]">
            Síntesis y Tesis Central
          </div>
          <p
            className="font-google-sans text-[16px] sm:text-[17px] text-[#e6e4de] leading-[1.78] font-normal whitespace-pre-line"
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

        {/* Bloque de Dossier / Cuerpo Extendido (preparado para contenido D1) */}
        {(extendedExtract || datosDuros.length > 0) && (
          <section className="w-[min(100%-2rem,68ch)] mx-auto space-y-6 border-t border-white/10 pt-8">
            <h2 className="font-inter text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8bb4e0]">
              Dossier y Evidencia Documental
            </h2>

            {extendedExtract && (
              <blockquote
                className="border-l-2 border-[#8bb4e0] pl-4 font-google-sans text-[15px] text-[#e6e4de]/85 leading-[1.75]"
                style={{ textWrap: 'pretty' }}
              >
                {extendedExtract}
              </blockquote>
            )}

            {datosDuros.length > 0 && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#24262c] border border-white/10 p-5">
                {datosDuros.map(([k, v]) => (
                  <div key={k} className="space-y-1">
                    <dt className="font-inter text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9fa4ae]">
                      {k.replace(/_/g, ' ')}
                    </dt>
                    <dd className="font-google-sans text-[13.5px] text-[#f5f3ee] leading-snug">
                      {Array.isArray(v) ? v.join(', ') : String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}

        {/* VISOR EDITORIAL DE CARDS PROTAGONISTAS (alineación uniforme con flex-col + mt-auto) */}
        <section className="max-w-[1140px] mx-auto px-4 sm:px-8 space-y-5 border-t border-white/10 pt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-inter text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#8bb4e0]">
                Continuar el Recorrido · Constelación Inmediata ({entityEdges.length} puentes)
              </div>
              <p className="font-google-sans text-xs text-[#9fa4ae]">
                Deslizá o usá las flechas ‹ › · Tocá una tarjeta para saltar a su ficha.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollVisor(-1)}
                aria-label="Tarjetas anteriores"
                className="w-9 h-9 rounded-full bg-[#24262c] hover:bg-[#2a2d35] border border-white/15 hover:border-[#8bb4e0]/50 text-[#e6e4de] hover:text-white flex items-center justify-center cursor-pointer opacity-75 hover:opacity-100 transition"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => scrollVisor(1)}
                aria-label="Tarjetas siguientes"
                className="w-9 h-9 rounded-full bg-[#24262c] hover:bg-[#2a2d35] border border-white/15 hover:border-[#8bb4e0]/50 text-[#e6e4de] hover:text-white flex items-center justify-center cursor-pointer opacity-75 hover:opacity-100 transition"
              >
                ›
              </button>
            </div>
          </div>

          <div
            ref={carouselRef}
            className="grid grid-flow-col auto-cols-[minmax(280px,1fr)] md:auto-cols-[calc((100%-40px)/3)] gap-5 overflow-x-auto px-1 py-2 -mx-1 snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                  className={`group relative isolate snap-start w-full h-full text-left rounded-[22px] overflow-hidden border transition-[background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer flex flex-col bg-[#24262c] ${
                    isHovered
                      ? 'border-[#8bb4e0]/50 bg-[#2a2d35] shadow-[0_18px_42px_rgba(0,0,0,0.45)]'
                      : 'border-white/10 hover:border-[#8bb4e0]/40 hover:bg-[#2a2d35] hover:shadow-[0_14px_36px_rgba(0,0,0,0.4)]'
                  }`}
                >
                  {/* Imagen protagonista 4:3 fija con encuadre facial seguro */}
                  <div className="relative aspect-[4/3] w-full bg-[#202227] overflow-hidden border-b border-white/8 shrink-0">
                    {card.photo ? (
                      <img
                        src={card.photo}
                        alt={card.label}
                        loading="lazy"
                        className="w-full h-full object-cover object-[50%_18%] will-change-transform transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#2a2d35] to-[#202227] text-4xl font-gloock text-white/15">
                        {card.label.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#24262c]/70 to-transparent" />
                  </div>

                  {/* Cuerpo flexible + pie alineado con mt-auto */}
                  <div className="p-5 flex-1 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-inter text-[10px]">
                      <span className="rounded-full px-2.5 py-0.5 font-medium uppercase tracking-wider bg-[#1b1c20]/85 border border-white/15 text-[#e6e4de]">
                        {card.badge}
                      </span>
                      <span className="text-[#9fa4ae] truncate">
                        {card.direction}{shortEpoch ? ` · ${shortEpoch}` : ''}
                      </span>
                    </div>

                    <h3 className="font-gloock text-xl sm:text-[22px] text-[#f5f3ee] group-hover:text-[#a8c7fa] transition-colors duration-300 leading-snug">
                      {card.label}
                    </h3>

                    {card.excerpt && (
                      <p className="font-google-sans text-xs text-[#e6e4de]/75 group-hover:text-[#e6e4de]/90 leading-relaxed line-clamp-3 transition-colors duration-300">
                        {card.excerpt}
                      </p>
                    )}

                    <div className="mt-auto pt-3 border-t border-white/8 flex items-center justify-between gap-2 font-inter text-[11px] opacity-80 group-hover:opacity-100 transition-opacity duration-300">
                      <span className="text-[#9fa4ae] group-hover:text-[#e6e4de] truncate pr-2 transition-colors">
                        {card.book || 'Ver ficha completa'}
                      </span>
                      <span className="text-[#8bb4e0] shrink-0 text-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5">
                        ›
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Profundizar en TGP (integrado en el mismo ancho de lectura) */}
        {ecosystemLinks.length > 0 && (
          <section className="w-[min(100%-2rem,68ch)] mx-auto space-y-3 border-t border-white/10 pt-8">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#8bb4e0]">
              Profundizar en TGP
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ecosystemLinks.map((lnk, idx) => (
                <a
                  key={`${lnk.url}-${idx}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#24262c] hover:bg-[#2a2d35] border border-white/10 hover:border-[#8bb4e0]/45 text-xs text-[#e6e4de] hover:text-[#a8c7fa] transition"
                >
                  <span className="truncate">{lnk.titulo}</span>
                  <span className="opacity-65 shrink-0">↗</span>
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Línea técnica discreta al pie */}
        <footer className="w-[min(100%-2rem,68ch)] mx-auto pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-mono text-[#9fa4ae]">
          {selectedEntity.rawNode?.wikidata_qid && (
            <span>Wikidata: {selectedEntity.rawNode.wikidata_qid}</span>
          )}
          {selectedMetrics && (
            <>
              <span>Vínculos: {selectedMetrics.degree}</span>
              <span>Peso Acum.: {selectedMetrics.weightedDegree}</span>
              <span>Centralidad: {selectedMetrics.betweenness}</span>
            </>
          )}
        </footer>
      </article>

      {/* MICRO-PÍLDORA DISCRETA + MINIMAPA GPS EFÍMERO ("Pulse & Vanish": aparece al orientar y desaparece solo) */}
      <div
        className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2 select-none"
        onMouseEnter={() => setGpsHovered(true)}
        onMouseLeave={() => setGpsHovered(false)}
      >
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
