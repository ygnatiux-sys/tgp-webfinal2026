// src/components/bento-graph/canvas/BentoGraphNodesLayer.tsx
import React from 'react';
import type { VisualNode } from '../layouts/mindmapLayout';
import type { CanvasViewMode } from '../BentoGraphCanvas';
import { resolveCityAnchor } from '../../../lib/geoCoordinates';

interface BentoGraphNodesLayerProps {
  visualNodes: VisualNode[];
  viewMode: CanvasViewMode;
  selectedEntity: VisualNode | null;
  networkAnalysis: {
    nodeMetrics: Record<string, any>;
  };
  nodeYearMap: Map<string, boolean>;
  isLODMode: boolean;
  onSelectNode: (vn: VisualNode) => void;
  onToggleCollapse: (id: string, e: React.MouseEvent) => void;
}

export const BentoGraphNodesLayer: React.FC<BentoGraphNodesLayerProps> = ({
  visualNodes,
  viewMode,
  selectedEntity,
  networkAnalysis,
  nodeYearMap,
  isLODMode,
  onSelectNode,
  onToggleCollapse
}) => {
  return (
    <>
      {visualNodes.map((vn, idx) => {
        const isSelected = selectedEntity?.id === vn.id;
        const metrics = networkAnalysis.nodeMetrics[vn.id];
        const isBridge = metrics?.isBridgeThinker;
        const commColor = metrics?.communityColor || '#A8C7FA';
        const isDimmed = Boolean(nodeYearMap.get(vn.id));
        const cityName = vn.rawNode ? resolveCityAnchor(vn.rawNode).cityName : null;

        // RENDER VISTA B: MEDALLÓN CIRCULAR (KUMU STYLE)
        if (viewMode === 'orbital') {
          const isHub = vn.type === 'hub';
          const r = vn.width / 2;
          return (
            <g
              key={`${vn.id}-${idx}`}
              transform={`translate(${vn.x + r}, ${vn.y + r})`}
              opacity={isDimmed ? 0.12 : 1}
              pointerEvents={isDimmed ? 'none' : 'auto'}
              onClick={() => onSelectNode(vn)}
              className="cursor-pointer group"
            >
              {isBridge && !isHub && (
                <circle
                  r={r + 6}
                  fill="none"
                  stroke="#E5C158"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  opacity={0.85}
                />
              )}
              <circle
                r={r}
                fill="#24272C"
                stroke={isSelected ? '#FFFFFF' : isHub ? '#A8C7FA' : commColor}
                strokeWidth={isSelected ? 3 : isHub ? 2 : 2.2}
                className="transition-all duration-200 group-hover:stroke-white"
              />
              {vn.imageUrl && (
                <clipPath id={`clip-${vn.id}`}>
                  <circle r={r - 3} />
                </clipPath>
              )}
              {vn.imageUrl && (
                <image
                  href={vn.imageUrl}
                  x={-r}
                  y={-r}
                  width={vn.width}
                  height={vn.height}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#clip-${vn.id})`}
                />
              )}
              <text
                y={r + 16}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={11}
                fontWeight={isHub ? 500 : 400}
                letterSpacing="0.02em"
              >
                {vn.label}
              </text>
              {!isHub && !isLODMode && (
                <text
                  y={r + 29}
                  textAnchor="middle"
                  fill="#E5C158"
                  fontSize={9}
                  fontWeight={500}
                >
                  {cityName ? `📍 ${cityName}` : ''}
                  {isBridge ? ' · 🌉 PUENTE' : ''}
                </text>
              )}
            </g>
          );
        }

        // RENDER VISTA A / C / D: TARJETAS COMPACTAS (MINDMAP, MYHERITAGE, TIMELINE)
        return (
          <g
            key={`${vn.id}-${idx}`}
            transform={`translate(${vn.x}, ${vn.y})`}
            opacity={isDimmed ? 0.12 : 1}
            pointerEvents={isDimmed ? 'none' : 'auto'}
            onClick={() => onSelectNode(vn)}
            className="cursor-pointer group"
          >
            <rect
              width={vn.width}
              height={vn.height}
              rx={8}
              fill={isSelected ? '#2A2E35' : '#22252A'}
              stroke={
                isSelected
                  ? '#A8C7FA'
                  : isBridge
                    ? 'rgba(229, 193, 88, 0.55)'
                    : 'rgba(255, 255, 255, 0.1)'
              }
              strokeWidth={isSelected ? 2 : isBridge ? 1.5 : 1}
              className="transition-all duration-200 group-hover:stroke-white/40"
            />

            {/* Barra lateral cromática de Comunidad de Louvain */}
            {metrics && (
              <rect
                x={0}
                y={8}
                width={3.5}
                height={vn.height - 16}
                rx={2}
                fill={commColor}
              />
            )}

            {/* Avatar o imagen a la izquierda */}
            {vn.imageUrl ? (
              <g transform="translate(10, 10)">
                <clipPath id={`avatar-clip-${vn.id}-${idx}`}>
                  <rect width={vn.height - 20} height={vn.height - 20} rx={6} />
                </clipPath>
                <image
                  href={vn.imageUrl}
                  width={vn.height - 20}
                  height={vn.height - 20}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#avatar-clip-${vn.id}-${idx})`}
                />
              </g>
            ) : (
              <rect x={10} y={10} width={vn.height - 20} height={vn.height - 20} rx={6} fill="#181A1E" />
            )}

            {/* Texto: Nombre, Ciudad 1:1, Época y Badge Puente */}
            <g transform={`translate(${vn.height + 4}, 23)`}>
              <text fill="#FFFFFF" fontSize={12} fontWeight={400} letterSpacing="0.02em">
                {vn.label.length > 21 ? `${vn.label.slice(0, 19)}…` : vn.label}
              </text>
              {!isLODMode && (
                <text y={16} fill="#9AA0A6" fontSize={9.5} fontWeight={300} letterSpacing="0.03em">
                  {cityName ? `📍 ${cityName} · ` : ''}
                  {vn.epoch ? (vn.epoch.length > 14 ? `${vn.epoch.slice(0, 12)}…` : vn.epoch) : vn.type.toUpperCase()}
                  {isBridge ? ' · 🌉' : ''}
                </text>
              )}
            </g>

            {/* Botón Plegar/Desplegar (+) o (−) en Mapa Mental */}
            {vn.hasChildren && (
              <g
                transform={`translate(${vn.width - 24}, ${vn.height / 2 - 10})`}
                onClick={(e) => onToggleCollapse(vn.id, e)}
                className="cursor-pointer"
              >
                <circle r={9} cx={9} cy={10} fill="#181A1E" stroke="rgba(255,255,255,0.2)" />
                <text x={9} y={13} textAnchor="middle" fill="#A8C7FA" fontSize={11} fontWeight={500}>
                  {vn.isCollapsed ? '+' : '−'}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </>
  );
};

