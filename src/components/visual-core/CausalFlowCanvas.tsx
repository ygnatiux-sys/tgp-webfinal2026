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

          {(card.hingeToMap9 || card.hingeToGrafo) && (
            <div className="pt-1.5 border-t border-white/[0.08] flex flex-wrap gap-1.5">
              {card.hingeToMap9 && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4A359]/14 text-[#E0B066] border border-[#D4A359]/35">
                  ↪ {card.hingeToMap9.slice(0, 32)}
                </span>
              )}
              {card.hingeToGrafo && (
                <a
                  href={card.hingeToGrafo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-[#A8C7FA]/12 text-[#A8C7FA] border border-[#A8C7FA]/30 hover:underline"
                >
                  ↗ Grafo TGP
                </a>
              )}
            </div>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Right} className="!bg-[#D4A359] !w-2 !h-2 !border-0" />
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
  cleanCanvas?: boolean;
}

export const CausalFlowCanvas: React.FC<CausalFlowCanvasProps> = ({
  cards,
  edges,
  perspective,
  selectedId,
  onSelectCard,
  cleanCanvas = false
}) => {
  const [zoom, setZoom] = useState<number>(0.78);
  const [miniMapOpen, setMiniMapOpen] = useState<boolean>(false);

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
    <div className="relative w-full h-full bg-[#0D0E10] font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Indicador discreto de Zoom Semántico (ocultable en modo Lienzo limpio) */}
      {!cleanCanvas && (
        <div className="absolute top-3 left-3 z-10 pointer-events-none flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#16171A]/92 border border-white/[0.08] text-[11px] text-[#A5A39D] backdrop-blur-md">
          <span className="w-1.5 h-1.5 rounded-full bg-[#D4A359]"></span>
          <span className="text-[#E0B066] font-medium">Zoom semántico:</span>
          <span>
            {zoomLevel === 'far'
              ? 'Nivel 1 · Bloques de fuerzas'
              : zoomLevel === 'mid'
                ? 'Nivel 2 · Hitos y vínculos causales'
                : 'Nivel 3 · Fichas detalladas'}
          </span>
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
