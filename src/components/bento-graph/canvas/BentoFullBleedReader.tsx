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

  const entityEdges = useMemo(
    () => edges.filter((e) => e.source_id === selectedEntity.id || e.target_id === selectedEntity.id),
    [edges, selectedEntity.id]
  );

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

      {/* Columna de lectura centrada (estilo The Marginalian · 680–720px) */}
      <article className="max-w-[710px] mx-auto px-6 py-10 md:py-14 space-y-10 pb-28">
        {/* Cabecera limpia sin encajonar */}
        <div className="space-y-6">
          {heroPhoto && (
            <div className="flex justify-center">
              <img
                src={heroPhoto}
                alt={selectedEntity.label}
                className="max-h-[380px] w-auto max-w-full object-contain rounded-xl border border-[#E6E1D6]/12 bg-[#0E0F12] shadow-2xl"
              />
            </div>
          )}

          <div className="space-y-3 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-[11px] font-mono uppercase tracking-wider">
              <span className="text-[#DFBE82]">{selectedEntity.type}</span>
              {selectedCityInfo && (
                <>
                  <span className="opacity-35">·</span>
                  <span className="text-[#CFC9BD]">{selectedCityInfo.cityName}</span>
                </>
              )}
              {selectedEntity.epoch && (
                <>
                  <span className="opacity-35">·</span>
                  <span className="text-[#ABA69B]">{selectedEntity.epoch}</span>
                </>
              )}
              {selectedMetrics?.isBridgeThinker && (
                <span className="px-2 py-0.5 rounded-full bg-[#DFBE82]/14 border border-[#DFBE82]/40 text-[#DFBE82] text-[10px]">
                  Pensador Puente
                </span>
              )}
            </div>

            <h1 className="text-3xl md:text-4xl font-serif text-[#F2EDE4] leading-[1.15] tracking-tight">
              {selectedEntity.label}
            </h1>

            {selectedNodeTopics.length > 0 && (
              <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 pt-1">
                {selectedNodeTopics.map((topic) => (
                  <span
                    key={topic}
                    className="px-2.5 py-0.5 rounded-full text-[11px] bg-[#1B1C20] border border-[#E6E1D6]/10 text-[#ABA69B]"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Síntesis central en tipografía editorial amplia */}
        <section className="space-y-3 border-t border-[#E6E1D6]/10 pt-8">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
            Síntesis y Tesis Central
          </div>
          <p className="text-[15.5px] md:text-[16.5px] text-[#DDD7CB] leading-[1.82] font-light whitespace-pre-line">
            {selectedEntity.summary || 'Sin síntesis disponible para esta entidad.'}
          </p>
        </section>

        {/* Los puentes como grilla ancha de 2 columnas (hover ilumina el Minimapa GPS; clic salta al autor) */}
        <section className="space-y-4 border-t border-[#E6E1D6]/10 pt-8">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
              Constelación Inmediata ({entityEdges.length} puentes)
            </div>
            <span className="hidden lg:inline text-[10.5px] font-mono text-[#8A857B]">
              Pasá el cursor para ubicar en el minimapa · Clic para viajar
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {entityEdges.map((e) => {
              const isSource = e.source_id === selectedEntity.id;
              const otherId = isSource ? e.target_id : e.source_id;
              const otherNode = nodes.find((n) => n.id === otherId);
              const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
              const catMeta = EDGE_CATEGORY_META[norm.category] || EDGE_CATEGORY_META.ANALITICA;
              const legacyType = extractLegacyRelationType(e);
              const book = e.book_or_source_title || e.evidence_book;
              const isHovered = hoveredTargetId === otherId;

              return (
                <button
                  key={e.id}
                  type="button"
                  onMouseEnter={() => setHoveredTargetId(otherId)}
                  onMouseLeave={() => setHoveredTargetId(null)}
                  onClick={() => {
                    if (onSelectNodeById && otherNode) {
                      setHoveredTargetId(null);
                      onSelectNodeById(otherId);
                    }
                  }}
                  className={`text-left p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-2 ${
                    isHovered
                      ? 'bg-[#23252C] border-[#DFBE82]/60 shadow-lg'
                      : 'bg-[#1B1C20] border-[#E6E1D6]/10 hover:border-[#DFBE82]/45'
                  }`}
                  style={{ borderLeft: `3px solid ${catMeta.color}` }}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="px-1.5 py-0.5 rounded text-[9.5px] font-mono uppercase"
                        style={{
                          backgroundColor: catMeta.badgeBg,
                          color: catMeta.color,
                          border: `1px solid ${catMeta.badgeBorder}`
                        }}
                      >
                        {norm.relationType}
                      </span>
                      {legacyType && legacyType !== norm.relationType && (
                        <span className="text-[10px] font-mono text-[#A8C7FA]">«{legacyType}»</span>
                      )}
                    </div>
                    <div className="text-sm font-serif text-[#F2EDE4]">
                      <span className="text-[#8A857B] font-sans text-xs mr-1">
                        {isSource ? '→' : '←'}
                      </span>
                      {otherNode?.label || otherId}
                    </div>
                    {e.relation_label && (
                      <p className="text-[11.5px] text-[#ABA69B] leading-relaxed line-clamp-2">
                        {e.relation_label}
                      </p>
                    )}
                  </div>
                  {book && (
                    <div className="text-[10px] font-mono text-[#A8C7FA]/85 truncate pt-1 border-t border-white/6">
                      {book}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Profundizar en TGP (integrado en el mismo recorrido) */}
        {ecosystemLinks.length > 0 && (
          <section className="space-y-3 border-t border-[#E6E1D6]/10 pt-8">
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
        <footer className="pt-6 border-t border-[#E6E1D6]/8 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#7C7870]">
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
