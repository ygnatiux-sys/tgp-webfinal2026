// src/components/bento-graph/canvas/BentoGraphNodesLayer.tsx
// Capa de nodos SVG con:
// - Contenedores sutiles por clúster (bounding boxes con etiqueta de época)
// - Focus + Context (al pasar hover o seleccionar, resalta vecinos y atenúa resto a opacity: 0.25)
// - Zoom Semántico en 3 niveles:
//   * < 0.5: píldoras de color + etiquetas grandes de ejes principales (oculta miniaturas y subtítulos)
//   * 0.5–1.0: tarjetas compactas con retrato y nombre
//   * > 1.0: ficha ampliada con fechas, rol y descripción breve

import React from 'react';
import type { ClusterContainer, VisualNode } from '../layouts/mindmapLayout';
import type { CanvasViewMode } from '../BentoGraphCanvas';
import { resolveCityAnchor } from '../../../lib/geoCoordinates';

interface BentoGraphNodesLayerProps {
  visualNodes: VisualNode[];
  clusterContainers?: ClusterContainer[];
  viewMode: CanvasViewMode;
  zoomScale?: number;
  selectedEntity: VisualNode | null;
  hoveredNodeId?: string | null;
  focusConnectedIds?: Set<string> | null;
  selectionBehavior?: 'dim' | 'hide';
  networkAnalysis: {
    nodeMetrics: Record<string, any>;
  };
  nodeYearMap: Map<string, boolean>;
  isLODMode: boolean;
  onSelectNode: (vn: VisualNode) => void;
  onHoverNode?: (id: string | null) => void;
  onToggleCollapse: (id: string, e: React.MouseEvent) => void;
}

