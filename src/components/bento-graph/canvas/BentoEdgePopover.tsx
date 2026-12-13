// src/components/bento-graph/canvas/BentoEdgePopover.tsx
import React from 'react';
import type { VisualEdge } from '../layouts/mindmapLayout';
import {
  EDGE_CATEGORY_META,
  extractLegacyRelationType,
  extractEvidenceRefs,
  type EdgeCategory
} from '../../../lib/graphOntology';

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

export const BentoEdgePopover: React.FC<BentoEdgePopoverProps> = ({ hoveredEdge }) => {
  if (!hoveredEdge) return null;

  const catMeta = EDGE_CATEGORY_META[hoveredEdge.category] || EDGE_CATEGORY_META.ANALITICA;
  const rawEdge = hoveredEdge.edge.rawEdge;
  const legacyType = extractLegacyRelationType(rawEdge);
  const evidenceRefs = extractEvidenceRefs(rawEdge);
  const evidenceCount = Math.max(1, Number(rawEdge?.evidence_count || evidenceRefs.length || 1));
  const layerLabel =
    rawEdge?.layer === 'analogica' || catMeta.layer === 'analogica'
      ? '╌╌ Capa Analógica'
      : '━━ Capa Analítica';
  const screenW = typeof window !== 'undefined' ? window.innerWidth : 1200;

  return (
    <div
      style={{
        position: 'absolute',
        left: Math.min(hoveredEdge.x + 15, screenW - 360),
        top: Math.max(hoveredEdge.y - 155, 20),
        pointerEvents: 'none'
      }}
      className="z-50 w-88 rounded-[10px] bg-[#1E2024]/96 border border-white/20 p-3.5 shadow-2xl backdrop-blur-md flex gap-3"
    >
      {hoveredEdge.edge.bookImageUrl && (
        <div className="w-16 h-22 rounded-md overflow-hidden bg-black shrink-0 border border-white/10">
          <img src={hoveredEdge.edge.bookImageUrl} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
        </div>
      )}
      <div className="flex-1 flex flex-col justify-between text-left space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span
            className="px-2 py-0.5 rounded text-[9px] font-medium uppercase tracking-wider"
            style={{
              backgroundColor: catMeta.badgeBg,
              color: catMeta.color,
              border: `1px solid ${catMeta.badgeBorder}`
            }}
          >
            {layerLabel} · {hoveredEdge.relationType}
          </span>
          <span className="text-[10px] font-semibold text-[#E5C158]">
            Peso {Number(rawEdge?.weight || hoveredEdge.weight).toFixed(1)} · ×{evidenceCount}
          </span>
        </div>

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
      </div>
    </div>
  );
};
