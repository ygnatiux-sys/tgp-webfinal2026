// src/components/visual-core/CausalFlowCanvas.tsx
// Motor compartido de esquemas causales en @xyflow/react + @dagrejs/dagre
// Reutilizable entre atlas.thegreatpuzzleproject.com y grafo.thegreatpuzzleproject.com
// Incluye: carriles paralelos Europa/América, zoom semántico en 3 niveles, lentes de perspectiva y nodos bisagra.

import React, { useMemo, useState, useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
  type Viewport
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from '@dagrejs/dagre';
import { FlowsintNode } from '../atlas/lenses/FlowsintNode';
import {
  FlowsintTimelineBar,
  type TimeRangeSelection
} from '../atlas/lenses/FlowsintTimelineBar';
import type { AtlasEntityNode, AtlasEntityEdge } from '../../lib/atlasGraphAdapter';

export interface AtlasCardNode {
  id: string;
  title: string;
  wikiTitle?: string;
  summary: string;
  thumbnail: string | null;
  wikiUrl: string;
  year: number;
  track: 'europa' | 'america' | 'atlantico';
  phase: 'causa' | 'hito' | 'consecuencia';
  block: string;
  perspectives: string[];
  coords: [number, number];
  portName: string;
  hingeToMap9?: string | null;
  hingeToGrafo?: { label: string; url: string } | null;
}

export interface AtlasCausalEdge {
  source: string;
  target: string;
  label: string;
  perspectives: string[];
}

export type AtlasPerspective = string;

const TRACK_META: Record<string, { label: string; accent: string; bg: string }> = {
  europa: { label: 'Carril Europa / Afro-Eurasia', accent: '#A8C7FA', bg: 'rgba(168,199,250,0.08)' },
  america: { label: 'Carril América (Autónomo)', accent: '#58B99D', bg: 'rgba(88,185,157,0.08)' },
  atlantico: { label: 'Convergencia Atlántica', accent: '#DFBE82', bg: 'rgba(223,190,130,0.1)' }
};

const PHASE_BADGE: Record<string, string> = {
  causa: 'Antecedente · Causa',
  hito: 'Hito Bisagra',
  consecuencia: 'Consecuencia s. XVI'
};

interface CustomNodeData extends Record<string, unknown> {
  card: AtlasCardNode;
  zoomLevel: 'far' | 'mid' | 'near';
  isDimmed: boolean;
  isSelected: boolean;
}

const CausalCardNode: React.FC<NodeProps<Node<CustomNodeData>>> = ({ data }) => {
  const { card, zoomLevel, isDimmed, isSelected } = data;
  const track = TRACK_META[card.track] || TRACK_META.atlantico;

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 select-none font-['Plus_Jakarta_Sans',sans-serif] ${
        isSelected
          ? 'bg-[#1E2024] border-[#D4A359] shadow-[0_0_0_2px_rgba(212,163,89,0.28)]'
          : 'bg-[#16171A] border-white/[0.08] hover:bg-[#1E2024] hover:border-[#D4A359]/45'
      }`}
      style={{
        width: zoomLevel === 'near' ? 276 : 236,
        opacity: isDimmed ? 0.22 : 1
      }}
    >
      <Handle type="target" position={Position.Left} className="!bg-[#D4A359] !w-2 !h-2 !border-0" />

      {zoomLevel === 'far' ? (
        <div className="p-3.5 space-y-1">
          <div className="text-[10.5px] font-medium uppercase tracking-wider" style={{ color: track.accent }}>
            {card.year} · {card.block}
          </div>
          <div className="text-sm font-['Gloock',serif] text-[#F5F2EB] leading-snug">{card.title}</div>
        </div>
      ) : (
        <div className="p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider">
            <span className="font-semibold" style={{ color: track.accent }}>{card.year}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#0D0E10] text-[#A5A39D] border border-white/[0.08]">
              {PHASE_BADGE[card.phase]}
            </span>
          </div>

          <div className="flex items-start gap-2.5">
            {zoomLevel === 'near' && card.thumbnail && (
              <img
                src={card.thumbnail}
                alt={card.title}
                className="w-14 h-14 rounded-xl object-cover grayscale contrast-[1.12] border border-white/[0.08] shrink-0 bg-[#0D0E10]"
                loading="lazy"
              />
            )}
            <div className="min-w-0">
              <div className="text-[13.5px] font-['Gloock',serif] text-[#F5F2EB] leading-snug">
                {card.title}
              </div>
              <div className="text-[10.5px] text-white/45 mt-0.5">{card.portName}</div>
            </div>
          </div>

          {zoomLevel === 'near' && (
            <p className="text-[11.5px] text-[#A5A39D] leading-relaxed line-clamp-3">
              {card.summary}
            </p>
          )}

          {card.hingeToMap9 && (
            <div className="pt-1.5 border-t border-white/[0.08] flex flex-wrap gap-1.5">
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4A359]/14 text-[#E0B066] border border-[#D4A359]/35">
                ↪ {card.hingeToMap9.slice(0, 32)}
              </span>
            </div>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Right} className="!bg-[#D4A359] !w-2 !h-2 !border-0" />
    </div>
  );
};

const NODE_TYPES = {
  causalCard: CausalCardNode,
  flowsintNode: FlowsintNode
};

type TraceDepth = 1 | 2 | 'all';

interface CausalFlowCanvasProps {
  cards: AtlasCardNode[];
  edges: AtlasCausalEdge[];
  perspective: AtlasPerspective;
  selectedId: string | null;
  onSelectCard: (card: AtlasCardNode) => void;
  onClearSelection?: () => void;
  lensId?: string;
  cleanCanvas?: boolean;
}

function getNeighborhood(
  startId: string,
  adjacency: Map<string, Set<string>>,
  maxDepth: 1 | 2
): { focused: Set<string>; direct: Set<string> } {
  const focused = new Set<string>([startId]);
  const direct = new Set<string>(adjacency.get(startId) || []);
  direct.forEach((n) => focused.add(n));

  if (maxDepth === 2) {
    direct.forEach((n1) => {
      (adjacency.get(n1) || []).forEach((n2) => focused.add(n2));
    });
  }
  return { focused, direct };
}

function matchesTimeRange(
  card: AtlasEntityNode,
  range: TimeRangeSelection | null,
  includeUndated: boolean
): boolean {
  if (!range) return true;
  const start = card.yearStart ?? (card.year && card.year !== 0 ? card.year : null);
  const end = card.yearEnd ?? start;
  if (start === null && end === null) {
    return includeUndated;
  }
  const s = start ?? (end as number);
  const e = end ?? s;
  return s <= range.end && e >= range.start;
}

export const CausalFlowCanvas: React.FC<CausalFlowCanvasProps> = ({
  cards,
  edges,
  perspective,
  selectedId,
  onSelectCard,
  onClearSelection,
  lensId = 'causal',
  cleanCanvas = false
}) => {
  const [zoom, setZoom] = useState<number>(0.78);
  const [miniMapOpen, setMiniMapOpen] = useState<boolean>(false);
  const [traceDepth, setTraceDepth] = useState<TraceDepth>(1);
  const [timeRange, setTimeRange] = useState<TimeRangeSelection | null>(null);
  const [includeUndated, setIncludeUndated] = useState<boolean>(true);

  const isFlowsint = lensId === 'flowsint';
  const zoomLevel: 'far' | 'mid' | 'near' = zoom < 0.56 ? 'far' : zoom < 0.96 ? 'mid' : 'near';

  // 1. Precalcular posiciones Dagre una sola vez por sala (sin saltos de cámara al cambiar lente o foco)
  const layoutPositions = useMemo(() => {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: 'LR', ranksep: 120, nodesep: 48, marginx: 24, marginy: 24 });

    cards.forEach((c) => {
      g.setNode(c.id, { width: 268, height: 136 });
    });
    edges.forEach((e) => {
      if (g.hasNode(e.source) && g.hasNode(e.target)) {
        g.setEdge(e.source, e.target);
      }
    });
    dagre.layout(g);

    const trackOffset: Record<string, number> = { europa: -40, atlantico: 0, america: 70 };
    const positions = new Map<string, { x: number; y: number }>();
    cards.forEach((c) => {
      const pos = g.node(c.id) || { x: 0, y: 0 };
      positions.set(c.id, {
        x: pos.x - 134,
        y: pos.y - 68 + (trackOffset[c.track] || 0)
      });
    });
    return positions;
  }, [cards, edges]);

  // 2. Precalcular mapa de adyacencia una sola vez por sala
  const adjacencyMap = useMemo(() => {
    const adj = new Map<string, Set<string>>();
    cards.forEach((c) => adj.set(c.id, new Set()));
    edges.forEach((e) => {
      adj.get(e.source)?.add(e.target);
      adj.get(e.target)?.add(e.source);
    });
    return adj;
  }, [cards, edges]);

  const { flowNodes, flowEdges } = useMemo(() => {
    const entityCards = cards as AtlasEntityNode[];
    const entityEdges = edges as AtlasEntityEdge[];

    const hasFocus = isFlowsint && Boolean(selectedId) && traceDepth !== 'all';
    const neighborhood =
      hasFocus && selectedId
        ? getNeighborhood(selectedId, adjacencyMap, traceDepth === 2 ? 2 : 1)
        : null;

    const timeVisibleIds = new Set<string>();
    entityCards.forEach((c) => {
      if (!isFlowsint || matchesTimeRange(c, timeRange, includeUndated)) {
        timeVisibleIds.add(c.id);
      }
    });

    const rfNodes: Node[] = entityCards.map((c) => {
      const pos = layoutPositions.get(c.id) || { x: 0, y: 0 };
      const perspectiveDimmed = perspective !== 'todos' && !c.perspectives.includes(perspective);
      const timeDimmed = isFlowsint && !timeVisibleIds.has(c.id);
      const focusDimmed = Boolean(neighborhood && !neighborhood.focused.has(c.id));
      const isDimmed = perspectiveDimmed || timeDimmed || focusDimmed;
      const isNeighbor = Boolean(
        isFlowsint && neighborhood && c.id !== selectedId && neighborhood.focused.has(c.id)
      );

      if (isFlowsint) {
        return {
          id: c.id,
          type: 'flowsintNode',
          position: pos,
          data: {
            card: c,
            isDimmed,
            isSelected: selectedId === c.id,
            isNeighbor
          }
        };
      }

      return {
        id: c.id,
        type: 'causalCard',
        position: pos,
        data: {
          card: c,
          zoomLevel,
          isDimmed,
          isSelected: selectedId === c.id
        }
      };
    });

    const rfEdges: Edge[] = entityEdges.map((e, idx) => {
      const perspectiveDimmed = perspective !== 'todos' && !e.perspectives.includes(perspective);
      const timeDimmed = isFlowsint && (!timeVisibleIds.has(e.source) || !timeVisibleIds.has(e.target));
      const focusTouches = Boolean(
        neighborhood &&
          neighborhood.focused.has(e.source) &&
          neighborhood.focused.has(e.target) &&
          (traceDepth === 2 || e.source === selectedId || e.target === selectedId)
      );
      const focusDimmed = Boolean(neighborhood && !focusTouches);
      const isDimmed = perspectiveDimmed || timeDimmed || focusDimmed;

      const edgeText = e.relationLabel || e.label;
      const showLabel = isFlowsint
        ? Boolean(neighborhood && focusTouches && !isDimmed)
        : zoomLevel !== 'far';

      return {
        id: `e-${idx}-${e.source}-${e.target}`,
        source: e.source,
        target: e.target,
        label: showLabel ? edgeText : undefined,
        animated: !isFlowsint && !isDimmed && perspective !== 'todos',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isDimmed ? '#2E3138' : isFlowsint && focusTouches ? '#D4A359' : '#DFBE82',
          width: 15,
          height: 15
        },
        style: {
          stroke: isDimmed
            ? 'rgba(230,225,214,0.12)'
            : isFlowsint && focusTouches
              ? '#D4A359'
              : 'rgba(223,190,130,0.62)',
          strokeWidth: isDimmed ? 1 : isFlowsint && focusTouches ? 2.1 : 1.6,
          opacity: isDimmed ? 0.16 : 1
        },
        labelStyle: {
          fill: isFlowsint && focusTouches ? '#E0B066' : isDimmed ? '#5A5E66' : '#E6E1D6',
          fontSize: 10.5,
          fontWeight: isFlowsint && focusTouches ? 600 : 400,
          fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif'
        },
        labelBgStyle: {
          fill: '#0D0E10',
          fillOpacity: isDimmed ? 0.25 : 0.94
        },
        labelBgPadding: [6, 3],
        labelBgBorderRadius: 6
      };
    });

    return { flowNodes: rfNodes, flowEdges: rfEdges };
  }, [
    cards,
    edges,
    layoutPositions,
    adjacencyMap,
    perspective,
    selectedId,
    zoomLevel,
    isFlowsint,
    traceDepth,
    timeRange,
    includeUndated
  ]);

  const handleMoveEnd = useCallback((_: unknown, vp: Viewport) => {
    setZoom(vp.zoom);
  }, []);

  return (
    <div className="relative w-full h-full bg-[#0D0E10] font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Indicador discreto de Zoom Semántico o Modo Forense */}
      {!cleanCanvas && (
        <div className="absolute top-3 left-3 z-10 pointer-events-none flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#16171A]/92 border border-white/[0.08] text-[11px] text-[#A5A39D] backdrop-blur-md">
          <span className="w-1.5 h-1.5 rounded-full bg-[#D4A359]"></span>
          {isFlowsint ? (
            <>
              <span className="text-[#E0B066] font-medium">Expediente forense:</span>
              <span>
                {selectedId
                  ? 'Tocá el fondo para restaurar la sala'
                  : 'Seleccioná una entidad para seguir sus vínculos'}
              </span>
            </>
          ) : (
            <>
              <span className="text-[#E0B066] font-medium">Zoom semántico:</span>
              <span>
                {zoomLevel === 'far'
                  ? 'Nivel 1 · Bloques de fuerzas'
                  : zoomLevel === 'mid'
                    ? 'Nivel 2 · Hitos y vínculos causales'
                    : 'Nivel 3 · Fichas detalladas'}
              </span>
            </>
          )}
        </div>
      )}

      {/* Píldora flotante "Seguir el rastro" (profundidad de foco en lente Expediente forense) */}
      {!cleanCanvas && isFlowsint && selectedId && (
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1 px-2 py-1 rounded-full bg-[#16171A]/95 border border-[#D4A359]/35 shadow-xl backdrop-blur-md">
          <span className="text-[10.5px] uppercase tracking-[0.14em] text-[#E0B066] font-semibold px-2 hidden sm:inline">
            Seguir el rastro
          </span>
          {(
            [
              { id: 1, label: '1 grado' },
              { id: 2, label: '2 grados' },
              { id: 'all', label: 'Ver todo' }
            ] as const
          ).map((opt) => (
            <button
              key={String(opt.id)}
              type="button"
              onClick={() => setTraceDepth(opt.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                traceDepth === opt.id
                  ? 'bg-[#D4A359] text-[#0D0E10] font-semibold'
                  : 'text-white/70 hover:text-white hover:bg-[#1E2024]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Control discreto para desplegar/plegar el minimapa (plegado por defecto) */}
      {!cleanCanvas && (
        <button
          type="button"
          onClick={() => setMiniMapOpen((v) => !v)}
          className={`absolute bottom-3 right-3 z-10 px-3 py-1.5 rounded-full text-[11px] border backdrop-blur-md cursor-pointer transition-colors ${
            miniMapOpen
              ? 'bg-[#D4A359]/18 text-[#E0B066] border-[#D4A359]/45'
              : 'bg-[#16171A]/90 text-white/60 border-white/[0.08] hover:text-white hover:bg-[#1E2024]'
          }`}
        >
          {miniMapOpen ? 'Ocultar vista general' : 'Vista general'}
        </button>
      )}

      {/* Franja de Línea de Tiempo sincronizada (solo en lente Expediente forense) */}
      {!cleanCanvas && isFlowsint && (
        <FlowsintTimelineBar
          cards={cards as AtlasEntityNode[]}
          range={timeRange}
          includeUndated={includeUndated}
          onChangeRange={setTimeRange}
          onToggleUndated={() => setIncludeUndated((v) => !v)}
        />
      )}

      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        onNodeClick={(_, node) => onSelectCard((node.data as { card: AtlasCardNode }).card)}
        onPaneClick={() => {
          if (isFlowsint) {
            onClearSelection?.();
          }
        }}
        onMoveEnd={handleMoveEnd}
        fitView
        fitViewOptions={{ padding: 0.16 }}
        minZoom={0.35}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#24262C" gap={24} size={1} />
        {!cleanCanvas && (
          <Controls className="!bg-[#16171A] !border-white/[0.08] !rounded-2xl overflow-hidden" />
        )}
        {!cleanCanvas && miniMapOpen && (
          <MiniMap
            pannable
            zoomable
            nodeColor={(n) => {
              const c = (n.data as CustomNodeData)?.card;
              if (!c) return '#D4A359';
              return c.track === 'america' ? '#58B99D' : c.track === 'europa' ? '#A8C7FA' : '#D4A359';
            }}
            maskColor="rgba(13,14,16,0.74)"
            style={{
              background: '#16171A',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 16,
              marginBottom: 42
            }}
          />
        )}
      </ReactFlow>
    </div>
  );
};
