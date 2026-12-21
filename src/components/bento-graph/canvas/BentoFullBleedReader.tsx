// src/components/bento-graph/canvas/BentoFullBleedReader.tsx
// Paso 1: Lector Editorial Full-Bleed estilo The Marginalian + Minimapa SVG GPS Sincronizado
// - Columna de lectura centrada (~700px), retrato sin recorte superior, puentes en 2 columnas clickeables
// - Minimapa GPS en esquina inferior derecha en escritorio (ilumina y pulsa el nodo al hacer hover; plegado en celular)
// - Sincroniza ?autor=<id> para Esc, botón Atrás del navegador y compartir enlaces directos sin perder el zoom del grafo.

import React, { useState, useEffect, useMemo } from 'react';
import type { BentoNode, BentoEdge, EcosystemLink } from '../../../lib/bentoGraphDb';
import type { VisualNode } from '../layouts/mindmapLayout';
import {
  EDGE_CATEGORY_META,
  normalizeConnectorAndCategory,
  extractLegacyRelationType
} from '../../../lib/graphOntology';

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
  const [heroOrientation, setHeroOrientation] = useState<'portrait' | 'landscape' | 'square'>('portrait');
  const carouselRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHeroOrientation('portrait');
  }, [selectedEntity.id]);

  const handleHeroImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) {
      const ratio = naturalWidth / naturalHeight;
      if (ratio >= 1.15) setHeroOrientation('landscape');
      else if (ratio <= 0.88) setHeroOrientation('portrait');
      else setHeroOrientation('square');
    }
  };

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
      if (ev.key === 'Escape') handleSafeClose();
    };
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      if (!params.get('autor')) {
        onClose();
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
    onClose();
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

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141518] text-[#E6E1D6] overflow-y-auto select-text"
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha editorial de ${selectedEntity.label}`}
    >
      {/* Barra superior fija minimalista */}
      <header className="sticky top-0 z-30 bg-[#141518]/92 backdrop-blur-md border-b border-[#E6E1D6]/8 px-5 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleSafeClose}
          className="px-3.5 py-1.5 rounded-full bg-[#1B1C20] hover:bg-[#25272E] border border-[#E6E1D6]/14 text-xs font-mono text-[#E6E1D6] hover:text-[#DFBE82] cursor-pointer transition"
        >
          ← Volver al Grafo (Esc)
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileMapOpen((v) => !v)}
            className="lg:hidden px-3 py-1.5 rounded-full bg-[#1B1C20] border border-[#DFBE82]/35 text-[11px] font-mono text-[#DFBE82] cursor-pointer"
          >
            {mobileMapOpen ? 'Ocultar red' : 'Ver en red'}
          </button>
          <span className="hidden sm:inline text-[11px] font-mono text-[#8A857B]">
            Lectura editorial · {entityEdges.length} puentes
          </span>
        </div>
      </header>

      {/* Columna de lectura centrada (Hero Card adaptativa + prosa 700px + visor libre 3 cards) */}
      <article className="max-w-[1140px] mx-auto px-5 sm:px-8 py-8 md:py-12 space-y-12 pb-28">
        {/* CARD HERO ADAPTATIVA (Imagen wiki/R2 protagonista ajustada dinámicamente al perfil) */}
        <section
          className="max-w-[820px] mx-auto rounded-[28px] border border-white/10 overflow-hidden shadow-[0_32px_90px_rgba(0,0,0,0.72)] bg-[#18181c]"
          style={{
            background:
              'radial-gradient(ellipse 80% 55% at 50% 68%, rgba(212,175,55,0.08) 0%, rgba(24,24,28,0.96) 52%, #141519 100%)'
          }}
        >
          {/* Bloque tipográfico superior centrado (Gloock H1 + Jakarta Plus sub + Inter metadata) */}
          <div className="px-6 sm:px-12 pt-10 sm:pt-12 pb-8 text-center space-y-4">
            <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.04] border border-white/10 font-inter text-[10.5px] font-medium uppercase tracking-[0.16em] text-white/60">
              <span className="w-1.5 h-1.5 rounded-full bg-[#d4af37]" />
              <span className="text-[#f5d061]">{selectedEntity.type}</span>
              {selectedCityInfo && (
                <>
                  <span className="opacity-35">·</span>
                  <span className="text-white/85">{selectedCityInfo.cityName}</span>
                </>
              )}
              {selectedEntity.epoch && (
                <>
                  <span className="opacity-35">·</span>
                  <span>{selectedEntity.epoch}</span>
                </>
              )}
              {selectedMetrics?.isBridgeThinker && (
                <>
                  <span className="opacity-35">·</span>
                  <span className="text-[#f5d061]">Pensador Puente</span>
                </>
              )}
            </div>

            <h1 className="font-gloock text-3xl sm:text-5xl text-white tracking-tight leading-[1.06]">
              {selectedEntity.label}
            </h1>

            {selectedEntity.summary && (
              <p className="max-w-[580px] mx-auto font-google-sans text-sm sm:text-base text-white/70 font-normal leading-relaxed line-clamp-2">
                {selectedEntity.summary}
              </p>
            )}

            {selectedNodeTopics.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                {selectedNodeTopics.map((topic) => (
                  <span
                    key={topic}
                    className="px-2.5 py-0.5 rounded-full font-inter text-[10.5px] bg-white/[0.04] border border-white/10 text-white/60"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Imagen protagonista adaptada dinámicamente al tamaño de la card (16:10 / 3:4 / 1:1) */}
          {heroPhoto && (
            <div className="relative px-4 sm:px-8 pb-8 pt-1 flex justify-center">
              <div
                className={`relative overflow-hidden rounded-[22px] border border-white/10 bg-[#101014] shadow-[0_28px_70px_rgba(0,0,0,0.85)] ${
                  heroOrientation === 'landscape'
                    ? 'aspect-[16/10] w-full'
                    : heroOrientation === 'square'
                    ? 'aspect-square w-full max-w-[540px]'
                    : 'aspect-[3/4] w-full max-w-[520px]'
                }`}
              >
                <img
                  src={heroPhoto}
                  alt={selectedEntity.label}
                  onLoad={handleHeroImageLoad}
                  className="h-full w-full object-cover object-[50%_22%] grayscale-[10%] contrast-[1.06] brightness-[0.97]"
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(ellipse at 50% 42%, transparent 42%, rgba(14,14,18,0.42) 78%, rgba(14,14,18,0.84) 100%)'
                  }}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#141519]/85 to-transparent" />
              </div>
            </div>
          )}
        </section>

        {/* Síntesis central en tipografía editorial amplia */}
        <section className="max-w-[700px] mx-auto space-y-3 border-t border-white/10 pt-8">
          <div className="font-inter text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#d4af37]">
            Síntesis y Tesis Central
          </div>
          <p className="font-google-sans text-[15.5px] md:text-[16.5px] text-[#DDD7CB] leading-[1.82] font-normal whitespace-pre-line">
            {selectedEntity.summary || 'Sin síntesis disponible para esta entidad.'}
          </p>
        </section>

        {/* VISOR EDITORIAL DE CARDS PROTAGONISTAS (Ancho libre 1060px sin compresión) */}
        <section className="max-w-[1060px] mx-auto space-y-5 border-t border-white/10 pt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-inter text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
                Continuar el Recorrido · Constelación Inmediata ({entityEdges.length} puentes)
              </div>
              <p className="font-google-sans text-xs text-white/50">
                Pasá el cursor para ubicar en la constelación · Tocá una tarjeta para saltar a su ficha.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollVisor(-1)}
                aria-label="Tarjetas anteriores"
                className="w-9 h-9 rounded-full bg-[#18181c] hover:bg-[#22232b] border border-white/15 hover:border-[#d4af37]/55 text-white/80 hover:text-white flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100 transition"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => scrollVisor(1)}
                aria-label="Tarjetas siguientes"
                className="w-9 h-9 rounded-full bg-[#18181c] hover:bg-[#22232b] border border-white/15 hover:border-[#d4af37]/55 text-white/80 hover:text-white flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100 transition"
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
                      onSelectNodeById(card.nodeId);
                    }
                  }}
                  className={`group relative isolate snap-start w-full text-left rounded-[24px] overflow-hidden border transition-[background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer flex flex-col bg-[#18181c] ${
                    isHovered
                      ? 'border-[#d4af37]/65 bg-[#1d1d23] shadow-[0_18px_42px_rgba(0,0,0,0.65)]'
                      : 'border-white/10 hover:border-[#d4af37]/50 hover:bg-[#1d1d23] hover:shadow-[0_14px_36px_rgba(0,0,0,0.55)]'
                  }`}
                >
                  {/* Imagen protagonista 4:3 (100% limpia, cero badges tapando el rostro) + vignette artsy */}
                  <div className="relative aspect-[4/3] w-full bg-[#101014] overflow-hidden border-b border-white/8">
                    {card.photo ? (
                      <img
                        src={card.photo}
                        alt={card.label}
                        loading="lazy"
                        className="w-full h-full object-cover object-[50%_20%] grayscale-[12%] contrast-[1.06] brightness-[0.96] will-change-transform transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#20222b] to-[#111216] text-4xl font-gloock text-white/15">
                        {card.label.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div
                      className="pointer-events-none absolute inset-0 transition-opacity duration-500 group-hover:opacity-80"
                      style={{
                        background:
                          'radial-gradient(ellipse at 50% 40%, transparent 46%, rgba(14,14,18,0.4) 80%, rgba(14,14,18,0.82) 100%)',
                      }}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#18181c] via-[#18181c]/35 to-transparent" />
                  </div>

                  {/* Ubicación estratégica de data debajo de la foto: Badge + Año + Gloock + Jakarta */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-3.5">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-inter text-[10px]">
                        <span
                          className="rounded-full px-2.5 py-0.5 font-medium uppercase tracking-wider"
                          style={{
                            backgroundColor: card.badgeBg,
                            color: card.badgeColor,
                            border: `1px solid ${card.badgeBorder}`
                          }}
                        >
                          {card.badge}
                        </span>
                        <span className="text-white/45 truncate">
                          {card.direction}{shortEpoch ? ` · ${shortEpoch}` : ''}
                        </span>
                      </div>

                      <h3 className="font-gloock text-xl sm:text-[22px] text-white group-hover:text-[#f5d061] transition-colors duration-300 leading-snug">
                        {card.label}
                      </h3>

                      {card.excerpt && (
                        <p className="font-google-sans text-xs text-white/65 group-hover:text-white/85 leading-relaxed line-clamp-3 transition-colors duration-300">
                          {card.excerpt}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/8 flex items-center justify-between gap-2 font-inter text-[11px] opacity-75 group-hover:opacity-100 transition-opacity duration-300">
                      <span className="text-white/50 group-hover:text-white/75 truncate pr-2 transition-colors">
                        {card.book || 'Ver ficha completa'}
                      </span>
                      <span className="text-[#d4af37] shrink-0 text-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5">
                        ›
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Profundizar en TGP (integrado en el mismo recorrido) */}
        {ecosystemLinks.length > 0 && (
          <section className="max-w-[700px] mx-auto space-y-3 border-t border-[#E6E1D6]/10 pt-8">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
              Profundizar en TGP
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ecosystemLinks.map((lnk, idx) => (
                <a
                  key={`${lnk.url}-${idx}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#1B1C20] hover:bg-[#23252C] border border-[#E6E1D6]/10 hover:border-[#DFBE82]/45 text-xs text-[#F2EDE4] hover:text-[#DFBE82] transition"
                >
                  <span className="truncate">{lnk.titulo}</span>
                  <span className="opacity-65 shrink-0">↗</span>
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Línea técnica discreta al pie */}
        <footer className="max-w-[700px] mx-auto pt-6 border-t border-[#E6E1D6]/8 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#7C7870]">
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
          className={`w-[248px] rounded-2xl bg-[#14151a]/95 backdrop-blur-xl border border-white/14 shadow-[0_24px_65px_rgba(0,0,0,0.85)] p-3 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            gpsVisible
              ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
              : 'opacity-0 translate-y-3 scale-95 pointer-events-none'
          }`}
          aria-label="Minimapa GPS conceptual"
          aria-hidden={!gpsVisible}
        >
          <div className="flex items-center justify-between font-inter text-[10px] uppercase tracking-[0.14em] text-white/55 mb-1.5">
            <span className="text-[#d4af37] font-semibold">GPS Constelación</span>
            <span>{minimapData.points.length} vecinos</span>
          </div>

          <svg viewBox="0 0 250 172" className="w-full h-[148px] rounded-xl bg-[#0e0f13] border border-white/8">
            {/* Órbita guía */}
            <ellipse
              cx={minimapData.cx}
              cy={minimapData.cy}
              rx={minimapData.points.length > 6 ? 86 : 74}
              ry={minimapData.points.length > 6 ? 60 : 52}
              fill="none"
              stroke="rgba(230,225,214,0.08)"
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
                  stroke={active ? '#DFBE82' : pt.color}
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
                      stroke="#DFBE82"
                      strokeWidth={1.5}
                      opacity={0.75}
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={active ? 6 : 4}
                    fill={active ? '#DFBE82' : pt.color}
                    opacity={active ? 1 : hoveredTargetId ? 0.35 : 0.85}
                  />
                  <title>{pt.label}</title>
                </g>
              );
            })}

            {/* Nodo activo central */}
            <circle cx={minimapData.cx} cy={minimapData.cy} r={8.5} fill="#DFBE82" fillOpacity={0.22} />
            <circle cx={minimapData.cx} cy={minimapData.cy} r={5} fill="#DFBE82" stroke="#141518" strokeWidth={1.5} />
          </svg>

          <div className="mt-2 font-inter text-[11px] text-center truncate text-white/75">
            {hoveredPoint ? (
              <span className="text-[#f5d061]">→ {hoveredPoint.label}</span>
            ) : (
              <span>{selectedEntity.label}</span>
            )}
          </div>
        </aside>

        {/* Micro-píldora ambiental que permite invocar el GPS solo si el usuario lo busca */}
        <button
          type="button"
          onClick={() => setGpsVisible((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#14151a]/85 px-3 py-1.5 font-inter text-[10px] uppercase tracking-[0.14em] text-white/70 backdrop-blur-md shadow-lg transition-[opacity,border-color,color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-100 hover:border-[#d4af37]/55 hover:text-white cursor-pointer ${
            gpsVisible ? 'opacity-90 border-[#d4af37]/40 text-[#f5d061]' : 'opacity-35'
          }`}
        >
          <span>⌖</span>
          <span>GPS · {minimapData.points.length}</span>
        </button>
      </div>
    </div>
  );
};
