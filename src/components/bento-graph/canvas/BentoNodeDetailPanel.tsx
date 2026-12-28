// src/components/bento-graph/canvas/BentoNodeDetailPanel.tsx
import React, { useState, useEffect } from 'react';
import type { BentoNode, BentoEdge, EcosystemLink } from '../../../lib/bentoGraphDb';
import type { VisualNode } from '../layouts/mindmapLayout';
import { BentoFullBleedReader } from './BentoFullBleedReader';
import { EntityGalleryViewer } from '../../shared/EntityGalleryViewer';
import {
  EDGE_CATEGORY_META,
  normalizeConnectorAndCategory,
  extractLegacyRelationType,
  extractEvidenceRefs
} from '../../../lib/graphOntology';
import {
  ensureRelacionDossiersLoaded,
  getCachedRelacionDossier,
  subscribeRelacionDossiers
} from '../../../lib/relacionDossiersClient';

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
  initialExpanded?: boolean;
  onClose: () => void;
  onSelectNodeById?: (nodeId: string) => void;
  onRunSomaPrompt?: (prompt: string, hubId?: string) => void;
  onOpenScene?: () => void;
  onPromoteNode?: (nodeId: string) => Promise<{ ok: boolean; error?: string }>;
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
  initialExpanded = false,
  onClose,
  onSelectNodeById,
  onRunSomaPrompt,
  onOpenScene,
  onPromoteNode
}) => {
  const [isExpandedModalOpen, setIsExpandedModalOpen] = useState(initialExpanded);
  const [expandedDossierEdgeId, setExpandedDossierEdgeId] = useState<string | null>(null);
  const [, setDossierTick] = useState(0);
  const [promotingNode, setPromotingNode] = useState(false);
  const [promoteMsg, setPromoteMsg] = useState<string | null>(null);

  const isSemillaNode = selectedEntity.rawNode?.estatuto_grafo === 'semilla_chat';

  useEffect(() => {
    if (initialExpanded) setIsExpandedModalOpen(true);
  }, [initialExpanded, selectedEntity.id]);

  useEffect(() => {
    ensureRelacionDossiersLoaded();
    return subscribeRelacionDossiers(() => setDossierTick((t) => t + 1));
  }, []);

      useEffect(() => {
        setPromoteMsg(null);
      }, [selectedEntity.id]);

      const entityEdges = edges.filter(
    (e) => e.source_id === selectedEntity.id || e.target_id === selectedEntity.id
  );

  return (
    <>
    <aside
      className="relative w-full h-full rounded-[22px] bg-[#1b1c20]/88 backdrop-blur-2xl border border-white/12 flex flex-col justify-between overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.68)] animate-[tgpPeekIn_320ms_cubic-bezier(0.22,1,0.36,1)]"
      aria-label={`Expediente: ${selectedEntity.label}`}
    >
      <style>{`
        @keyframes tgpPeekIn {
          from { opacity: 0; transform: translateX(22px) scale(0.98); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }
      `}</style>
      {/* Cabecera limpia estilo Atlas EXPEDIENTE */}
      <div className="px-5 py-3.5 border-b border-white/10 bg-[#202227]/90 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 font-inter text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8bb4e0]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#8bb4e0]" />
          <span>Expediente</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isSemillaNode && onPromoteNode && (
            <button
              type="button"
              disabled={promotingNode}
              onClick={async () => {
                setPromotingNode(true);
                setPromoteMsg(null);
                const res = await onPromoteNode(selectedEntity.id);
                setPromotingNode(false);
                setPromoteMsg(res.ok ? '✅ Ascendido a Oficial' : `❌ ${res.error || 'Error'}`);
              }}
              className="px-2.5 py-1 rounded-full bg-[#38BDF8]/20 hover:bg-[#38BDF8]/30 border border-[#38BDF8]/50 text-[10.5px] font-semibold text-[#7DD3FC] cursor-pointer transition disabled:opacity-50"
              title="Ascender esta semilla de chat al grafo canónico oficial"
            >
              {promotingNode ? 'Ascendiendo...' : '⬆ Ascender a Oficial'}
            </button>
          )}
          {promoteMsg && (
            <span className="text-[10.5px] text-emerald-300 font-medium">{promoteMsg}</span>
          )}
          {onOpenScene && (
            <button
              type="button"
              onClick={onOpenScene}
              className="px-2.5 py-1 rounded-full bg-[#24262c] hover:bg-[#B3D9FF] border border-[#8bb4e0]/35 text-[10.5px] font-medium text-[#8bb4e0] hover:text-[#0C2340] cursor-pointer transition"
              title="Abrir vista cinemática de escena (hasta 5 cartas cronológicas)"
            >
              Ver escena
            </button>
          )}
          <span className="hidden sm:inline font-inter text-[10.5px] text-[#9fa4ae]">
            Esc para cerrar
          </span>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-[#24262c] hover:bg-[#2a2d35] border border-white/12 text-[#e6e4de]/80 hover:text-white flex items-center justify-center text-xs cursor-pointer transition"
            title="Cerrar expediente"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Cuerpo desplazable estilo Atlas + módulos propios de Grafo */}
      <div className="p-5 flex-1 space-y-5 overflow-y-auto">
        {/* Foto Principal 16:10 limpia (sin recargar) */}
        {selectedPhotos.length > 0 && (
          <div className="space-y-2">
            <div className="aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#202227] border border-white/10 relative">
              <img
                src={selectedPhotos[activeCarouselIdx] || selectedPhotos[0]}
                alt={selectedEntity.label}
                className="w-full h-full object-cover object-[50%_22%] transition-opacity duration-300"
                loading="lazy"
                decoding="async"
              />
              <span className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#1b1c20]/82 border border-white/14 font-inter text-[10px] text-[#e6e4de] backdrop-blur-sm">
                {selectedCityInfo ? selectedCityInfo.cityName : 'Archivo visual · TGP'}
              </span>
              {selectedPhotos.length > 1 && (
                <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-[#1b1c20]/82 border border-white/14 font-inter text-[10px] text-[#e6e4de]">
                  {activeCarouselIdx + 1} / {selectedPhotos.length}
                </span>
              )}
            </div>

            {selectedPhotos.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {selectedPhotos.map((pUrl: string, idx: number) => (
                  <button
                    key={idx}
                    onClick={() => setActiveCarouselIdx(idx)}
                    className={`w-12 h-9 rounded-lg overflow-hidden border shrink-0 cursor-pointer transition ${
                      activeCarouselIdx === idx ? 'border-[#8bb4e0]' : 'border-white/12 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={pUrl} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pills discretas + Título Gloock + Subtítulo */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5 font-inter text-[10.5px]">
            <span className="px-2.5 py-0.5 rounded-full bg-[#8bb4e0]/14 border border-[#8bb4e0]/35 text-[#8bb4e0] font-medium uppercase tracking-wider">
              {selectedEntity.type}
            </span>
            {selectedEntity.epoch && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#24262c] border border-white/12 text-[#e6e4de]/85">
                {selectedEntity.epoch}
              </span>
            )}
            {selectedCityInfo && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#24262c] border border-white/12 text-[#e6e4de]/85">
                {selectedCityInfo.cityName}
              </span>
            )}
            {selectedMetrics?.isBridgeThinker && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#24262c] border border-[#8bb4e0]/30 text-[#a8c7fa]">
                Nodo puente
              </span>
            )}
          </div>

          <h3 className="font-gloock text-[26px] leading-[1.12] font-normal text-[#f5f3ee]">
            {selectedEntity.label}
          </h3>

          <div className="font-inter text-[11px] text-[#9fa4ae] flex flex-wrap items-center gap-2">
            {selectedEntity.rawNode?.wikidata_qid && <span>Wikidata {selectedEntity.rawNode.wikidata_qid}</span>}
            {selectedMetrics && (
              <>
                {selectedEntity.rawNode?.wikidata_qid && <span>·</span>}
                <span>{selectedMetrics.degree} vínculos</span>
              </>
            )}
          </div>

          {/* Píldoras de Saberes / Temas del Pensador */}
          {selectedNodeTopics.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {selectedNodeTopics.map((topic) => {
                const isAct = selectedTopics.includes(topic);
                return (
                  <button
                    key={topic}
                    onClick={() => toggleTopicPill(topic)}
                    className={`px-2.5 py-0.5 rounded-full font-inter text-[10px] border cursor-pointer transition ${
                      isAct
                        ? 'bg-[#8bb4e0] text-[#11161f] border-[#8bb4e0] font-semibold'
                        : 'bg-[#24262c] text-[#9fa4ae] border-white/12 hover:border-[#8bb4e0]/45 hover:text-[#e6e4de]'
                    }`}
                    title="Filtrar grafo y recalcular Louvain por este tema"
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Síntesis / Abstract limpio */}
        <p className="font-google-sans text-[13.5px] text-[#e6e4de]/85 leading-relaxed">
          {selectedEntity.summary || 'Sin síntesis disponible para esta entidad.'}
        </p>

        {/* Botón principal estilo Atlas */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => setIsExpandedModalOpen(true)}
            className="w-full py-2.5 px-4 rounded-full bg-[#8bb4e0] hover:bg-[#a8c7fa] text-[#11161f] font-inter font-semibold text-xs tracking-wide cursor-pointer transition flex items-center justify-center gap-1.5"
            title="Abrir ficha biográfica y conexiones en pantalla ampliada sin salir del grafo"
          >
            <span>Abrir ficha completa</span>
            <span aria-hidden="true">→</span>
          </button>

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
            className="group relative w-full py-2 px-4 rounded-full bg-[#24262c] hover:bg-[#2a2d35] border border-white/14 hover:border-[#8bb4e0]/45 text-[#e6e4de] font-inter font-medium text-[11.5px] cursor-pointer transition"
          >
            ⚡ Run Soma sobre {selectedEntity.label.split(' ')[0]}
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 p-2 rounded-lg bg-[#202227] border border-[#8bb4e0]/40 text-[#e6e4de] text-[10.5px] font-normal tracking-normal text-left leading-snug shadow-xl z-50">
              ⚡ Consume tokens de Gemini API y guarda dossier en D1. Pide confirmación antes de correr.
            </span>
          </button>
        </div>

        {/* Galería curada R2 (hasta 10 imágenes WebP) + Fuentes primarias */}
        <EntityGalleryViewer
          galeria={(selectedEntity.rawNode as any)?.galeria || (selectedEntity.rawNode as any)?.galeria_json}
          textos={(selectedEntity.rawNode as any)?.textos_primarios || (selectedEntity.rawNode as any)?.textos_primarios_json}
          entityLabel={selectedEntity.label}
        />

        {/* Métricas de Red (Graphology: Comunidad Louvain + Peso + Centralidad) */}
        {selectedMetrics && (
          <div className="p-3.5 rounded-2xl bg-[#24262c] border border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-inter text-[10px] uppercase tracking-wider text-[#9fa4ae]">
                Clúster Louvain
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#1b1c20] border border-white/12 font-inter text-[10px] text-[#e6e4de] truncate">
                {selectedMetrics.communityName}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2 rounded-xl bg-[#202227]">
                <div className="font-inter text-[9.5px] text-[#9fa4ae]">Vínculos</div>
                <div className="font-inter text-xs font-semibold text-[#f5f3ee]">{selectedMetrics.degree}</div>
              </div>
              <div className="p-2 rounded-xl bg-[#202227]">
                <div className="font-inter text-[9.5px] text-[#9fa4ae]">Peso Acum.</div>
                <div className="font-inter text-xs font-semibold text-[#e6e4de]">{selectedMetrics.weightedDegree}</div>
              </div>
              <div className="p-2 rounded-xl bg-[#202227]">
                <div className="font-inter text-[9.5px] text-[#9fa4ae]">Centralidad</div>
                <div className="font-inter text-xs font-semibold text-[#8bb4e0]">{selectedMetrics.betweenness}</div>
              </div>
            </div>
          </div>
        )}

        {/* Conexiones Historiográficas Tipadas y Ponderadas */}
        <div className="space-y-2">
          <div className="font-inter text-[10.5px] font-semibold tracking-[0.14em] uppercase text-[#9fa4ae]">
            Conexiones ({entityEdges.length})
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {entityEdges.map((e) => {
              const isSource = e.source_id === selectedEntity.id;
              const otherId = isSource ? e.target_id : e.source_id;
              const otherNode = nodes.find((n) => n.id === otherId);
              const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
              const weight = Number(e.weight || 1.0);
              const legacyType = extractLegacyRelationType(e);
              const refs = extractEvidenceRefs(e);
              const evCount = Math.max(1, Number(e.evidence_count || refs.length || 1));
              const book = e.book_or_source_title || e.evidence_book;
              const layerBadge = e.layer === 'analogica' || norm.layer === 'analogica' ? '╌ Analógica' : '━ Analítica';
              const dossier = getCachedRelacionDossier(e.id);
              const isDossierOpen = expandedDossierEdgeId === e.id;
              const rawSubArista = String((e as any).sub_arista || '');
              const directionalTypeLabel =
                norm.relationType === 'DERIVA_DE'
                  ? rawSubArista === 'autoria_o_fuente'
                    ? isSource
                      ? 'FUENTE / AUTORÍA'
                      : 'FUENTE MATERIAL'
                    : isSource
                      ? 'INFLUYE / ORIGINA'
                      : norm.relationType
                  : norm.relationType;

              return (
                <div
                  key={e.id}
                  className="p-3 rounded-xl bg-[#24262c] border border-white/10 text-xs flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-[#1b1c20] border border-white/14 font-inter text-[9.5px] font-medium uppercase tracking-wider text-[#e6e4de] truncate">
                      {dossier ? `${dossier.etiqueta_codigo}` : `${layerBadge} · ${directionalTypeLabel}`}
                    </span>
                    <span className="font-inter text-[10px] text-[#9fa4ae] shrink-0">
                      {weight.toFixed(1)} · ×{evCount}
                    </span>
                  </div>
                  {dossier?.etiqueta_temporal && (
                    <div className="text-[10px] text-[#9fa4ae] font-mono">
                      {dossier.etiqueta_humana} · {dossier.etiqueta_temporal}
                    </div>
                  )}
                  {dossier?.matiz_editorial ? (
                    <div className="text-[10px] text-[#8bb4e0] font-mono">
                      Matiz: {dossier.matiz_editorial}
                    </div>
                  ) : (
                    legacyType && legacyType !== norm.relationType && (
                      <div className="text-[10px] text-[#8bb4e0] font-mono">
                        Matiz: «{legacyType}»
                      </div>
                    )
                  )}
                  <div className="text-[11.5px] text-[#e6e4de]/80 font-light">
                    {isSource ? '→ Hacia:' : '← Desde:'}{' '}
                    {onSelectNodeById && otherNode ? (
                      <button
                        type="button"
                        onClick={() => onSelectNodeById(otherId)}
                        className="text-[#f5f3ee] hover:text-[#a8c7fa] underline decoration-white/25 hover:decoration-[#8bb4e0] font-medium cursor-pointer transition text-left"
                        title={`Saltar a la ficha de ${otherNode.label}`}
                      >
                        {otherNode.label}
                      </button>
                    ) : (
                      <strong className="text-[#f5f3ee] font-medium">{otherNode?.label || otherId}</strong>
                    )}
                  </div>
                  {book && (
                    <div className="font-inter text-[10px] text-[#9fa4ae] italic">
                      {dossier?.titulo_cruce || book}
                    </div>
                  )}
                  {dossier && (
                    <div className="pt-1 space-y-1.5">
                      <p className="text-[11px] leading-relaxed text-[#e6e4de]/88">
                        {dossier.resumen_nivel1}
                      </p>
                      <button
                        type="button"
                        onClick={() => setExpandedDossierEdgeId(isDossierOpen ? null : e.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1b1c20] hover:bg-[#2a2d35] border border-[#8bb4e0]/35 text-[10.5px] font-medium text-[#8bb4e0] cursor-pointer transition"
                      >
                        <span>
                          {dossier.tiene_nota_critica ? '⚠ ' : ''}
                          {isDossierOpen ? 'Ocultar nota crítica y fuentes' : 'Ver nota crítica y fuentes'}
                        </span>
                      </button>
                      {isDossierOpen && (
                        <div className="mt-1.5 p-3 rounded-xl bg-[#1b1c20] border border-white/12 space-y-2.5 text-[11px] leading-relaxed">
                          {dossier.tiene_nota_critica && dossier.nota_critica && (
                            <div className="p-2.5 rounded-lg bg-[#2a241b]/80 border border-amber-400/25 space-y-1">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                                {dossier.titulo_nota_critica || 'Nota crítica erudita'}
                              </div>
                              <p className="text-[#e6e4de]/90">{dossier.nota_critica}</p>
                            </div>
                          )}
                          {dossier.brief_nivel2 && (
                            <div className="space-y-1">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9fa4ae]">
                                Contexto historiográfico
                              </div>
                              <p className="text-[#e6e4de]/85">{dossier.brief_nivel2}</p>
                            </div>
                          )}
                          {dossier.fuentes_verificadas?.length > 0 && (
                            <div className="space-y-1 pt-1 border-t border-white/10">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9fa4ae]">
                                Fuentes verificadas ({dossier.fuentes_verificadas.length})
                              </div>
                              <ul className="space-y-1 list-disc pl-4 text-[10.5px] text-[#c9ced8]">
                                {dossier.fuentes_verificadas.map((f, fIdx) => (
                                  <li key={fIdx}>
                                    <strong className="font-medium text-[#f5f3ee]">{f.autor}</strong>,{' '}
                                    <em>{f.titulo}</em>
                                    {f.publicacion ? ` (${f.publicacion}` : ''}
                                    {f.anio ? `${f.publicacion ? ', ' : ' ('}${f.anio})` : f.publicacion ? ')' : ''}
                                    {f.detalle ? ` — ${f.detalle}` : ''}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  {refs.length > 1 && (
                    <div className="font-inter text-[10px] text-[#8bb4e0]/90">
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
          <div className="pt-4 border-t border-white/10 space-y-2">
            <div className="font-inter text-[10px] uppercase tracking-[0.16em] text-[#8bb4e0]">
              Profundizar en TGP
            </div>
            <div className="space-y-1.5">
              {ecosystemLinks.map((lnk, idx) => (
                <a
                  key={`${lnk.url}-${idx}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#24262c] hover:bg-[#2a2d35] border border-white/10 hover:border-[#8bb4e0]/45 text-[11.5px] text-[#e6e4de] hover:text-[#a8c7fa] transition"
                >
                  <span className="truncate">{lnk.titulo}</span>
                  <span className="text-[10px] font-mono opacity-70 shrink-0">↗</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>

    {/* LECTOR EDITORIAL FULL-BLEED + MINIMAPA GPS SINCRONIZADO */}
    {isExpandedModalOpen && (
      <BentoFullBleedReader
        selectedEntity={selectedEntity}
        nodes={nodes}
        edges={edges}
        selectedPhotos={selectedPhotos}
        activeCarouselIdx={activeCarouselIdx}
        selectedCityInfo={selectedCityInfo}
        selectedNodeTopics={selectedNodeTopics}
        selectedMetrics={selectedMetrics}
        ecosystemLinks={ecosystemLinks}
        onClose={() => setIsExpandedModalOpen(false)}
        onSelectNodeById={onSelectNodeById}
      />
    )}
    </>
  );
};

