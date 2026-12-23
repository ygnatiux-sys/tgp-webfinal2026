// src/components/visual-core/CausalFlowCanvas.tsx
// Motor compartido de esquemas causales en @xyflow/react + @dagrejs/dagre
// Reutilizable entre atlas.thegreatpuzzleproject.com y grafo.thegreatpuzzleproject.com
// Incluye: carriles paralelos Europa/América, zoom semántico en 3 niveles, lentes de perspectiva y nodos bisagra.

import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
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
  type Viewport,
  type ReactFlowInstance
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from '@dagrejs/dagre';
import { FlowsintNode } from '../atlas/lenses/FlowsintNode';
import { GalleryNode } from '../atlas/lenses/GalleryNode';
import {
  FlowsintTimelineBar,
  type TimeRangeSelection
} from '../atlas/lenses/FlowsintTimelineBar';
import type { AtlasEntityNode, AtlasEntityEdge } from '../../lib/atlasGraphAdapter';
import { ATLAS_THEME_EVENT, getAtlasTheme, type AtlasTheme } from '../../lib/atlasTheme';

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
  europa: { label: 'Carril Europa / Afro-Eurasia', accent: 'var(--atlas-accent)', bg: 'var(--atlas-pastel-blue)' },
  america: { label: 'Carril América (Autónomo)', accent: 'var(--atlas-sage)', bg: 'var(--atlas-sage-soft)' },
  atlantico: { label: 'Convergencia', accent: 'var(--atlas-sand)', bg: 'var(--atlas-sand-soft)' }
};

const PHASE_BAND: Record<string, { bg: string; color: string }> = {
  causa: { bg: 'var(--atlas-pastel-blue)', color: 'var(--atlas-accent)' },
  hito: { bg: 'var(--atlas-sand-soft)', color: 'var(--atlas-sand)' },
  consecuencia: { bg: 'var(--atlas-sage-soft)', color: 'var(--atlas-sage)' }
};

const PHASE_BADGE: Record<string, string> = {
  causa: 'Antecedente',
  hito: 'Hito',
  consecuencia: 'Consecuencia'
};

