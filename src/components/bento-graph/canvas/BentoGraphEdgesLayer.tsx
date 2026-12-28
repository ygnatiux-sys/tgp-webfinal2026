// src/components/bento-graph/canvas/BentoGraphEdgesLayer.tsx
import React from 'react';
import type { VisualEdge } from '../layouts/mindmapLayout';
import type { CanvasViewMode } from '../BentoGraphCanvas';
import {
  EDGE_CATEGORY_META,
  normalizeConnectorAndCategory,
  getEdgeStrokeWidth,
  type EdgeCategory
} from '../../../lib/graphOntology';

interface BentoGraphEdgesLayerProps {
  clusterHulls: Array<{
    communityId: string | number;
    pathD: string;
    fill: string;
    stroke: string;
    labelX: number;
    labelY: number;
    color: string;
    name: string;
  }>;
  viewMode: CanvasViewMode;
  timelineDecades: { decade: string; x: number }[];
  visualEdges: VisualEdge[];
  categoryFilter: EdgeCategory | 'ALL';
  edgeWeightScale: (w: number) => number;
  hoveredEdge: { edge: VisualEdge } | null;
  setHoveredEdge: (item: any) => void;
  showTimeFilter: boolean;
  nodeYearMap: Map<string, boolean>;
  isLODMode: boolean;
  svgRef: React.RefObject<SVGSVGElement | null>;
  hideEdgeLabelsAtRest?: boolean;
  selectionBehavior?: 'dim' | 'hide';
  focusConnectedIds?: Set<string> | null;
  focusedEdgeId?: string | null;
  onClickEdge?: (edge: VisualEdge) => void;
}

