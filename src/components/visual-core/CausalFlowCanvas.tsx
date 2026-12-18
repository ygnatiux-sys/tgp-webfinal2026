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

export type AtlasPerspective = 'todos' | 'castilla' | 'portugal' | 'otomano' | 'america' | 'rivales';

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
      className={`rounded-xl border transition-all duration-200 select-none ${
        isSelected
          ? 'bg-[#23252C] border-[#DFBE82] shadow-[0_0_0_2px_rgba(223,190,130,0.35)]'
          : 'bg-[#1B1C20] border-[#E6E1D6]/14 hover:border-[#DFBE82]/50'
      }`}
      style={{
        width: zoomLevel === 'near' ? 270 : 230,
        opacity: isDimmed ? 0.22 : 1
      }}
    >
      <Handle type="target" position={Position.Left} className="!bg-[#DFBE82] !w-2 !h-2 !border-0" />

      {zoomLevel === 'far' ? (
        <div className="p-3 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: track.accent }}>
            {card.year} · {card.block}
          </div>
          <div className="text-sm font-serif text-[#F2EDE4] leading-snug">{card.title}</div>
        </div>
      ) : (
        <div className="p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[9.5px] font-mono uppercase tracking-wider">
            <span style={{ color: track.accent }}>{card.year}</span>
            <span className="px-1.5 py-0.5 rounded bg-[#141518] text-[#ABA69B] border border-white/8">
              {PHASE_BADGE[card.phase]}
            </span>
          </div>

          <div className="flex items-start gap-2.5">
            {zoomLevel === 'near' && card.thumbnail && (
              <img
                src={card.thumbnail}
                alt={card.title}
                className="w-14 h-14 rounded-lg object-cover border border-white/10 shrink-0 bg-[#141518]"
                loading="lazy"
              />
            )}
            <div className="min-w-0">
              <div className="text-[13px] font-serif text-[#F2EDE4] leading-snug">
                {card.title}
              </div>
              <div className="text-[10px] font-mono text-[#8A857B] mt-0.5">{card.portName}</div>
            </div>
          </div>

          {zoomLevel === 'near' && (
            <p className="text-[11px] text-[#ABA69B] leading-relaxed line-clamp-3">
              {card.summary}
            </p>
          )}

          {(card.hingeToMap9 || card.hingeToGrafo) && (
            <div className="pt-1.5 border-t border-white/8 flex flex-wrap gap-1.5">
              {card.hingeToMap9 && (
                <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-[#DFBE82]/15 text-[#DFBE82] border border-[#DFBE82]/35">
                  ↪ {card.hingeToMap9.slice(0, 32)}
                </span>
              )}
              {card.hingeToGrafo && (
                <a
                  href={card.hingeToGrafo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-[#A8C7FA]/12 text-[#A8C7FA] border border-[#A8C7FA]/30 hover:underline"
                >
                  ↗ Grafo TGP
                </a>
              )}
            </div>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Right} className="!bg-[#DFBE82] !w-2 !h-2 !border-0" />
    </div>
  );
};

const NODE_TYPES = { causalCard: CausalCardNode };

interface CausalFlowCanvasProps {
  cards: AtlasCardNode[];
  edges: AtlasCausalEdge[];
  perspective: AtlasPerspective;
  selectedId: string | null;
  onSelectCard: (card: AtlasCardNode) => void;
}

export const CausalFlowCanvas: React.FC<CausalFlowCanvasProps> = ({
  cards,
  edges,
  perspective,
  selectedId,
  onSelectCard
}) => {
  const [zoom, setZoom] = useState<number>(0.78);

  const zoomLevel: 'far' | 'mid' | 'near' = zoom < 0.56 ? 'far' : zoom < 0.96 ? 'mid' : 'near';

  const { flowNodes, flowEdges } = useMemo(() => {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: 'LR', ranksep: 115, nodesep: 42, marginx: 24, marginy: 24 });

    cards.forEach((c) => {
      g.setNode(c.id, { width: 255, height: 120 });
    });
    edges.forEach((e) => {
      g.setEdge(e.source, e.target);
    });
    dagre.layout(g);

    // Separación vertical suave por carril paralelo Europa (arriba) / Atlántico (centro) / América (abajo)
    const trackOffset: Record<string, number> = { europa: -40, atlantico: 0, america: 70 };

    const rfNodes: Node<CustomNodeData>[] = cards.map((c) => {
      const pos = g.node(c.id) || { x: 0, y: 0 };
      const isDimmed = perspective !== 'todos' && !c.perspectives.includes(perspective);
      return {
        id: c.id,
        type: 'causalCard',
        position: { x: pos.x - 125, y: pos.y - 60 + (trackOffset[c.track] || 0) },
        data: {
          card: c,
          zoomLevel,
          isDimmed,
          isSelected: selectedId === c.id
        }
      };
    });

    const rfEdges: Edge[] = edges.map((e, idx) => {
      const isDimmed = perspective !== 'todos' && !e.perspectives.includes(perspective);
      return {
        id: `e-${idx}-${e.source}-${e.target}`,
        source: e.source,
        target: e.target,
        label: zoomLevel === 'far' ? undefined : e.label,
        animated: !isDimmed && perspective !== 'todos',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isDimmed ? '#3A3D45' : '#DFBE82',
          width: 16,
          height: 16
        },
        style: {
          stroke: isDimmed ? 'rgba(230,225,214,0.12)' : 'rgba(223,190,130,0.68)',
          strokeWidth: isDimmed ? 1 : 1.75
        },
        labelStyle: {
          fill: isDimmed ? '#5A5E66' : '#E6E1D6',
          fontSize: 10,
          fontFamily: 'IBM Plex Mono, monospace'
        },
        labelBgStyle: {
          fill: '#141518',
          fillOpacity: isDimmed ? 0.3 : 0.92
        },
        labelBgPadding: [5, 3],
        labelBgBorderRadius: 4
      };
    });

    return { flowNodes: rfNodes, flowEdges: rfEdges };
  }, [cards, edges, perspective, selectedId, zoomLevel]);

  const handleMoveEnd = useCallback((_: unknown, vp: Viewport) => {
    setZoom(vp.zoom);
  }, []);

  return (
    <div className="relative w-full h-full bg-[#141518]">
      {/* Indicador discreto de Zoom Semántico */}
      <div className="absolute top-3 left-3 z-10 pointer-events-none flex items-center gap-2 px-3 py-1 rounded-full bg-[#1B1C20]/90 border border-[#E6E1D6]/12 text-[10.5px] font-mono text-[#ABA69B]">
        <span className="text-[#DFBE82]">Zoom semántico:</span>
        <span>
          {zoomLevel === 'far'
            ? 'Nivel 1 · Bloques de fuerzas'
            : zoomLevel === 'mid'
              ? 'Nivel 2 · Hitos y verbos causales'
              : 'Nivel 3 · Fichas Wikipedia cacheadas'}
        </span>
      </div>

      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        onNodeClick={(_, node) => onSelectCard(node.data.card)}
        onMoveEnd={handleMoveEnd}
        fitView
        fitViewOptions={{ padding: 0.16 }}
        minZoom={0.35}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#2B2E36" gap={22} size={1} />
        <Controls className="!bg-[#1B1C20] !border-[#E6E1D6]/15 !rounded-xl overflow-hidden" />
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => {
            const c = (n.data as CustomNodeData)?.card;
            if (!c) return '#DFBE82';
            return c.track === 'america' ? '#58B99D' : c.track === 'europa' ? '#A8C7FA' : '#DFBE82';
          }}
          maskColor="rgba(20,21,24,0.72)"
          style={{ background: '#18191D', border: '1px solid rgba(230,225,214,0.12)', borderRadius: 10 }}
        />
      </ReactFlow>
    </div>
  );
};