function truncateEdgeLabel(text: string, maxLen = 28): string {
  const clean = String(text || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function getNodeStageBadge(card: AtlasCardNode): string {
  const entity = card as Partial<AtlasEntityNode>;
  const rawEpoch = typeof entity.epoch === 'string' ? entity.epoch.trim() : '';
  const cleanEpoch = rawEpoch.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleanEpoch) return cleanEpoch;
  return PHASE_BADGE[card.phase] || 'Hito';
}

interface CustomNodeData extends Record<string, unknown> {
  card: AtlasCardNode;
  zoomLevel: 'far' | 'mid' | 'near';
  isDimmed: boolean;
  isSelected: boolean;
  isLight: boolean;
}

const CausalCardNode: React.FC<NodeProps<Node<CustomNodeData>>> = ({ data }) => {
  const { card, zoomLevel, isDimmed, isSelected, isLight } = data;
  const track = TRACK_META[card.track] || TRACK_META.atlantico;
  const phaseBand = PHASE_BAND[card.phase] || PHASE_BAND.hito;
  const stageBadge = getNodeStageBadge(card);
  const yearLabel = card.year && card.year !== 0 ? String(card.year) : '';

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 select-none overflow-hidden font-['Plus_Jakarta_Sans',sans-serif] ${
        isSelected
          ? 'bg-[var(--atlas-surface-hover)] border-[var(--atlas-accent)] ring-2 ring-[var(--atlas-accent-soft)]'
          : 'bg-[var(--atlas-surface)] border-[var(--atlas-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[var(--atlas-accent-border)]'
      }`}
      style={{
        width: zoomLevel === 'near' ? 276 : 236,
        opacity: isDimmed ? (isLight ? 0.42 : 0.28) : 1,
        boxShadow: 'var(--atlas-shadow)'
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: 'var(--atlas-accent)', width: 8, height: 8, border: 0 }}
      />

      {zoomLevel === 'far' ? (
        <div>
          <div
            className="px-3.5 py-1.5 font-inter text-[10px] font-semibold uppercase tracking-wider border-b border-[var(--atlas-border)]"
            style={{ backgroundColor: track.bg, color: track.accent }}
          >
            {yearLabel ? `${yearLabel} · ` : ''}{card.block}
          </div>
          <div className="p-3 text-sm font-['Gloock',serif] text-[var(--atlas-text-strong)] leading-snug">
            {card.title}
          </div>
        </div>
      ) : (
        <div>
          <div
            className="px-3.5 py-1.5 flex items-center justify-between gap-2 font-inter text-[10px] uppercase tracking-wider border-b border-[var(--atlas-border)]"
            style={{ backgroundColor: phaseBand.bg }}
          >
            <span className="font-semibold" style={{ color: phaseBand.color }}>
              {yearLabel || card.block}
            </span>
            <span
              className="font-medium truncate max-w-[140px]"
              style={{ color: phaseBand.color }}
            >
              {stageBadge}
            </span>
          </div>

          <div className="p-3.5 space-y-2">
            <div className="flex items-start gap-2.5">
              {zoomLevel === 'near' && card.thumbnail && (
                <img
                  src={card.thumbnail}
                  alt={card.title}
                  className="w-14 h-14 rounded-xl object-cover object-[50%_18%] border border-[var(--atlas-border)] shrink-0 bg-[var(--atlas-bg-elevated)]"
                  loading="lazy"
                />
              )}
              <div className="min-w-0">
                <div className="text-[13.5px] font-['Gloock',serif] text-[var(--atlas-text-strong)] leading-snug">
                  {card.title}
                </div>
                {card.portName && (
                  <div className="font-inter text-[10.5px] text-[var(--atlas-muted)] mt-0.5">{card.portName}</div>
                )}
              </div>
            </div>

            {zoomLevel === 'near' && (
              <p className="text-[11.5px] text-[var(--atlas-muted)] leading-relaxed line-clamp-3">
                {card.summary}
              </p>
            )}

            {card.hingeToMap9 && (
              <div className="pt-1.5 border-t border-[var(--atlas-border)] flex flex-wrap gap-1.5">
                <span className="font-inter text-[10px] px-2 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[var(--atlas-accent-border)]">
                  ↪ {card.hingeToMap9.slice(0, 32)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        style={{ background: 'var(--atlas-accent)', width: 8, height: 8, border: 0 }}
      />
    </div>
  );
};

const NODE_TYPES = {
  causalCard: CausalCardNode,
  flowsintNode: FlowsintNode,
  galleryNode: GalleryNode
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
  const [theme, setTheme] = useState<AtlasTheme>(() => getAtlasTheme());
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const rfInstanceRef = useRef<ReactFlowInstance | null>(null);
  const isMovingRef = useRef<boolean>(false);
  const prevGalleryRef = useRef<boolean>(lensId === 'brober');

  useEffect(() => {
    const onTheme = (e: Event) => {
      setTheme((e as CustomEvent<AtlasTheme>).detail || getAtlasTheme());
    };
    window.addEventListener(ATLAS_THEME_EVENT, onTheme);
    return () => window.removeEventListener(ATLAS_THEME_EVENT, onTheme);
  }, []);

  const isLight = theme === 'light';

  const isFlowsint = lensId === 'flowsint';
  const isGallery = lensId === 'brober';
  const zoomLevel: 'far' | 'mid' | 'near' = zoom < 0.56 ? 'far' : zoom < 0.96 ? 'mid' : 'near';

  // Reencuadre suave de cámara ÚNICAMENTE al entrar o salir de Galería visual (nunca al seleccionar/hover nodos)
  useEffect(() => {
    if (prevGalleryRef.current !== isGallery) {
      prevGalleryRef.current = isGallery;
      setHoveredNodeId(null);
      const id = window.setTimeout(() => {
        rfInstanceRef.current?.fitView({ padding: 0.14, duration: 380 });
      }, 40);
      return () => window.clearTimeout(id);
    }
  }, [isGallery]);

  // 1. Precalcular posiciones Dagre una sola vez por sala (layout estándar + layout amplio para Galería)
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

  const galleryLayoutPositions = useMemo(() => {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: 'LR', ranksep: 165, nodesep: 78, marginx: 40, marginy: 40 });

    cards.forEach((c) => {
      g.setNode(c.id, { width: 244, height: 320 });
    });
    edges.forEach((e) => {
      if (g.hasNode(e.source) && g.hasNode(e.target)) {
        g.setEdge(e.source, e.target);
      }
    });
    dagre.layout(g);

    const positions = new Map<string, { x: number; y: number }>();
    cards.forEach((c) => {
      const pos = g.node(c.id) || { x: 0, y: 0 };
      positions.set(c.id, {
        x: pos.x - 122,
        y: pos.y - 160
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

    const galleryActiveId = isGallery ? hoveredNodeId || selectedId : null;
    const galleryNeighborhood = galleryActiveId
      ? getNeighborhood(galleryActiveId, adjacencyMap, 1)
      : null;

    const timeVisibleIds = new Set<string>();
    entityCards.forEach((c) => {
      if (!isFlowsint || matchesTimeRange(c, timeRange, includeUndated)) {
        timeVisibleIds.add(c.id);
      }
    });

    const activePositions = isGallery ? galleryLayoutPositions : layoutPositions;

    const rfNodes: Node[] = entityCards.map((c) => {
      const pos = activePositions.get(c.id) || { x: 0, y: 0 };
      const perspectiveDimmed = perspective !== 'todos' && !c.perspectives.includes(perspective);
      const timeDimmed = isFlowsint && !timeVisibleIds.has(c.id);
      const focusDimmed = Boolean(neighborhood && !neighborhood.focused.has(c.id));
      const galleryDimmed = Boolean(galleryNeighborhood && !galleryNeighborhood.focused.has(c.id));
      const isDimmed = perspectiveDimmed || timeDimmed || focusDimmed || galleryDimmed;
      const isNeighbor = Boolean(
        (isFlowsint && neighborhood && c.id !== selectedId && neighborhood.focused.has(c.id)) ||
          (isGallery && galleryNeighborhood && c.id !== galleryActiveId && galleryNeighborhood.focused.has(c.id))
      );

      if (isGallery) {
        return {
          id: c.id,
          type: 'galleryNode',
          position: pos,
          data: {
            card: c,
            zoomLevel,
            isDimmed,
            isSelected: selectedId === c.id,
            isNeighbor,
            isLight
          }
        };
      }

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
          isSelected: selectedId === c.id,
          isLight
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
      const galleryTouches = Boolean(
        galleryActiveId && (e.source === galleryActiveId || e.target === galleryActiveId)
      );
      const galleryDimmed = Boolean(isGallery && galleryActiveId && !galleryTouches);
      const isDimmed = perspectiveDimmed || timeDimmed || focusDimmed || galleryDimmed;

      const edgeId = `e-${idx}-${e.source}-${e.target}`;
      const isEdgeActive = hoveredEdgeId === edgeId || selectedEdgeId === edgeId;
      const fullEdgeText = e.relationLabel || e.label || e.conectorMaestro || '';
      const shortEdgeText = truncateEdgeLabel(fullEdgeText, 28);
      const showLabel = isGallery
        ? Boolean((galleryTouches && !perspectiveDimmed) || isEdgeActive)
        : isFlowsint
          ? Boolean((neighborhood && focusTouches && !isDimmed) || isEdgeActive)
          : zoomLevel !== 'far' || isEdgeActive;

      const accentStroke = isLight ? '#4A6FA5' : '#8BB4E0';
      const defaultStroke = isLight ? 'rgba(74,111,165,0.54)' : 'rgba(139,180,224,0.52)';
      const galleryIdleStroke = isLight ? 'rgba(74,111,165,0.22)' : 'rgba(139,180,224,0.18)';
      const dimStroke = isLight ? 'rgba(68,60,48,0.16)' : 'rgba(230,228,222,0.14)';
      const labelBg = isLight ? '#FAF7F0' : '#24262C';
      const isHighlighted = isEdgeActive || (isFlowsint && focusTouches) || (isGallery && galleryTouches);
      const labelFill = isHighlighted
        ? accentStroke
        : isDimmed
          ? (isLight ? '#999184' : '#6C707A')
          : (isLight ? '#2F2C27' : '#E6E4DE');

      return {
        id: edgeId,
        source: e.source,
        target: e.target,
        type: isGallery ? 'default' : undefined,
        label: showLabel ? shortEdgeText : undefined,
        data: {
          fullLabel: fullEdgeText,
          conector: e.conectorMaestro || '',
          fuente: e.fuente || '',
          nota: e.notaBreve || ''
        },
        animated: !isFlowsint && !isGallery && !isDimmed && perspective !== 'todos',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isDimmed
            ? (isLight ? '#CBD5E1' : '#3C4043')
            : isHighlighted
              ? accentStroke
              : isGallery
                ? galleryIdleStroke
                : defaultStroke,
          width: isGallery && !isHighlighted ? 11 : 15,
          height: isGallery && !isHighlighted ? 11 : 15
        },
        style: {
          stroke: isDimmed
            ? dimStroke
            : isHighlighted
              ? accentStroke
              : isGallery
                ? galleryIdleStroke
                : defaultStroke,
          strokeWidth: isDimmed ? 0.9 : isEdgeActive ? 2.4 : isHighlighted ? 2.0 : isGallery ? 1.15 : 1.6,
          opacity: isDimmed ? (isGallery ? 0.14 : 0.2) : 1
        },
        labelStyle: {
          fill: labelFill,
          fontSize: 10.5,
          fontWeight: isHighlighted ? 600 : 400,
          fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif'
        },
        labelBgStyle: {
          fill: labelBg,
          fillOpacity: isDimmed ? 0.35 : 0.94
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
    galleryLayoutPositions,
    adjacencyMap,
    perspective,
    selectedId,
    hoveredNodeId,
    zoomLevel,
    isFlowsint,
    isGallery,
    traceDepth,
    timeRange,
    includeUndated,
    isLight,
    hoveredEdgeId,
    selectedEdgeId
  ]);

  const activeEdgeDetail = useMemo(() => {
    const targetId = hoveredEdgeId || selectedEdgeId;
    if (!targetId) return null;
    const found = flowEdges.find((e) => e.id === targetId);
    if (!found) return null;
    const d = (found.data || {}) as { fullLabel?: string; conector?: string; fuente?: string; nota?: string };
    return d.fullLabel || d.nota || d.fuente ? d : null;
  }, [flowEdges, hoveredEdgeId, selectedEdgeId]);

  const handleMoveStart = useCallback(() => {
    isMovingRef.current = true;
  }, []);

  const handleMoveEnd = useCallback((_: unknown, vp: Viewport) => {
    isMovingRef.current = false;
    setZoom(vp.zoom);
  }, []);

  return (
    <div className="relative w-full h-full bg-[var(--atlas-bg)] font-['Plus_Jakarta_Sans',sans-serif] transition-colors duration-200">
      {/* Indicador discreto de Zoom Semántico o Modo Forense */}
      {!cleanCanvas && (
        <div
          className="absolute top-16 left-16 z-10 pointer-events-none flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--atlas-surface-glass)] border border-[var(--atlas-border)] text-[11px] text-[var(--atlas-muted)] backdrop-blur-md"
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--atlas-accent)]"></span>
          {isGallery ? (
            <>
              <span className="text-[var(--atlas-accent)] font-medium">Galería visual:</span>
              <span>Pasá el cursor sobre una lámina para revelar sus vínculos · clic para abrir expediente</span>
            </>
          ) : isFlowsint ? (
            <>
              <span className="text-[var(--atlas-accent)] font-medium">Expediente forense:</span>
              <span>
                {selectedId
                  ? 'Tocá el fondo para restaurar la sala'
                  : 'Seleccioná una entidad para seguir sus vínculos'}
              </span>
            </>
          ) : (
            <>
              <span className="text-[var(--atlas-accent)] font-medium">Zoom semántico:</span>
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

      {/* Píldora flotante "Seguir el rastro" */}
      {!cleanCanvas && isFlowsint && selectedId && (
        <div
          className="absolute top-16 right-4 z-20 flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--atlas-surface-glass)] border border-[var(--atlas-accent-border)] backdrop-blur-md"
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          <span className="text-[10.5px] uppercase tracking-[0.14em] text-[var(--atlas-accent)] font-semibold px-2 hidden sm:inline">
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
                  ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] font-semibold'
                  : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Tarjeta discreta con el texto completo de la arista en hover / selección */}
      {activeEdgeDetail && (
        <div
          className="pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 z-20 max-w-lg px-4 py-2.5 rounded-2xl bg-[var(--atlas-surface-glass)] border border-[var(--atlas-accent-border)] backdrop-blur-xl text-xs space-y-1"
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          <div className="flex items-center gap-2">
            {activeEdgeDetail.conector && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] text-[10px] font-semibold uppercase tracking-wider">
                {activeEdgeDetail.conector.replace(/_/g, ' ')}
              </span>
            )}
            <span className="font-medium text-[var(--atlas-text-strong)]">{activeEdgeDetail.fullLabel}</span>
          </div>
          {activeEdgeDetail.nota && (
            <p className="text-[11px] text-[var(--atlas-muted)] leading-snug">{activeEdgeDetail.nota}</p>
          )}
          {activeEdgeDetail.fuente && (
            <p className="text-[10.5px] text-[var(--atlas-accent)]/85 truncate">Fuente: {activeEdgeDetail.fuente}</p>
          )}
        </div>
      )}

      {/* Control discreto para desplegar/plegar el minimapa */}
      {!cleanCanvas && (
        <button
          type="button"
          onClick={() => setMiniMapOpen((v) => !v)}
          className={`absolute bottom-3 right-3 z-10 px-3 py-1.5 rounded-full text-[11px] border backdrop-blur-md cursor-pointer transition-colors ${
            miniMapOpen
              ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[var(--atlas-accent-border)]'
              : 'bg-[var(--atlas-surface-glass)] text-[var(--atlas-muted)] border-[var(--atlas-border)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
          }`}
        >
          {miniMapOpen ? 'Ocultar vista general' : 'Vista general'}
        </button>
      )}

      {/* Franja de Línea de Tiempo sincronizada */}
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
        onInit={(inst) => {
          rfInstanceRef.current = inst;
        }}
        onNodeMouseEnter={(_, node) => {
          if (isGallery && !isMovingRef.current) {
            setHoveredNodeId(node.id);
          }
        }}
        onNodeMouseLeave={() => {
          if (isGallery && !isMovingRef.current) {
            setHoveredNodeId(null);
          }
        }}
        onNodeClick={(_, node) => {
          setSelectedEdgeId(null);
          onSelectCard((node.data as { card: AtlasCardNode }).card);
        }}
        onEdgeMouseEnter={(_, edge) => {
          if (!isMovingRef.current) setHoveredEdgeId(edge.id);
        }}
        onEdgeMouseLeave={() => {
          if (!isMovingRef.current) setHoveredEdgeId(null);
        }}
        onEdgeClick={(_, edge) => setSelectedEdgeId((prev) => (prev === edge.id ? null : edge.id))}
        onPaneClick={() => {
          setSelectedEdgeId(null);
          setHoveredNodeId(null);
          if (isFlowsint || isGallery) {
            onClearSelection?.();
          }
        }}
        onMoveStart={handleMoveStart}
        onMoveEnd={handleMoveEnd}
        fitView
        fitViewOptions={{ padding: 0.16 }}
        minZoom={0.35}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          bgColor={isLight ? '#EFEAE0' : '#1B1C20'}
          color={isLight ? '#D5CEC0' : '#2D3038'}
          gap={24}
          size={1}
        />
        {!cleanCanvas && <Controls className="!rounded-2xl overflow-hidden" />}
        {!cleanCanvas && miniMapOpen && (
          <MiniMap
            pannable
            zoomable
            nodeColor={(n) => {
              const c = (n.data as CustomNodeData)?.card;
              if (!c) return isLight ? '#4A6FA5' : '#8BB4E0';
              if (c.track === 'america') return isLight ? '#2C6248' : '#8BC9A3';
              if (c.track === 'europa') return isLight ? '#4A6FA5' : '#8BB4E0';
              return isLight ? '#764F25' : '#E3C49A';
            }}
            maskColor={isLight ? 'rgba(239,234,224,0.72)' : 'rgba(27,28,32,0.74)'}
            style={{
              background: isLight ? '#FAF7F0' : '#24262C',
              border: isLight ? '1px solid rgba(68,60,48,0.13)' : '1px solid rgba(255,255,255,0.1)',
              borderRadius: 16,
              marginBottom: 42
            }}
          />
        )}
      </ReactFlow>
    </div>
  );
};
