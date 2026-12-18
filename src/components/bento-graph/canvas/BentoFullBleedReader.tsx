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
  const carouselRef = React.useRef<HTMLDivElement | null>(null);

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

      {/* Columna de lectura centrada (Card Vertical IMAX Dark Material + prosa 700px + visor de 3 cards) */}
      <article className="max-w-[920px] mx-auto px-5 sm:px-6 py-8 md:py-12 space-y-12 pb-28">
        {/* CARD VERTICAL IMAX DARK MATERIAL (Títulos monumentales arriba + retrato en gran formato abajo) */}
        <section
          className="max-w-[780px] mx-auto rounded-[28px] border border-white/[0.09] overflow-hidden shadow-[0_32px_90px_rgba(0,0,0,0.68)]"
          style={{
            background:
              'radial-gradient(ellipse 80% 55% at 50% 68%, rgba(223,190,130,0.09) 0%, rgba(28,30,36,0.96) 48%, #15161A 100%)'
          }}
        >
          {/* Bloque tipográfico superior centrado estilo Dark Material IMAX */}
          <div className="px-6 sm:px-12 pt-10 sm:pt-14 pb-8 text-center space-y-4">
            <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.09] text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#ABA69B]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#DFBE82]" />
              <span className="text-[#DFBE82]">{selectedEntity.type}</span>
              {selectedCityInfo && (
                <>
                  <span className="opacity-35">·</span>
                  <span className="text-[#E6E1D6]">{selectedCityInfo.cityName}</span>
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
                  <span className="text-[#DFBE82]">Pensador Puente</span>
                </>
              )}
            </div>

            <h1 className="text-3xl sm:text-5xl font-serif font-semibold text-[#F5F3EE] tracking-tight leading-[1.08]">
              {selectedEntity.label}
            </h1>

            {selectedEntity.summary && (
              <p className="max-w-[560px] mx-auto text-sm sm:text-base text-[#A8ABB4] font-light leading-relaxed line-clamp-2">
                {selectedEntity.summary}
              </p>
            )}

            {selectedNodeTopics.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                {selectedNodeTopics.map((topic) => (
                  <span
                    key={topic}
                    className="px-2.5 py-0.5 rounded-full text-[10.5px] font-mono bg-white/[0.03] border border-white/[0.08] text-[#9AA0A6]"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Retrato / Grabado en gran formato vertical IMAX sin recorte superior */}
          {heroPhoto && (
            <div className="relative px-6 sm:px-12 pb-10 pt-2 flex justify-center">
              <div className="relative max-w-[460px] w-full flex justify-center">
                <img
                  src={heroPhoto}
                  alt={selectedEntity.label}
                  className="max-h-[540px] w-auto max-w-full object-contain rounded-2xl border border-white/[0.1] shadow-[0_28px_70px_rgba(0,0,0,0.85)] bg-[#0E0F12]"
                />
              </div>
            </div>
          )}
        </section>

        {/* Síntesis central en tipografía editorial amplia */}
        <section className="max-w-[700px] mx-auto space-y-3 border-t border-[#E6E1D6]/10 pt-8">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
            Síntesis y Tesis Central
          </div>
          <p className="text-[15.5px] md:text-[16.5px] text-[#DDD7CB] leading-[1.82] font-light whitespace-pre-line">
            {selectedEntity.summary || 'Sin síntesis disponible para esta entidad.'}
          </p>
        </section>

        {/* VISOR EDITORIAL DE 3 CARDS VISUALES CON RETRATO + FLECHAS ‹ › (estilo TGP Hemeroteca) */}
        <section className="space-y-4 border-t border-[#E6E1D6]/10 pt-8">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
                Continuar el Recorrido · Constelación Inmediata ({entityEdges.length} puentes)
              </div>
              <p className="text-xs text-[#8A857B] mt-0.5">
                Pasá el cursor para ubicar en el Minimapa GPS · Tocá una tarjeta para saltar a su ficha.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollVisor(-1)}
                aria-label="Tarjetas anteriores"
                className="w-8 h-8 rounded-full bg-[#1B1C20] hover:bg-[#262932] border border-[#E6E1D6]/15 hover:border-[#DFBE82]/50 text-[#E6E1D6] flex items-center justify-center cursor-pointer transition"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => scrollVisor(1)}
                aria-label="Tarjetas siguientes"
                className="w-8 h-8 rounded-full bg-[#1B1C20] hover:bg-[#262932] border border-[#E6E1D6]/15 hover:border-[#DFBE82]/50 text-[#E6E1D6] flex items-center justify-center cursor-pointer transition"
              >
                ›
              </button>
            </div>
          </div>

          <div
            ref={carouselRef}
            className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory scroll-smooth"
            style={{ scrollbarWidth: 'thin' }}
          >
            {visorCards.map((card) => {
              const isHovered = hoveredTargetId === card.nodeId;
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
                  className={`snap-start shrink-0 w-[268px] sm:w-[282px] text-left rounded-2xl overflow-hidden border transition-all duration-200 cursor-pointer flex flex-col bg-[#1B1C20] group ${
                    isHovered
                      ? 'border-[#DFBE82]/75 shadow-[0_0_28px_rgba(223,190,130,0.18)] -translate-y-0.5'
                      : 'border-[#E6E1D6]/12 hover:border-[#DFBE82]/55 hover:shadow-[0_0_24px_rgba(223,190,130,0.12)] hover:-translate-y-0.5'
                  }`}
                >
                  {/* Retrato / Imagen superior tipo tarjeta editorial TGP */}
                  <div className="relative aspect-[16/10] w-full bg-[#0E0F12] overflow-hidden border-b border-white/8">
                    {card.photo ? (
                      <img
                        src={card.photo}
                        alt={card.label}
                        loading="lazy"
                        className="w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1F222A] to-[#121317] text-2xl font-serif text-[#DFBE82]/45">
                        {card.label.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#1B1C20] to-transparent pointer-events-none" />
                    <span
                      className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[9.5px] font-mono uppercase tracking-wider backdrop-blur-md"
                      style={{
                        backgroundColor: card.badgeBg,
                        color: card.badgeColor,
                        border: `1px solid ${card.badgeBorder}`
                      }}
                    >
                      {card.badge}
                    </span>
                  </div>

                  {/* Cuerpo editorial */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#8A857B]">
                        <span>{card.direction}</span>
                        <span className="truncate">{card.epoch}</span>
                      </div>
                      <h3 className="text-[16px] font-serif text-[#F2EDE4] group-hover:text-[#DFBE82] transition leading-snug">
                        {card.label}
                      </h3>
                      {card.excerpt && (
                        <p className="text-[11.5px] text-[#ABA69B] leading-relaxed line-clamp-3">
                          {card.excerpt}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/8 flex items-center justify-between text-[10.5px] font-mono">
                      <span className="text-[#A8C7FA]/85 truncate pr-2">
                        {card.book || 'Ver ficha completa'}
                      </span>
                      <span className="text-[#DFBE82] shrink-0">→</span>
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

      {/* MINIMAPA GPS CONCEPTUAL SINCRONIZADO (fijo en esquina en escritorio, opcional en celular) */}
      <aside
        className={`${
          mobileMapOpen ? 'block' : 'hidden lg:block'
        } fixed bottom-5 right-5 z-40 w-[256px] rounded-2xl bg-[#18191D]/92 backdrop-blur-md border border-[#E6E1D6]/14 shadow-2xl p-3 select-none`}
        aria-label="Minimapa GPS conceptual"
      >
        <div className="flex items-center justify-between text-[9.5px] font-mono uppercase tracking-wider text-[#ABA69B] mb-1.5">
          <span className="text-[#DFBE82]">GPS Constelación</span>
          <span>{minimapData.points.length} vecinos</span>
        </div>

        <svg viewBox="0 0 250 172" className="w-full h-[156px] rounded-xl bg-[#121316] border border-white/6">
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

        <div className="mt-2 text-[10.5px] font-mono text-center truncate text-[#CFC9BD]">
          {hoveredPoint ? (
            <span className="text-[#DFBE82]">→ {hoveredPoint.label}</span>
          ) : (
            <span>{selectedEntity.label}</span>
          )}
        </div>
      </aside>
    </div>
  );
};
