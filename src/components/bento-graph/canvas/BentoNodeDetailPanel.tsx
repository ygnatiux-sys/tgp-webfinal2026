// src/components/bento-graph/canvas/BentoNodeDetailPanel.tsx
import React, { useState, useEffect } from 'react';
import type { BentoNode, BentoEdge, EcosystemLink } from '../../../lib/bentoGraphDb';
import type { VisualNode } from '../layouts/mindmapLayout';
import {
  EDGE_CATEGORY_META,
  normalizeConnectorAndCategory,
  extractLegacyRelationType,
  extractEvidenceRefs
} from '../../../lib/graphOntology';

interface BentoNodeDetailPanelProps {
  selectedEntity: VisualNode;
  nodes: BentoNode[];
  edges: BentoEdge[];
  selectedTopics: string[];
  toggleTopicPill: (topic: string) => void;
  selectedMetrics?: {
    communityColor: string;
    communityName: string;
    degree: number;
    weightedDegree: number;
    betweenness: string | number;
    isBridgeThinker?: boolean;
  };
  selectedCityInfo: { cityName: string } | null;
  selectedNodeTopics: string[];
  selectedPhotos: string[];
  activeCarouselIdx: number;
  setActiveCarouselIdx: (idx: number) => void;
  currentHubId?: string;
  ecosystemLinks?: EcosystemLink[];
  onClose: () => void;
  onSelectNodeById?: (nodeId: string) => void;
  onRunSomaPrompt?: (prompt: string, hubId?: string) => void;
}