export const BentoGraphNodesLayer: React.FC<BentoGraphNodesLayerProps> = ({
  visualNodes,
  clusterContainers = [],
  viewMode,
  zoomScale = 0.85,
  selectedEntity,
  hoveredNodeId = null,
  focusConnectedIds = null,
  selectionBehavior = 'dim',
  networkAnalysis,
  nodeYearMap,
  isLODMode,
  onSelectNode,
  onHoverNode,
  onToggleCollapse
}) => {
  const semanticLevel: 'far' | 'mid' | 'near' =
    zoomScale < 0.5 ? 'far' : zoomScale <= 1.0 ? 'mid' : 'near';

  const hasActiveFocus = Boolean(focusConnectedIds && focusConnectedIds.size > 0);

  return (
    <>
      {/* CONTENEDORES SUTILES POR CLÚSTER / EJE TEMÁTICO */}
      {viewMode === 'mindmap' &&
        clusterContainers.map((box) => (
          <g key={box.id} pointerEvents="none">
            <rect
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
              rx={16}
              fill={box.color}
              fillOpacity={semanticLevel === 'far' ? 0.08 : 0.035}
              stroke={box.color}
              strokeOpacity={semanticLevel === 'far' ? 0.35 : 0.16}
              strokeWidth={1}
              strokeDasharray={semanticLevel === 'far' ? 'none' : '4 4'}
            />
            <text
              x={box.x + 14}
              y={box.y + 18}
              fill={box.color}
              fillOpacity={semanticLevel === 'far' ? 0.95 : 0.72}
              fontSize={semanticLevel === 'far' ? 18 : 10.5}
              fontWeight={semanticLevel === 'far' ? 600 : 500}
              letterSpacing="0.06em"
            >
              {box.title.toUpperCase()} {box.era ? `· ${box.era}` : ''} ({box.count})
            </text>
          </g>
        ))}

      {visualNodes.map((vn, idx) => {
        const isSelected = selectedEntity?.id === vn.id;
        const isHovered = hoveredNodeId === vn.id;
        const metrics = networkAnalysis.nodeMetrics[vn.id];
        const isBridge = metrics?.isBridgeThinker;
        const commColor = metrics?.communityColor || '#A8C7FA';
        const isTimeDimmed = Boolean(nodeYearMap.get(vn.id));
        const isFocusDimmed =
          hasActiveFocus && !isSelected && !isHovered && !focusConnectedIds!.has(vn.id);
        if (isFocusDimmed && selectionBehavior === 'hide' && vn.type !== 'root' && vn.type !== 'hub') {
          return null;
        }
        const opacity = isTimeDimmed ? 0.12 : isFocusDimmed ? 0.22 : 1;
        const cityName = vn.rawNode ? resolveCityAnchor(vn.rawNode).cityName : null;

        // ZOOM LEJANO (< 0.5): Píldoras limpias de color + etiquetas grandes de ejes principales
        if (semanticLevel === 'far' && viewMode === 'mindmap') {
          const isAxis = vn.type === 'root' || vn.type === 'hub';
          return (
            <g
              key={`${vn.id}-${idx}`}
              transform={`translate(${vn.x}, ${vn.y})`}
              opacity={opacity}
              pointerEvents={isTimeDimmed ? 'none' : 'auto'}
              onClick={() => onSelectNode(vn)}
              onMouseEnter={() => onHoverNode?.(vn.id)}
              onMouseLeave={() => onHoverNode?.(null)}
              className="cursor-pointer transition-opacity duration-200"
            >
              <rect
                width={vn.width}
                height={vn.height}
                rx={vn.height / 2}
                fill={isAxis ? '#1E222A' : '#181A1F'}
                stroke={isSelected || isHovered ? '#FFFFFF' : isAxis ? '#A8C7FA' : commColor}
                strokeWidth={isAxis ? 2.5 : 1.8}
              />
              <circle cx={24} cy={vn.height / 2} r={isAxis ? 9 : 7} fill={isAxis ? '#A8C7FA' : commColor} />
              <text
                x={44}
                y={vn.height / 2 + (isAxis ? 6 : 5)}
                fill="#FFFFFF"
                fontSize={isAxis ? 17 : 13.5}
                fontWeight={isAxis ? 600 : 400}
              >
                {vn.label.length > 22 ? `${vn.label.slice(0, 20)}…` : vn.label}
              </text>
            </g>
          );
        }

        // TARJETA COMPACTA (0.5–1.0) O AMPLIADA (> 1.0)
        const cardH = semanticLevel === 'near' && vn.summary && vn.type !== 'root' ? vn.height + 24 : vn.height;

        return (
          <g
            key={`${vn.id}-${idx}`}
            transform={`translate(${vn.x}, ${vn.y})`}
            opacity={opacity}
            pointerEvents={isTimeDimmed ? 'none' : 'auto'}
            onClick={() => onSelectNode(vn)}
            onMouseEnter={() => onHoverNode?.(vn.id)}
            onMouseLeave={() => onHoverNode?.(null)}
            className="cursor-pointer group transition-opacity duration-200"
          >
            <rect
              width={vn.width}
              height={cardH}
              rx={10}
              fill={isSelected ? '#2A2E35' : isHovered ? '#25282E' : '#1E2025'}
              stroke={
                isSelected || isHovered
                  ? '#A8C7FA'
                  : isBridge
                    ? 'rgba(229, 193, 88, 0.55)'
                    : 'rgba(255, 255, 255, 0.10)'
              }
              strokeWidth={isSelected || isHovered ? 1.8 : isBridge ? 1.4 : 1}
              className="transition-all duration-200"
            />

            {/* Barra lateral cromática de Comunidad */}
            {metrics && (
              <rect
                x={0}
                y={8}
                width={3}
                height={cardH - 16}
                rx={1.5}
                fill={commColor}
              />
            )}

            {/* Avatar a la izquierda */}
            {vn.imageUrl ? (
              <g transform="translate(10, 10)">
                <clipPath id={`avatar-clip-${vn.id}-${idx}`}>
                  <rect width={44} height={44} rx={7} />
                </clipPath>
                <image
                  href={vn.imageUrl}
                  width={44}
                  height={44}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#avatar-clip-${vn.id}-${idx})`}
                />
              </g>
            ) : (
              <rect x={10} y={10} width={44} height={44} rx={7} fill="#141518" />
            )}

            {/* Texto: Nombre + Época + Descripción en Zoom Cercano (> 1.0) */}
            <g transform="translate(64, 24)">
              <text fill="#FFFFFF" fontSize={12} fontWeight={500} letterSpacing="0.01em">
                {vn.label.length > 22 ? `${vn.label.slice(0, 20)}…` : vn.label}
              </text>
              {!isLODMode && (
                <text y={16} fill="#9AA0A6" fontSize={9.5} fontWeight={400} letterSpacing="0.02em">
                  {cityName ? `${cityName} · ` : ''}
                  {vn.epoch ? (vn.epoch.length > 18 ? `${vn.epoch.slice(0, 16)}…` : vn.epoch) : vn.type.toUpperCase()}
                </text>
              )}
              {semanticLevel === 'near' && vn.summary && vn.type !== 'root' && (
                <text y={34} fill="#C4C7C5" fontSize={9} fontWeight={300}>
                  {vn.summary.length > 34 ? `${vn.summary.slice(0, 32)}…` : vn.summary}
                </text>
              )}
            </g>

            {/* Botón Plegar/Desplegar (+) o (−) */}
            {vn.hasChildren && (
              <g
                transform={`translate(${vn.width - 24}, ${vn.height / 2 - 10})`}
                onClick={(e) => onToggleCollapse(vn.id, e)}
                className="cursor-pointer"
              >
                <circle r={9} cx={9} cy={10} fill="#141517" stroke="rgba(255,255,255,0.22)" />
                <text x={9} y={13.5} textAnchor="middle" fill="#A8C7FA" fontSize={11} fontWeight={500}>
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
