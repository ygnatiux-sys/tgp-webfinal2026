// src/components/bento-graph/canvas/BentoEdgePopover.tsx
import React, { useEffect, useState } from 'react';
import type { VisualEdge } from '../layouts/mindmapLayout';
import {
  EDGE_CATEGORY_META,
  extractLegacyRelationType,
  extractEvidenceRefs,
  type EdgeCategory
} from '../../../lib/graphOntology';
import {
  ensureRelacionDossiersLoaded,
  getCachedRelacionDossier,
  subscribeRelacionDossiers
} from '../../../lib/relacionDossiersClient';

interface BentoEdgePopoverProps {
  hoveredEdge: {
    edge: VisualEdge;
    category: EdgeCategory;
    relationType: string;
    weight: number;
    x: number;
    y: number;
  } | null;
}

const SUB_ARISTA_LABELS: Record<string, string> = {
  autoria_o_fuente: 'Fuente material / Autoría',
  genealogia_o_influencia: 'Genealogía / Influencia',
  refuta_o_corrige: 'Refuta o corrige',
  rompe_o_polemiza: 'Rompe o polemiza',
  metamorfosis_soporte: 'Metamorfosis de soporte',
  reemplaza_o_retoma: 'Reemplaza o retoma',
  paralelo_mitico_simbolico: 'Paralelo mítico-simbólico',
  tecnica_convergente: 'Técnica convergente',
  marco_espacio_tiempo: 'Marco espacio-tiempo',
  pertenece_a: 'Pertenece a',
  simboliza: 'Simboliza',
  sintoma_de: 'Síntoma de'
};

export const BentoEdgePopover: React.FC<BentoEdgePopoverProps> = ({ hoveredEdge }) => {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!hoveredEdge) return;
    ensureRelacionDossiersLoaded();
    return subscribeRelacionDossiers(() => setTick((t) => t + 1));
  }, [hoveredEdge?.edge?.id]);

  if (!hoveredEdge) return null;

  const catMeta = EDGE_CATEGORY_META[hoveredEdge.category] || EDGE_CATEGORY_META.ANALITICA;
  const rawEdge = hoveredEdge.edge.rawEdge;
  const edgeId = rawEdge?.id || hoveredEdge.edge.id;
  const dossier = getCachedRelacionDossier(edgeId);
  const legacyType = extractLegacyRelationType(rawEdge);
  const rawSubArista = String((rawEdge as any)?.sub_arista || '');
  const subAristaHuman = rawSubArista ? SUB_ARISTA_LABELS[rawSubArista] || rawSubArista : '';
  const evidenceRefs = extractEvidenceRefs(rawEdge);
  const evidenceCount = Math.max(1, Number(rawEdge?.evidence_count || evidenceRefs.length || 1));
  const layerLabel =
    rawEdge?.layer === 'analogica' || catMeta.layer === 'analogica'
      ? '╌╌ Capa Analógica'
      : '━━ Capa Analítica';
  const screenW = typeof window !== 'undefined' ? window.innerWidth : 1200;

  return (
    <div
      data-grafo-surface="popover"
      style={{
        position: 'absolute',
        left: Math.min(hoveredEdge.x + 15, screenW - 380),
        top: Math.max(hoveredEdge.y - 165, 20),
        pointerEvents: 'none'
      }}
      className="z-50 w-96 rounded-[12px] bg-[#1E2024]/96 border border-white/20 p-3.5 shadow-2xl backdrop-blur-md flex gap-3"
    >
      {hoveredEdge.edge.bookImageUrl && (
        <div className="w-16 h-22 rounded-md overflow-hidden bg-black shrink-0 border border-white/10">
          <img src={hoveredEdge.edge.bookImageUrl} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
        </div>
      )}
      <div className="flex-1 flex flex-col justify-between text-left space-y-1.5 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span
            className="px-2 py-0.5 rounded text-[9px] font-medium uppercase tracking-wider truncate"
            style={{
              backgroundColor: catMeta.badgeBg,
              color: catMeta.color,
              border: `1px solid ${catMeta.badgeBorder}`
            }}
          >
            {dossier ? dossier.etiqueta_codigo : `${layerLabel} · ${hoveredEdge.relationType}`}
          </span>
          <span className="text-[10px] font-semibold text-[#E5C158] shrink-0">
            Peso {Number(rawEdge?.weight || hoveredEdge.weight).toFixed(1)} · ×{evidenceCount}
          </span>
        </div>

        {dossier ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
              <span className="text-[#A8C7FA]">{dossier.etiqueta_humana}</span>
              {dossier.etiqueta_temporal && (
                <span className="text-[#9AA0A6]">· {dossier.etiqueta_temporal}</span>
              )}
            </div>

            {dossier.matiz_editorial && (
              <div className="text-[10px] text-[#DFBE82] font-medium">
                {dossier.matiz_editorial}
              </div>
            )}

            <div className="text-xs font-medium text-white leading-snug">
              📖 {dossier.titulo_cruce || hoveredEdge.edge.bookTitle || hoveredEdge.edge.label}
            </div>

            <div className="text-[10.5px] text-[#C4C7CE] line-clamp-4 leading-relaxed">
              {dossier.resumen_nivel1}
            </div>

            {dossier.tiene_nota_critica && (
              <div className="pt-0.5 text-[9.5px] font-medium text-amber-300/95">
                ⚠ Nota crítica erudita · Abrí Expediente para leer fuentes
              </div>
            )}
          </>
        ) : (
          <>
            {subAristaHuman && (
              <div className="text-[10px] text-[#DFBE82] font-medium">
                Faceta: {subAristaHuman}
              </div>
            )}
            {legacyType && legacyType !== hoveredEdge.relationType && (
              <div className="text-[10px] text-[#A8C7FA] font-mono">
                Matiz original: «{legacyType}»
              </div>
            )}

            <div className="text-xs font-medium text-white leading-snug">
              📖 {hoveredEdge.edge.bookTitle || rawEdge?.evidence_book || hoveredEdge.edge.label}
            </div>

            {evidenceRefs.length > 1 && (
              <div className="text-[10px] text-emerald-300/90">
                Refuerzos ({evidenceRefs.length}): {evidenceRefs.slice(0, 3).join(' · ')}
              </div>
            )}

            <div className="text-[10px] text-[#C4C7CE] line-clamp-3 leading-relaxed">
              {hoveredEdge.edge.evidenceNote || hoveredEdge.edge.label}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