export const BentoGraphEdgesLayer: React.FC<BentoGraphEdgesLayerProps> = ({
  clusterHulls,
  viewMode,
  timelineDecades,
  visualEdges,
  categoryFilter,
  edgeWeightScale,
  hoveredEdge,
  setHoveredEdge,
  showTimeFilter,
  nodeYearMap,
  isLODMode,
  svgRef,
  hideEdgeLabelsAtRest = false,
  selectionBehavior = 'dim',
  focusConnectedIds = null,
  focusedEdgeId = null,
  onClickEdge
}) => {
  const hasActiveFocus = Boolean(focusConnectedIds && focusConnectedIds.size > 0);
  return (
    <>
      {/* MARCADORES DE FLECHA DIRECCIONALES POR CATEGORÍA SEMÁNTICA */}
      <defs>
        {(['FILIACION', 'TENSION', 'RED_SOCIAL', 'PRODUCCION', 'CRUCE_IA', 'ESTRUCTURAL'] as EdgeCategory[]).map((cat) => (
          <marker
            key={cat}
            id={`arrow-${cat}`}
            viewBox="0 -5 10 10"
            refX={8}
            refY={0}
            markerWidth={5}
            markerHeight={5}
            orient="auto"
          >
            <path d="M0,-4L10,0L0,4" fill={EDGE_CATEGORY_META[cat].color} />
          </marker>
        ))}
      </defs>

      {/* 1. ENVOLVENTES CONVEXAS DE COMUNIDADES DE LOUVAIN (RECÁLCULO DINÁMICO EN VIVO) */}
      {clusterHulls.map((hull) => (
        <g key={`hull-${hull.communityId}`} className="pointer-events-none">
          <path
            d={hull.pathD}
            fill={hull.fill}
            stroke={hull.stroke}
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
          <text
            x={hull.labelX}
            y={hull.labelY}
            textAnchor="middle"
            fill={hull.color}
            fontSize={10}
            fontWeight={500}
            letterSpacing="0.08em"
            opacity={0.88}
          >
            {hull.name.toUpperCase()}
          </text>
        </g>
      ))}

      {/* 2. CABECERAS DE DÉCADAS EN MODO TIMELINE */}
      {viewMode === 'timeline' &&
        timelineDecades.map((d, idx) => (
          <g key={idx} transform={`translate(${d.x}, 100)`}>
            <rect width={280} height={34} rx={6} fill="#24272C" stroke="rgba(255,255,255,0.08)" />
            <text x={140} y={22} textAnchor="middle" fill="#A8C7FA" fontSize={12} fontWeight={300} letterSpacing="0.08em">
              DÉCADA DE LOS {d.decade}
            </text>
            <line x1={140} y1={34} x2={140} y2={800} stroke="rgba(255,255,255,0.04)" strokeDasharray="4 4" />
          </g>
        ))}

      {/* 3. CURVAS Y ARISTAS SVG PONDERADAS Y COLOREADAS POR CATEGORÍA */}
      {visualEdges.map((edge) => {
        const isStructural = !edge.rawEdge;
        const norm = isStructural
          ? { category: 'ESTRUCTURAL' as EdgeCategory, relationType: 'Contiene' }
          : normalizeConnectorAndCategory(
              edge.rawEdge?.relation_type,
              edge.rawEdge?.category,
              edge.label
            );

        if (
          categoryFilter !== 'ALL' &&
          !isStructural &&
          norm.category !== categoryFilter
        ) {
          return null;
        }

        const catMeta = EDGE_CATEGORY_META[norm.category] || EDGE_CATEGORY_META.ANALITICA;
        const weight = isStructural
          ? 1.0
          : Number(edge.rawEdge?.weight || 1.0);
        const computedWidth = isStructural
          ? 1.35
          : edgeWeightScale(weight) || getEdgeStrokeWidth(weight);
        const isHovered = hoveredEdge?.edge.id === edge.id;
        const isFocusedEdge =
          Boolean(focusedEdgeId) && (focusedEdgeId === edge.id || focusedEdgeId === edge.rawEdge?.id);
        const isConnectedToFocus =
          hasActiveFocus &&
          focusConnectedIds!.has(edge.sourceId) &&
          focusConnectedIds!.has(edge.targetId);
        const isFocusDimmed = hasActiveFocus && !isConnectedToFocus && !isFocusedEdge && !isHovered;
        const isEdgeDimmed = showTimeFilter && (
          Boolean(nodeYearMap.get(edge.sourceId)) ||
          Boolean(nodeYearMap.get(edge.targetId))
        );

        if (isFocusDimmed && selectionBehavior === 'hide') {
          return null;
        }

        const showBadge =
          !isStructural &&
          !isLODMode &&
          !isEdgeDimmed &&
          (!hideEdgeLabelsAtRest || isHovered || isFocusedEdge || isConnectedToFocus);

        return (
          <g key={edge.id} className="group/edge">
            <path
              d={edge.path}
              fill="none"
              stroke={isHovered || isFocusedEdge ? '#FFFFFF' : catMeta.color}
              strokeOpacity={
                isEdgeDimmed
                  ? 0.05
                  : isFocusDimmed
                    ? 0.12
                    : isStructural
                      ? 0.28
                      : isHovered || isFocusedEdge
                        ? 1
                        : 0.78
              }
              strokeWidth={isHovered || isFocusedEdge ? computedWidth + 1.5 : computedWidth}
              strokeDasharray={catMeta.dashArray}
              markerEnd={isStructural || isEdgeDimmed || isFocusDimmed ? undefined : `url(#arrow-${norm.category})`}
              onClick={(e) => {
                if (!isStructural && onClickEdge) {
                  e.stopPropagation();
                  onClickEdge(edge);
                }
              }}
              onMouseEnter={(e) => {
                if (isStructural) return;
                const rect = svgRef.current?.getBoundingClientRect();
                setHoveredEdge({
                  edge,
                  category: norm.category,
                  relationType: norm.relationType,
                  weight,
                  x: e.clientX - (rect?.left || 0),
                  y: e.clientY - (rect?.top || 0)
                });
              }}
              onMouseLeave={() => {
                if (!isStructural) setHoveredEdge(null);
              }}
              className={`transition-all duration-200 ${!isStructural ? 'cursor-pointer' : ''}`}
            />

            {/* Badge central interactivo en aristas historiográficas */}
            {showBadge && (
              <g
                transform={`translate(${edge.midX}, ${edge.midY})`}
                opacity={isFocusDimmed ? 0.16 : 1}
                onClick={(e) => {
                  if (onClickEdge) {
                    e.stopPropagation();
                    onClickEdge(edge);
                  }
                }}
                onMouseEnter={(e) => {
                  const rect = svgRef.current?.getBoundingClientRect();
                  setHoveredEdge({
                    edge,
                    category: norm.category,
                    relationType: norm.relationType,
                    weight,
                    x: e.clientX - (rect?.left || 0),
                    y: e.clientY - (rect?.top || 0)
                  });
                }}
                onMouseLeave={() => setHoveredEdge(null)}
                className="cursor-pointer"
              >
                <rect
                  x={-68}
                  y={-13}
                  width={136}
                  height={26}
                  rx={7}
                  fill="#181A1E"
                  stroke={catMeta.color}
                  strokeWidth={1.3}
                />
                <text
                  x={0}
                  y={4}
                  textAnchor="middle"
                  fill="#F3F4F6"
                  fontSize={9.5}
                  fontWeight={400}
                  letterSpacing="0.02em"
                >
                  {edge.bookTitle ? '📖 ' : ''}
                  {norm.relationType.slice(0, 17)} · {weight.toFixed(1)}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </>
  );
};