export const BentoNodeDetailPanel: React.FC<BentoNodeDetailPanelProps> = ({
  selectedEntity,
  nodes,
  edges,
  selectedTopics,
  toggleTopicPill,
  selectedMetrics,
  selectedCityInfo,
  selectedNodeTopics,
  selectedPhotos,
  activeCarouselIdx,
  setActiveCarouselIdx,
  currentHubId,
  ecosystemLinks = [],
  onClose,
  onSelectNodeById,
  onRunSomaPrompt
}) => {
  const [isExpandedModalOpen, setIsExpandedModalOpen] = useState(false);

  useEffect(() => {
    if (!isExpandedModalOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsExpandedModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isExpandedModalOpen]);

  const entityEdges = edges.filter(
    (e) => e.source_id === selectedEntity.id || e.target_id === selectedEntity.id
  );

  return (
    <>
    <aside
      className="relative z-30 w-[28%] min-w-90 max-w-120 h-full bg-[#1E2024]/95 backdrop-blur-xl border-r border-white/10 flex flex-col justify-between overflow-y-auto shadow-2xl transition-all duration-300"
    >
      {/* Cabecera del Panel */}
      <div className="p-5 border-b border-white/8 flex items-center justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2 py-0.5 rounded-md bg-white/6 border border-white/10 text-[10px] font-light tracking-wider uppercase text-[#A8C7FA]">
            {selectedEntity.type}
          </span>
          {selectedCityInfo && (
            <span className="px-2 py-0.5 rounded-md bg-[#E5C158]/15 border border-[#E5C158]/40 text-[10px] font-medium tracking-wide text-[#E5C158]">
              📍 {selectedCityInfo.cityName}
            </span>
          )}
          {selectedMetrics?.isBridgeThinker && (
            <span className="px-2 py-0.5 rounded-md bg-[#E5C158]/15 border border-[#E5C158]/40 text-[10px] font-medium tracking-wider text-[#E5C158]">
              🌉 Pensador Puente
            </span>
          )}
          <span className="text-xs font-light text-[#9AA0A6]">{selectedEntity.epoch || ''}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsExpandedModalOpen(true)}
            className="px-2.5 py-1 rounded-md bg-[#DFBE82]/15 hover:bg-[#DFBE82]/28 border border-[#DFBE82]/45 text-[#DFBE82] text-[10.5px] font-medium tracking-wide cursor-pointer transition"
            title="Abrir ficha biográfica y conexiones en pantalla ampliada sin salir del grafo"
          >
            ⤢ Expandir ficha
          </button>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-md bg-white/4 hover:bg-white/10 text-[#C4C7CE] flex items-center justify-center text-xs cursor-pointer transition"
            title="Cerrar Panel"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Cuerpo con Información Detallada, Topología Louvain y Carrusel */}
      <div className="p-5 flex-1 space-y-5 overflow-y-auto">
        {/* Foto Principal / Carrusel */}
        {selectedPhotos.length > 0 && (
          <div className="space-y-2">
            <div className="aspect-4/3 w-full rounded-[10px] overflow-hidden bg-black border border-white/10 relative">
              <img
                src={selectedPhotos[activeCarouselIdx] || selectedPhotos[0]}
                alt={selectedEntity.label}
                className="w-full h-full object-cover transition-opacity duration-300"
               loading="lazy" decoding="async"/>
              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-[5px] bg-black/75 text-[10px] font-light text-white">
                {activeCarouselIdx + 1} / {selectedPhotos.length}
              </span>
            </div>

            {selectedPhotos.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {selectedPhotos.map((pUrl: string, idx: number) => (
                  <button
                    key={idx}
                    onClick={() => setActiveCarouselIdx(idx)}
                    className={`w-14 h-11 rounded-md overflow-hidden border shrink-0 cursor-pointer ${
                      activeCarouselIdx === idx ? 'border-[#A8C7FA]' : 'border-white/15'
                    }`}
                  >
                    <img src={pUrl} alt="" className="w-full h-full object-cover"  loading="lazy" decoding="async"/>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <h3 className="text-xl font-normal text-white tracking-wide">{selectedEntity.label}</h3>
          {selectedEntity.rawNode?.wikidata_qid && (
            <div className="text-[11px] font-light text-[#A8C7FA] mt-0.5">
              Wikidata: {selectedEntity.rawNode.wikidata_qid}
            </div>
          )}

          {/* Píldoras de Saberes / Temas del Pensador */}
          {selectedNodeTopics.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {selectedNodeTopics.map((topic) => {
                const isAct = selectedTopics.includes(topic);
                return (
                  <button
                    key={topic}
                    onClick={() => toggleTopicPill(topic)}
                    className={`px-2 py-0.5 rounded-full text-[10px] border cursor-pointer transition ${
                      isAct
                        ? 'bg-[#D3E3FD] text-[#041E49] border-[#D3E3FD] font-medium'
                        : 'bg-white/5 text-[#C4C7CE] border-white/12 hover:border-[#A8C7FA]'
                    }`}
                    title="Filtrar grafo y recalcular Louvain por este tema"
                  >
                    🏷️ {topic}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Métricas de Red (Graphology: Comunidad Louvain + Peso + Centralidad) */}
        {selectedMetrics && (
          <div className="p-3.5 rounded-[10px] bg-[#181A1E] border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-[#9AA0A6]">
                Clúster Louvain (Zeitgeist)
              </span>
              <span
                className="px-2 py-0.5 rounded text-[10px] font-medium"
                style={{
                  backgroundColor: `${selectedMetrics.communityColor}22`,
                  color: selectedMetrics.communityColor,
                  border: `1px solid ${selectedMetrics.communityColor}66`
                }}
              >
                {selectedMetrics.communityName}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-1.5 rounded bg-[#22252A]">
                <div className="text-[10px] text-[#8E939B]">Vínculos</div>
                <div className="text-xs font-medium text-white">{selectedMetrics.degree}</div>
              </div>
              <div className="p-1.5 rounded bg-[#22252A]">
                <div className="text-[10px] text-[#8E939B]">Peso Acum.</div>
                <div className="text-xs font-medium text-[#E5C158]">{selectedMetrics.weightedDegree}</div>
              </div>
              <div className="p-1.5 rounded bg-[#22252A]">
                <div className="text-[10px] text-[#8E939B]">Centralidad</div>
                <div className="text-xs font-medium text-[#A8C7FA]">{selectedMetrics.betweenness}</div>
              </div>
            </div>
          </div>
        )}

        {/* Síntesis / Abstract */}
        <div className="p-4 rounded-[10px] bg-[#25282E] border border-white/8 text-xs font-light text-[#E3E5E8] leading-relaxed">
          <div className="text-[10px] font-light tracking-wider uppercase text-[#9AA0A6] mb-1.5">
            Síntesis Verificada / Abstract
          </div>
          {selectedEntity.summary || 'Sin síntesis disponible para esta entidad.'}
        </div>

        {/* Conexiones Historiográficas Tipadas y Ponderadas */}
        <div className="space-y-2">
          <div className="text-[11px] font-light tracking-wider uppercase text-[#9AA0A6]">
            Conexiones Historiográficas Ponderadas
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {edges
              .filter((e) => e.source_id === selectedEntity.id || e.target_id === selectedEntity.id)
              .map((e) => {
                const isSource = e.source_id === selectedEntity.id;
                const otherId = isSource ? e.target_id : e.source_id;
                const otherNode = nodes.find((n) => n.id === otherId);
                const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
                const catMeta = EDGE_CATEGORY_META[norm.category] || EDGE_CATEGORY_META.ANALITICA;
                const weight = Number(e.weight || 1.0);
                const legacyType = extractLegacyRelationType(e);
                const refs = extractEvidenceRefs(e);
                const evCount = Math.max(1, Number(e.evidence_count || refs.length || 1));
                const book = e.book_or_source_title || e.evidence_book;
                const layerBadge = e.layer === 'analogica' || norm.layer === 'analogica' ? '╌ Analógica' : '━ Analítica';

                return (
                  <div
                    key={e.id}
                    className="p-2.5 rounded-lg bg-[#22252A] border border-white/8 text-xs flex flex-col gap-1.5"
                    style={{ borderLeft: `3px solid ${catMeta.color}` }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-medium uppercase tracking-wider"
                        style={{
                          backgroundColor: catMeta.badgeBg,
                          color: catMeta.color,
                          border: `1px solid ${catMeta.badgeBorder}`
                        }}
                      >
                        {layerBadge} · {norm.relationType}
                      </span>
                      <span className="text-[10px] font-medium text-[#E5C158]">
                        Peso {weight.toFixed(1)} · ×{evCount}
                      </span>
                    </div>
                    {legacyType && legacyType !== norm.relationType && (
                      <div className="text-[10px] text-[#A8C7FA] font-mono">
                        Matiz histórico: «{legacyType}»
                      </div>
                    )}
                    <div className="text-[11px] text-[#C4C7CE] font-light">
                      {isSource ? '➔ Hacia:' : '⬅ Desde:'}{' '}
                      {onSelectNodeById && otherNode ? (
                        <button
                          type="button"
                          onClick={() => onSelectNodeById(otherId)}
                          className="text-white hover:text-[#DFBE82] underline decoration-white/25 hover:decoration-[#DFBE82] font-normal cursor-pointer transition text-left"
                          title={`Saltar a la ficha de ${otherNode.label}`}
                        >
                          {otherNode.label}
                        </button>
                      ) : (
                        <strong className="text-white font-normal">{otherNode?.label || otherId}</strong>
                      )}
                    </div>
                    {book && (
                      <div className="text-[10px] text-[#A8C7FA] italic">📖 {book}</div>
                    )}
                    {refs.length > 1 && (
                      <div className="text-[10px] text-emerald-300/90">
                        Refs ({refs.length}): {refs.join(' · ')}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>

        {/* Profundizar en TGP (enlaces salientes del ecosistema) */}
        {ecosystemLinks.length > 0 && (
          <div className="pt-4 border-t border-white/8 space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#DFBE82]">
              Profundizar en TGP
            </div>
            <div className="space-y-1.5">
              {ecosystemLinks.map((lnk, idx) => (
                <a
                  key={`${lnk.url}-${idx}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.03] hover:bg-[#DFBE82]/10 border border-white/8 hover:border-[#DFBE82]/35 text-[11.5px] text-[#E6E1D6] hover:text-[#DFBE82] transition"
                >
                  <span className="truncate">{lnk.titulo}</span>
                  <span className="text-[10px] font-mono opacity-70 shrink-0">↗</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Botonera Inferior: Correr Soma-Wiki-Light sobre este nodo */}
      <div className="p-4 border-t border-white/8 bg-[#22252A] flex items-center gap-2">
        <button
          title="⚡ Usa Gemini API (consume tokens · pide confirmación antes de ejecutar)"
          onClick={() => {
            const promptText = `Sintetizá la red intelectual, filiaciones, polémicas y obras probatorias en torno a ${selectedEntity.label}`;
            if (onRunSomaPrompt) {
              onRunSomaPrompt(promptText, selectedEntity.hubId || currentHubId);
            } else {
              window.dispatchEvent(
                new CustomEvent('tgp:run-soma', {
                  detail: { prompt: promptText, hubId: selectedEntity.hubId || currentHubId }
                })
              );
            }
          }}
          className="group relative flex-1 py-2.5 rounded-lg bg-[#D3E3FD] hover:bg-[#B8D1FC] text-[#041E49] font-medium text-xs tracking-wider cursor-pointer transition shadow-xs"
        >
          ⚡ Run Soma sobre {selectedEntity.label.split(' ')[0]}
          <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 p-2 rounded-lg bg-[#14171F] border border-[#DFBE82]/60 text-[#F3E4C3] text-[10.5px] font-normal tracking-normal text-left leading-snug shadow-xl z-50">
            ⚡ Consume tokens de Gemini API y guarda dossier en D1. Pide confirmación antes de correr.
          </span>
        </button>
      </div>
    </aside>

    {/* MODAL DE FICHA EXPANDIDA (LECTURA PROFUNDA SIN SALIR DEL GRAFO) */}
    {isExpandedModalOpen && (
      <div
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) setIsExpandedModalOpen(false);
        }}
      >
        <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-[#161920] border border-[#DFBE82]/35 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#1B1F28]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[#A8C7FA]/15 border border-[#A8C7FA]/35 text-[10px] uppercase tracking-wider text-[#A8C7FA]">
                {selectedEntity.type}
              </span>
              {selectedCityInfo && (
                <span className="px-2 py-0.5 rounded bg-[#E5C158]/15 border border-[#E5C158]/40 text-[10px] text-[#E5C158]">
                  📍 {selectedCityInfo.cityName}
                </span>
              )}
              {selectedEntity.epoch && (
                <span className="text-xs text-[#9AA0A6]">{selectedEntity.epoch}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsExpandedModalOpen(false)}
              className="px-3 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-white cursor-pointer transition"
            >
              ✕ Volver al Grafo
            </button>
          </div>

          <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-5 space-y-4">
              {selectedPhotos.length > 0 && (
                <div className="aspect-4/3 w-full rounded-xl overflow-hidden bg-black border border-white/12">
                  <img
                    src={selectedPhotos[activeCarouselIdx] || selectedPhotos[0]}
                    alt={selectedEntity.label}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div>
                <h2 className="text-2xl font-semibold text-white tracking-wide leading-snug">
                  {selectedEntity.label}
                </h2>
                {selectedEntity.rawNode?.wikidata_qid && (
                  <div className="text-xs text-[#A8C7FA] mt-1 font-mono">
                    Wikidata: {selectedEntity.rawNode.wikidata_qid}
                  </div>
                )}
              </div>
              {selectedNodeTopics.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedNodeTopics.map((topic) => (
                    <span
                      key={topic}
                      className="px-2.5 py-1 rounded-full text-[11px] bg-white/6 border border-white/12 text-[#D5D8DE]"
                    >
                      🏷️ {topic}
                    </span>
                  ))}
                </div>
              )}
              {selectedMetrics && (
                <div className="grid grid-cols-3 gap-2 text-center pt-1">
                  <div className="p-2 rounded-lg bg-[#20242D] border border-white/8">
                    <div className="text-[10px] text-[#8E939B]">Vínculos</div>
                    <div className="text-sm font-semibold text-white">{selectedMetrics.degree}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#20242D] border border-white/8">
                    <div className="text-[10px] text-[#8E939B]">Peso Acum.</div>
                    <div className="text-sm font-semibold text-[#E5C158]">{selectedMetrics.weightedDegree}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#20242D] border border-white/8">
                    <div className="text-[10px] text-[#8E939B]">Centralidad</div>
                    <div className="text-sm font-semibold text-[#A8C7FA]">{selectedMetrics.betweenness}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="md:col-span-7 space-y-5">
              <div className="p-4 rounded-xl bg-[#1E222B] border border-white/10">
                <div className="text-[10px] uppercase tracking-widest text-[#DFBE82] mb-2">
                  Síntesis Biográfica y Tesis Central
                </div>
                <p className="text-sm text-[#E6E8EC] leading-relaxed font-light whitespace-pre-line">
                  {selectedEntity.summary || 'Sin síntesis disponible para esta entidad.'}
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="text-[11px] uppercase tracking-widest text-[#9AA0A6]">
                  Red Inmediata ({entityEdges.length} puentes — clic en un autor para saltar)
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {entityEdges.map((e) => {
                    const isSource = e.source_id === selectedEntity.id;
                    const otherId = isSource ? e.target_id : e.source_id;
                    const otherNode = nodes.find((n) => n.id === otherId);
                    const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
                    const catMeta = EDGE_CATEGORY_META[norm.category] || EDGE_CATEGORY_META.ANALITICA;
                    const legacyType = extractLegacyRelationType(e);
                    const book = e.book_or_source_title || e.evidence_book;
                    return (
                      <div
                        key={e.id}
                        className="p-3 rounded-xl bg-[#1D2028] border border-white/10 flex items-start justify-between gap-3"
                        style={{ borderLeft: `3px solid ${catMeta.color}` }}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="px-1.5 py-0.5 rounded text-[9.5px] font-medium uppercase"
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
                          <div className="text-xs text-[#C4C7CE]">
                            {isSource ? '➔ Hacia ' : '⬅ Desde '}
                            <strong className="text-white">{otherNode?.label || otherId}</strong>
                          </div>
                          {book && <div className="text-[11px] text-[#A8C7FA] italic">📖 {book}</div>}
                        </div>
                        {onSelectNodeById && otherNode && (
                          <button
                            type="button"
                            onClick={() => onSelectNodeById(otherId)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#DFBE82]/15 hover:bg-[#DFBE82]/30 border border-[#DFBE82]/40 text-[#DFBE82] text-[11px] shrink-0 cursor-pointer transition"
                          >
                            Saltar →
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Profundizar en TGP (enlaces salientes del ecosistema) */}
        {ecosystemLinks.length > 0 && (
          <div className="pt-4 border-t border-white/8 space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#DFBE82]">
              Profundizar en TGP
            </div>
            <div className="space-y-1.5">
              {ecosystemLinks.map((lnk, idx) => (
                <a
                  key={`${lnk.url}-${idx}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.03] hover:bg-[#DFBE82]/10 border border-white/8 hover:border-[#DFBE82]/35 text-[11.5px] text-[#E6E1D6] hover:text-[#DFBE82] transition"
                >
                  <span className="truncate">{lnk.titulo}</span>
                  <span className="text-[10px] font-mono opacity-70 shrink-0">↗</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    )}
    </>
  );
};

