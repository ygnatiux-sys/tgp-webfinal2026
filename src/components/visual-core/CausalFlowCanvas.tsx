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
import { SchemaTableNode } from '../atlas/lenses/SchemaTableNode';
import {
  buildSchemaMarkdownTable,
  computeInOutDegrees,
  computeSchemaLayout
} from '../atlas/lenses/schemaLayout';
import { ImpactNode, type ImpactChainRole } from '../atlas/lenses/ImpactNode';
import {
  computeCausalChain,
  computeImpactLayout,
  computeImpactMetrics,
  normalizeCausalEdgeDirection
} from '../atlas/lenses/impactLayout';
import { TensionNode } from '../atlas/lenses/TensionNode';
import {
  computeTensionLayout,
  computeTensionMetrics,
  type TensionFilterMode
} from '../atlas/lenses/tensionLayout';
import { BookgramNode } from '../atlas/lenses/BookgramNode';
import {
  computeBookgramLayout,
  extractRoomBibliography
} from '../atlas/lenses/bookgramLayout';
import { matchesFacetFilter, type FacetFilterState } from '../atlas/lenses/facetFilters';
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
          ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)] ring-2 ring-[var(--atlas-accent-soft)]'
          : 'bg-[var(--atlas-surface)] border-[color:var(--atlas-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-accent-border)]'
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
            className="px-3.5 py-1.5 font-inter text-[10px] font-semibold uppercase tracking-wider border-b border-[color:var(--atlas-border)]"
            style={{ backgroundColor: track.bg, color: track.accent }}
          >
            {yearLabel ? `${yearLabel} · ` : ''}{card.block}
          </div>
          <div className="p-3 text-sm font-['Gloock',serif] text-[var(--atlas-text-strong)] leading-snug line-clamp-2">
            {card.title}
          </div>
        </div>
      ) : (
        <div>
          <div
            className="px-3.5 py-1.5 flex items-center justify-between gap-2 font-inter text-[10px] uppercase tracking-wider border-b border-[color:var(--atlas-border)]"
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
                  className="w-14 h-14 rounded-xl object-cover object-[50%_18%] border border-[color:var(--atlas-border)] shrink-0 bg-[var(--atlas-bg-elevated)]"
                  loading="lazy"
                />
              )}
              <div className="min-w-0">
                <div className="text-[13.5px] font-['Gloock',serif] text-[var(--atlas-text-strong)] leading-snug line-clamp-2">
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
              <div className="pt-1.5 border-t border-[color:var(--atlas-border)] flex flex-wrap gap-1.5">
                <span className="font-inter text-[10px] px-2 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[color:var(--atlas-accent-border)]">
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

interface EpochGroupData extends Record<string, unknown> {
  label: string;
  count: number;
  width: number;
  height: number;
  isLight: boolean;
}

const EpochGroupNode: React.FC<NodeProps<Node<EpochGroupData>>> = ({ data }) => {
  const { label, count, width, height, isLight } = data;
  return (
    <div
      className="pointer-events-none select-none rounded-3xl border border-[color:var(--atlas-border)]"
      style={{
        width,
        height,
        backgroundColor: isLight ? 'rgba(250,247,240,0.68)' : 'rgba(36,38,44,0.44)',
        boxShadow: isLight ? 'inset 0 1px 0 rgba(255,255,255,0.65)' : 'inset 0 1px 0 rgba(255,255,255,0.04)'
      }}
    >
      <div className="px-5 pt-4 pb-2 flex items-center justify-between gap-3 border-b border-[color:var(--atlas-border)]">
        <span className="font-['Gloock',serif] text-[15px] tracking-wide text-[var(--atlas-text-strong)] truncate">
          {label}
        </span>
        <span className="font-inter text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] shrink-0">
          {count} {count === 1 ? 'lámina' : 'láminas'}
        </span>
      </div>
    </div>
  );
};

function getCardSortYear(card: AtlasCardNode): number {
  const entity = card as Partial<AtlasEntityNode>;
  if (typeof entity.yearStart === 'number' && !Number.isNaN(entity.yearStart)) return entity.yearStart;
  if (typeof card.year === 'number' && card.year !== 0) return card.year;
  return 99999;
}

function normalizeEpochGroup(card: AtlasCardNode): string {
  const entity = card as Partial<AtlasEntityNode>;
  const rawEpoch = typeof entity.epoch === 'string' ? entity.epoch.trim() : '';
  const cleaned = rawEpoch.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned) return cleaned;
  const y = getCardSortYear(card);
  if (y < 99999) {
    if (y < 0) {
      const c = Math.ceil(Math.abs(y) / 100);
      return `Siglo ${c} a. C.`;
    }
    const c = Math.floor((y - 1) / 100) + 1;
    return `Siglo ${c}`;
  }
  return card.block || 'Sin época definida';
}

const NODE_TYPES = {
  causalCard: CausalCardNode,
  flowsintNode: FlowsintNode,
  galleryNode: GalleryNode,
  schemaTable: SchemaTableNode,
  impactNode: ImpactNode,
  tensionNode: TensionNode,
  bookgramNode: BookgramNode,
  epochGroup: EpochGroupNode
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
  salaTitle?: string;
  facetFilter?: FacetFilterState | null;
  activeSourceFilter?: string | null;
  onClearSourceFilter?: () => void;
  onOpenBibliography?: () => void;
  onOpenContrast?: () => void;
  onOpenTraceSynthesis?: (depth: TraceDepth) => void;
  onTraceDepthChange?: (depth: TraceDepth) => void;
  focusNodeRequest?: { id: string; seq: number } | null;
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
  cleanCanvas = false,
  salaTitle,
  facetFilter = null,
  activeSourceFilter = null,
  onClearSourceFilter,
  onOpenBibliography,
  onOpenContrast,
  onOpenTraceSynthesis,
  onTraceDepthChange,
  focusNodeRequest = null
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
  const [galleryHintVisible, setGalleryHintVisible] = useState<boolean>(true);
  const [causalHintVisible, setCausalHintVisible] = useState<boolean>(true);
  const [groupByEpoch, setGroupByEpoch] = useState<boolean>(false);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourPlaying, setTourPlaying] = useState<boolean>(false);
  const [tourIndex, setTourIndex] = useState<number>(0);
  const [schemaCompact, setSchemaCompact] = useState<boolean>(() => cards.length > 30);
  const [schemaOverrides, setSchemaOverrides] = useState<Record<string, boolean>>({});
  const [hingesOnly, setHingesOnly] = useState<boolean>(false);
  const [tensionFilter, setTensionFilter] = useState<TensionFilterMode>('all');
  const [worksAndSourcesOnly, setWorksAndSourcesOnly] = useState<boolean>(false);
  const [schemaCopied, setSchemaCopied] = useState<boolean>(false);
  const schemaCopyTimerRef = useRef<number | null>(null);
  const rfInstanceRef = useRef<ReactFlowInstance | null>(null);
  const isMovingRef = useRef<boolean>(false);
  const programmaticMoveRef = useRef<boolean>(false);
  const programmaticTimerRef = useRef<number | null>(null);
  const prevGalleryRef = useRef<boolean>(lensId === 'brober');
  const prevSchemaRef = useRef<boolean>(lensId === 'chartdb');
  const prevImpactRef = useRef<boolean>(lensId === 'doubleloop');
  const prevTensionRef = useRef<boolean>(lensId === 'ameliorate');
  const prevBookgramRef = useRef<boolean>(lensId === 'bookgram');
  const prevSchemaCompactRef = useRef<boolean>(cards.length > 30);
  const prevGroupByEpochRef = useRef<boolean>(false);

  const triggerProgrammaticFit = useCallback(
    (opts: { nodes?: Array<{ id: string }>; padding?: number; duration?: number; maxZoom?: number }) => {
      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      programmaticMoveRef.current = true;
      rfInstanceRef.current?.fitView(opts);
      const dur = (opts.duration ?? 380) + 180;
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticMoveRef.current = false;
        programmaticTimerRef.current = null;
      }, dur);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      if (schemaCopyTimerRef.current) {
        window.clearTimeout(schemaCopyTimerRef.current);
      }
    };
  }, []);

  // Centrado suave de cámara al saltar a un nodo desde Contraste o Ruta de lectura
  useEffect(() => {
    if (!focusNodeRequest?.id) return;
    const id = window.setTimeout(() => {
      triggerProgrammaticFit({
        nodes: [{ id: focusNodeRequest.id }],
        padding: 0.65,
        duration: 380,
        maxZoom: 1.15
      });
    }, 30);
    return () => window.clearTimeout(id);
  }, [focusNodeRequest, triggerProgrammaticFit]);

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
  const isSchema = lensId === 'chartdb';
  const isImpact = lensId === 'doubleloop';
  const isTension = lensId === 'ameliorate';
  const isBookgram = lensId === 'bookgram';
  const zoomLevel: 'far' | 'mid' | 'near' = zoom < 0.56 ? 'far' : zoom < 0.96 ? 'mid' : 'near';

  // Resetear estados específicos de lentes al cambiar de sala
  useEffect(() => {
    const autoCompact = cards.length > 30;
    setSchemaCompact(autoCompact);
    setSchemaOverrides({});
    setHingesOnly(false);
    setTensionFilter('all');
    setWorksAndSourcesOnly(false);
    prevSchemaCompactRef.current = autoCompact;
  }, [cards]);

  // Reencuadre suave al entrar o salir de Lecturas y fuentes (nunca al filtrar fuentes o seleccionar)
  useEffect(() => {
    if (prevBookgramRef.current !== isBookgram) {
      prevBookgramRef.current = isBookgram;
      setHoveredNodeId(null);
      if (!isBookgram) {
        setWorksAndSourcesOnly(false);
      } else {
        const id = window.setTimeout(() => {
          triggerProgrammaticFit({ padding: 0.14, duration: 380 });
        }, 40);
        return () => window.clearTimeout(id);
      }
    }
  }, [isBookgram, triggerProgrammaticFit]);

  // Reencuadre suave al entrar o salir de Tensiones y tesis (nunca al filtrar o seleccionar nodos)
  useEffect(() => {
    if (prevTensionRef.current !== isTension) {
      prevTensionRef.current = isTension;
      setHoveredNodeId(null);
      if (!isTension) {
        setTensionFilter('all');
      } else {
        const id = window.setTimeout(() => {
          triggerProgrammaticFit({ padding: 0.14, duration: 380 });
        }, 40);
        return () => window.clearTimeout(id);
      }
    }
  }, [isTension, triggerProgrammaticFit]);

  // Reencuadre suave al entrar o salir de Fuerzas e impacto (nunca al seleccionar nodos)
  useEffect(() => {
    if (prevImpactRef.current !== isImpact) {
      prevImpactRef.current = isImpact;
      setHoveredNodeId(null);
      if (!isImpact) {
        setHingesOnly(false);
      } else {
        const id = window.setTimeout(() => {
          triggerProgrammaticFit({ padding: 0.14, duration: 380 });
        }, 40);
        return () => window.clearTimeout(id);
      }
    }
  }, [isImpact, triggerProgrammaticFit]);

  // Reencuadre suave al entrar o salir de Esquema de atributos
  useEffect(() => {
    if (prevSchemaRef.current !== isSchema) {
      prevSchemaRef.current = isSchema;
      setHoveredNodeId(null);
      if (isBookgram) {
        const meta = bookgramData.nodeMeta.get(c.id) || {
          isPrimaryWork: false,
          citationCount: 0,
          topSource: null
        };
        const isSourceMatch = Boolean(activeSourceNodeSet && activeSourceNodeSet.has(c.id));
        const sourceDimmed = Boolean(activeSourceNodeSet && !isSourceMatch);
        const worksDimmed = Boolean(
          worksAndSourcesOnly && !meta.isPrimaryWork && meta.citationCount === 0
        );
        const neighDimmed = Boolean(
          !activeSourceNodeSet && bookgramNeighborhood && !bookgramNeighborhood.focused.has(c.id)
        );
        const bookgramDimmed = perspectiveDimmed || sourceDimmed || worksDimmed || neighDimmed;

        return {
          id: c.id,
          type: 'bookgramNode',
          position: pos,
          zIndex: selectedId === c.id ? 25 : isSourceMatch || meta.isPrimaryWork ? 14 : 5,
          data: {
            card: c,
            meta,
            isDimmed: bookgramDimmed,
            isSelected: selectedId === c.id,
            isSourceMatch,
            isLight
          }
        };
      }

      if (isTension) {
        const metric = tensionData.nodeMetrics.get(c.id) || {
          ruptures: 0,
          continuities: 0,
          resonances: 0,
          sourceCount: 0,
          dominant: 'neutral' as const
        };
        const filterDimmed = Boolean(tensionFilter !== 'all' && !tensionFilteredNodeIds.has(c.id));
        const neighDimmed = Boolean(tensionNeighborhood && !tensionNeighborhood.focused.has(c.id));
        const tensionDimmed = perspectiveDimmed || filterDimmed || neighDimmed;
        const tensionNeighbor = Boolean(
          tensionNeighborhood && c.id !== tensionActiveId && tensionNeighborhood.focused.has(c.id)
        );
        return {
          id: c.id,
          type: 'tensionNode',
          position: pos,
          zIndex: selectedId === c.id ? 25 : metric.ruptures > 0 ? 12 : 5,
          data: {
            card: c,
            metric,
            isDimmed: tensionDimmed,
            isSelected: selectedId === c.id,
            isNeighbor: tensionNeighbor,
            isLight
          }
        };
      }

      if (isImpact) {
        const metric = impactMetrics.get(c.id) || {
          inDegree: 0,
          outDegree: 0,
          totalDegree: 0,
          intensity: 0,
          tier: 'satellite' as const
        };
        let chainRole: ImpactChainRole = 'none';
        if (selectedId === c.id) {
          chainRole = 'selected';
        } else if (impactChain?.upstreamNodes.has(c.id)) {
          chainRole = 'upstream';
        } else if (impactChain?.downstreamNodes.has(c.id)) {
          chainRole = 'downstream';
        }
        const chainDimmed = Boolean(impactChain && chainRole === 'none');
        const hingeFilterDimmed = Boolean(hingesOnly && metric.tier !== 'hinge' && chainRole === 'none');
        const impactDimmed = perspectiveDimmed || chainDimmed || hingeFilterDimmed;

        return {
          id: c.id,
          type: 'impactNode',
          position: pos,
          zIndex: chainRole === 'selected' ? 30 : metric.tier === 'hinge' ? 15 : 5,
          data: {
            card: c,
            metric,
            chainRole,
            isDimmed: impactDimmed,
            isLight
          }
        };
      }

      if (isSchema) {
        const id = window.setTimeout(() => {
          triggerProgrammaticFit({ padding: 0.14, duration: 380 });
        }, 40);
        return () => window.clearTimeout(id);
      }
    }
  }, [isSchema, triggerProgrammaticFit]);

  // Reencuadre suave al alternar Compactar tablas / Expandir filas globalmente en Esquema de atributos
  useEffect(() => {
    if (!isSchema) return;
    if (prevSchemaCompactRef.current !== schemaCompact) {
      prevSchemaCompactRef.current = schemaCompact;
      const id = window.setTimeout(() => {
        triggerProgrammaticFit({ padding: 0.14, duration: 380 });
      }, 45);
      return () => window.clearTimeout(id);
    }
  }, [schemaCompact, isSchema, triggerProgrammaticFit]);

  const handleToggleSchemaNode = useCallback(
    (nodeId: string) => {
      setSchemaOverrides((prev) => {
        const current = prev[nodeId] ?? schemaCompact;
        return { ...prev, [nodeId]: !current };
      });
    },
    [schemaCompact]
  );

  const handleToggleSchemaCompactAll = useCallback(() => {
    setSchemaOverrides({});
    setSchemaCompact((v) => !v);
  }, []);

  // Reencuadre suave de cámara ÚNICAMENTE al entrar o salir de Galería visual (nunca al seleccionar/hover nodos)
  useEffect(() => {
    if (prevGalleryRef.current !== isGallery) {
      prevGalleryRef.current = isGallery;
      setHoveredNodeId(null);
      if (!isGallery) {
        setTourActive(false);
        setTourPlaying(false);
        setGroupByEpoch(false);
        prevGroupByEpochRef.current = false;
      } else {
        setGalleryHintVisible(true);
      }
      const id = window.setTimeout(() => {
        triggerProgrammaticFit({ padding: 0.14, duration: 380 });
      }, 40);
      return () => window.clearTimeout(id);
    }
  }, [isGallery, triggerProgrammaticFit]);

  // Auto-desvanecer la píldora de ayuda de Galería tras ~4.2 s para liberar las láminas superiores
  useEffect(() => {
    if (!isGallery) return;
    setGalleryHintVisible(true);
    const timer = window.setTimeout(() => {
      setGalleryHintVisible(false);
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [isGallery, cards]);

  // Reencuadre suave al alternar "Agrupar por época" en Galería
  useEffect(() => {
    if (!isGallery) return;
    if (prevGroupByEpochRef.current !== groupByEpoch) {
      prevGroupByEpochRef.current = groupByEpoch;
      const id = window.setTimeout(() => {
        triggerProgrammaticFit({ padding: 0.12, duration: 420 });
      }, 50);
      return () => window.clearTimeout(id);
    }
  }, [groupByEpoch, isGallery, triggerProgrammaticFit]);

  // Auto-desvanecer la píldora de Zoom semántico en Mapa causal base tras ~4.2 s para no pisar la tarjeta superior izquierda
  const isCausalBase = !isFlowsint && !isGallery && !isSchema && !isImpact && !isTension && !isBookgram;
  useEffect(() => {
    if (!isCausalBase) return;
    setCausalHintVisible(true);
    const timer = window.setTimeout(() => {
      setCausalHintVisible(false);
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [isCausalBase, cards]);

  // 1. Precalcular posiciones Dagre una sola vez por sala (layout estándar + modo denso >30 nodos + Galería)
  const layoutPositions = useMemo(() => {
    const isDense = cards.length > 30;
    const hasParallelTracks =
      cards.some((c) => c.track === 'america') && cards.some((c) => c.track === 'europa');
    const nodeW = isDense ? 276 : 268;
    const nodeH = isDense ? 176 : hasParallelTracks ? 148 : 156;
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({
      rankdir: 'LR',
      ranksep: isDense ? 148 : 124,
      nodesep: isDense ? 82 : hasParallelTracks ? 60 : 72,
      marginx: 32,
      marginy: 32
    });

    cards.forEach((c) => {
      g.setNode(c.id, { width: nodeW, height: nodeH });
    });
    edges.forEach((e) => {
      if (g.hasNode(e.source) && g.hasNode(e.target)) {
        g.setEdge(e.source, e.target);
      }
    });
    dagre.layout(g);

    const trackOffset: Record<string, number> = isDense
      ? { europa: 0, atlantico: 0, america: 0 }
      : { europa: -40, atlantico: 0, america: 70 };
    const positions = new Map<string, { x: number; y: number }>();
    cards.forEach((c) => {
      const pos = g.node(c.id) || { x: 0, y: 0 };
      positions.set(c.id, {
        x: pos.x - nodeW / 2,
        y: pos.y - nodeH / 2 + (trackOffset[c.track] || 0)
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

  // Layout curatorial por columnas de época ordenadas cronológicamente (cero cajas superpuestas)
  const epochGroupedLayout = useMemo(() => {
    const buckets = new Map<string, { label: string; minYear: number; items: AtlasCardNode[] }>();
    cards.forEach((c) => {
      const label = normalizeEpochGroup(c);
      const y = getCardSortYear(c);
      const existing = buckets.get(label);
      if (existing) {
        existing.items.push(c);
        if (y < existing.minYear) existing.minYear = y;
      } else {
        buckets.set(label, { label, minYear: y, items: [c] });
      }
    });

    const sortedGroups = Array.from(buckets.values()).sort((a, b) => {
      if (a.minYear !== b.minYear) return a.minYear - b.minYear;
      return a.label.localeCompare(b.label, 'es');
    });

    const CARD_W = 244;
    const CARD_H = 330;
    const GAP_X = 30;
    const GAP_Y = 34;
    const PAD_X = 28;
    const HEADER_H = 66;
    const PAD_BOTTOM = 28;
    const GROUP_GAP = 64;

    const positions = new Map<string, { x: number; y: number }>();
    const groupFrames: Array<{
      id: string;
      label: string;
      count: number;
      x: number;
      y: number;
      width: number;
      height: number;
    }> = [];

    let cursorX = 0;
    sortedGroups.forEach((grp, gIdx) => {
      const sortedItems = [...grp.items].sort((a, b) => {
        const ya = getCardSortYear(a);
        const yb = getCardSortYear(b);
        if (ya !== yb) return ya - yb;
        return a.title.localeCompare(b.title, 'es');
      });

      const subCols = sortedItems.length > 5 ? 2 : 1;
      const rows = Math.ceil(sortedItems.length / subCols);
      const frameW = PAD_X * 2 + subCols * CARD_W + (subCols - 1) * GAP_X;
      const frameH = HEADER_H + rows * CARD_H + Math.max(0, rows - 1) * GAP_Y + PAD_BOTTOM;

      groupFrames.push({
        id: `epoch-group-${gIdx}`,
        label: grp.label,
        count: sortedItems.length,
        x: cursorX,
        y: 0,
        width: frameW,
        height: frameH
      });

      sortedItems.forEach((item, idx) => {
        const col = idx % subCols;
        const row = Math.floor(idx / subCols);
        positions.set(item.id, {
          x: cursorX + PAD_X + col * (CARD_W + GAP_X),
          y: HEADER_H + row * (CARD_H + GAP_Y)
        });
      });

      cursorX += frameW + GROUP_GAP;
    });

    return { positions, groupFrames };
  }, [cards]);

  // Orden cronológico para la Visita Guiada de Galería
  const galleryTourOrder = useMemo(() => {
    return [...cards].sort((a, b) => {
      const ya = getCardSortYear(a);
      const yb = getCardSortYear(b);
      if (ya !== yb) return ya - yb;
      return a.title.localeCompare(b.title, 'es');
    });
  }, [cards]);

  const activeTourNode =
    isGallery && tourActive && galleryTourOrder.length > 0
      ? galleryTourOrder[tourIndex % galleryTourOrder.length]
      : null;

  const activeTourPrimaryLink = useMemo(() => {
    if (!activeTourNode) return null;
    const entityEdges = edges as AtlasEntityEdge[];
    const match = entityEdges.find(
      (e) => e.source === activeTourNode.id || e.target === activeTourNode.id
    );
    if (!match) return null;
    const otherId = match.source === activeTourNode.id ? match.target : match.source;
    const otherCard = cards.find((c) => c.id === otherId);
    const rel = truncateEdgeLabel(match.relationLabel || match.label || match.conectorMaestro || '', 36);
    if (!otherCard) return rel || null;
    return rel ? `${rel} · ${otherCard.title}` : otherCard.title;
  }, [activeTourNode, edges, cards]);

  // Centrar suavemente cada lámina al avanzar la Visita Guiada
  useEffect(() => {
    if (!activeTourNode) return;
    const timer = window.setTimeout(() => {
      triggerProgrammaticFit({
        nodes: [{ id: activeTourNode.id }],
        padding: 0.72,
        duration: 520,
        maxZoom: 1.12
      });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [activeTourNode, triggerProgrammaticFit]);

  // Avance automático cada 4.2 s mientras la Visita Guiada está en reproducción
  useEffect(() => {
    if (!isGallery || !tourActive || !tourPlaying || galleryTourOrder.length <= 1) return;
    const interval = window.setInterval(() => {
      setTourIndex((prev) => (prev + 1) % galleryTourOrder.length);
    }, 4200);
    return () => window.clearInterval(interval);
  }, [isGallery, tourActive, tourPlaying, galleryTourOrder.length]);

  // Atajos de teclado de Visita Guiada (Esc cierra, ←/→ navegan si no hay input/menú activo)
  useEffect(() => {
    if (!isGallery || !tourActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setTourActive(false);
        setTourPlaying(false);
        return;
      }
      if (target?.closest('[role="dialog"], [role="menu"]')) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setTourPlaying(false);
        setTourIndex((prev) => (prev + 1) % Math.max(1, galleryTourOrder.length));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setTourPlaying(false);
        setTourIndex((prev) => (prev - 1 + galleryTourOrder.length) % Math.max(1, galleryTourOrder.length));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isGallery, tourActive, galleryTourOrder.length]);

  // 2. Precalcular mapa de adyacencia + grados y layout dedicado para Esquema de atributos (ChartDB)
  const schemaDegrees = useMemo(
    () => computeInOutDegrees(cards as AtlasEntityNode[], edges as AtlasEntityEdge[]),
    [cards, edges]
  );

  const handleCopySchemaMarkdown = useCallback(async () => {
    const md = buildSchemaMarkdownTable(cards as AtlasEntityNode[], schemaDegrees, salaTitle);
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = md;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setSchemaCopied(true);
      if (schemaCopyTimerRef.current) window.clearTimeout(schemaCopyTimerRef.current);
      schemaCopyTimerRef.current = window.setTimeout(() => {
        setSchemaCopied(false);
        schemaCopyTimerRef.current = null;
      }, 2200);
    }
  }, [cards, schemaDegrees, salaTitle]);

  const schemaLayoutPositions = useMemo(
    () => computeSchemaLayout(cards as AtlasEntityNode[], edges as AtlasEntityEdge[], schemaCompact),
    [cards, edges, schemaCompact]
  );

  const impactMetrics = useMemo(
    () => computeImpactMetrics(cards as AtlasEntityNode[], edges as AtlasEntityEdge[]),
    [cards, edges]
  );

  const impactLayoutPositions = useMemo(
    () => computeImpactLayout(cards as AtlasEntityNode[], edges as AtlasEntityEdge[], impactMetrics),
    [cards, edges, impactMetrics]
  );

  const impactChain = useMemo(() => {
    if (!isImpact || !selectedId) return null;
    return computeCausalChain(selectedId, edges as AtlasEntityEdge[]);
  }, [isImpact, selectedId, edges]);

  const tensionData = useMemo(
    () => computeTensionMetrics(cards as AtlasEntityNode[], edges as AtlasEntityEdge[]),
    [cards, edges]
  );

  const tensionLayoutPositions = useMemo(
    () => computeTensionLayout(cards as AtlasEntityNode[], edges as AtlasEntityEdge[]),
    [cards, edges]
  );

  const bookgramData = useMemo(
    () => extractRoomBibliography(cards as AtlasEntityNode[], edges as AtlasEntityEdge[]),
    [cards, edges]
  );

  const bookgramLayoutPositions = useMemo(
    () => computeBookgramLayout(cards as AtlasEntityNode[], edges as AtlasEntityEdge[]),
    [cards, edges]
  );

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

    const galleryActiveId = isGallery ? activeTourNode?.id || hoveredNodeId || selectedId : null;
    const galleryNeighborhood = galleryActiveId
      ? getNeighborhood(galleryActiveId, adjacencyMap, 1)
      : null;

    const schemaActiveId = isSchema ? hoveredNodeId || selectedId : null;
    const schemaNeighborhood = schemaActiveId
      ? getNeighborhood(schemaActiveId, adjacencyMap, 1)
      : null;

    const tensionActiveId = isTension ? hoveredNodeId || selectedId : null;
    const tensionNeighborhood = tensionActiveId
      ? getNeighborhood(tensionActiveId, adjacencyMap, 1)
      : null;

    const tensionFilteredNodeIds = new Set<string>();
    if (isTension && tensionFilter !== 'all') {
      entityEdges.forEach((e, idx) => {
        if (tensionData.edgeFamilies[idx] === tensionFilter) {
          tensionFilteredNodeIds.add(e.source);
          tensionFilteredNodeIds.add(e.target);
        }
      });
    }

    const timeVisibleIds = new Set<string>();
    const facetVisibleIds = new Set<string>();
    entityCards.forEach((c) => {
      if (!isFlowsint || matchesTimeRange(c, timeRange, includeUndated)) {
        timeVisibleIds.add(c.id);
      }
      if (matchesFacetFilter(c, facetFilter)) {
        facetVisibleIds.add(c.id);
      }
    });

    const activeSourceEntry =
      isBookgram && activeSourceFilter
        ? bookgramData.entries.find((ent) => ent.key === activeSourceFilter) || null
        : null;
    const activeSourceNodeSet = activeSourceEntry ? new Set(activeSourceEntry.nodeIds) : null;
    const activeSourceEdgeSet = activeSourceEntry ? new Set(activeSourceEntry.edgeIndices) : null;

    const bookgramActiveId = isBookgram ? hoveredNodeId || selectedId : null;
    const bookgramNeighborhood = bookgramActiveId
      ? getNeighborhood(bookgramActiveId, adjacencyMap, 1)
      : null;

    const activePositions = isBookgram
      ? bookgramLayoutPositions
      : isTension
        ? tensionLayoutPositions
        : isImpact
          ? impactLayoutPositions
          : isSchema
            ? schemaLayoutPositions
            : isGallery
              ? groupByEpoch
                ? epochGroupedLayout.positions
                : galleryLayoutPositions
              : layoutPositions;

    const groupBgNodes: Node[] =
      isGallery && groupByEpoch
        ? epochGroupedLayout.groupFrames.map((f) => ({
            id: f.id,
            type: 'epochGroup',
            position: { x: f.x, y: f.y },
            selectable: false,
            draggable: false,
            focusable: false,
            zIndex: -1,
            data: {
              label: f.label,
              count: f.count,
              width: f.width,
              height: f.height,
              isLight
            }
          }))
        : [];

    const entityRfNodes: Node[] = entityCards.map((c) => {
      const pos = activePositions.get(c.id) || { x: 0, y: 0 };
      const perspectiveDimmed =
        (perspective !== 'todos' && !c.perspectives.includes(perspective)) ||
        !facetVisibleIds.has(c.id);
      const timeDimmed = isFlowsint && !timeVisibleIds.has(c.id);
      const focusDimmed = Boolean(neighborhood && !neighborhood.focused.has(c.id));
      const galleryDimmed = Boolean(galleryNeighborhood && !galleryNeighborhood.focused.has(c.id));
      const schemaDimmed = Boolean(schemaNeighborhood && !schemaNeighborhood.focused.has(c.id));
      const isDimmed = perspectiveDimmed || timeDimmed || focusDimmed || galleryDimmed || schemaDimmed;
      const isNeighbor = Boolean(
        (isFlowsint && neighborhood && c.id !== selectedId && neighborhood.focused.has(c.id)) ||
          (isGallery && galleryNeighborhood && c.id !== galleryActiveId && galleryNeighborhood.focused.has(c.id)) ||
          (isSchema && schemaNeighborhood && c.id !== schemaActiveId && schemaNeighborhood.focused.has(c.id))
      );

      if (isBookgram) {
        const meta = bookgramData.nodeMeta.get(c.id) || {
          isPrimaryWork: false,
          citationCount: 0,
          topSource: null
        };
        const isSourceMatch = Boolean(activeSourceNodeSet && activeSourceNodeSet.has(c.id));
        const sourceDimmed = Boolean(activeSourceNodeSet && !isSourceMatch);
        const worksDimmed = Boolean(
          worksAndSourcesOnly && !meta.isPrimaryWork && meta.citationCount === 0
        );
        const neighDimmed = Boolean(
          !activeSourceNodeSet && bookgramNeighborhood && !bookgramNeighborhood.focused.has(c.id)
        );
        const bookgramDimmed = perspectiveDimmed || sourceDimmed || worksDimmed || neighDimmed;

        return {
          id: c.id,
          type: 'bookgramNode',
          position: pos,
          zIndex: selectedId === c.id ? 25 : isSourceMatch || meta.isPrimaryWork ? 14 : 5,
          data: {
            card: c,
            meta,
            isDimmed: bookgramDimmed,
            isSelected: selectedId === c.id,
            isSourceMatch,
            isLight
          }
        };
      }

      if (isTension) {
        const metric = tensionData.nodeMetrics.get(c.id) || {
          ruptures: 0,
          continuities: 0,
          resonances: 0,
          sourceCount: 0,
          dominant: 'neutral' as const
        };
        const filterDimmed = Boolean(tensionFilter !== 'all' && !tensionFilteredNodeIds.has(c.id));
        const neighDimmed = Boolean(tensionNeighborhood && !tensionNeighborhood.focused.has(c.id));
        const tensionDimmed = perspectiveDimmed || filterDimmed || neighDimmed;
        const tensionNeighbor = Boolean(
          tensionNeighborhood && c.id !== tensionActiveId && tensionNeighborhood.focused.has(c.id)
        );
        return {
          id: c.id,
          type: 'tensionNode',
          position: pos,
          zIndex: selectedId === c.id ? 25 : metric.ruptures > 0 ? 12 : 5,
          data: {
            card: c,
            metric,
            isDimmed: tensionDimmed,
            isSelected: selectedId === c.id,
            isNeighbor: tensionNeighbor,
            isLight
          }
        };
      }

      if (isImpact) {
        const metric = impactMetrics.get(c.id) || {
          inDegree: 0,
          outDegree: 0,
          totalDegree: 0,
          intensity: 0,
          tier: 'satellite' as const
        };
        let chainRole: ImpactChainRole = 'none';
        if (selectedId === c.id) {
          chainRole = 'selected';
        } else if (impactChain?.upstreamNodes.has(c.id)) {
          chainRole = 'upstream';
        } else if (impactChain?.downstreamNodes.has(c.id)) {
          chainRole = 'downstream';
        }
        const chainDimmed = Boolean(impactChain && chainRole === 'none');
        const hingeFilterDimmed = Boolean(hingesOnly && metric.tier !== 'hinge' && chainRole === 'none');
        const impactDimmed = perspectiveDimmed || chainDimmed || hingeFilterDimmed;

        return {
          id: c.id,
          type: 'impactNode',
          position: pos,
          zIndex: chainRole === 'selected' ? 30 : metric.tier === 'hinge' ? 15 : 5,
          data: {
            card: c,
            metric,
            chainRole,
            isDimmed: impactDimmed,
            isLight
          }
        };
      }

      if (isSchema) {
        const isCollapsed = schemaOverrides[c.id] ?? schemaCompact;
        const isElevated = schemaCompact && !isCollapsed;
        return {
          id: c.id,
          type: 'schemaTable',
          position: pos,
          zIndex: isElevated ? 40 : selectedId === c.id ? 20 : 1,
          data: {
            card: c,
            degreeInfo: schemaDegrees.get(c.id) || { inCount: 0, outCount: 0 },
            isCollapsed,
            isElevated,
            isDimmed,
            isSelected: selectedId === c.id,
            isNeighbor,
            isLight,
            onToggleCollapse: handleToggleSchemaNode
          }
        };
      }

      if (isGallery) {
        return {
          id: c.id,
          type: 'galleryNode',
          position: pos,
          data: {
            card: c,
            zoomLevel,
            isDimmed,
            isSelected: selectedId === c.id || activeTourNode?.id === c.id,
            isNeighbor,
            isLight,
            forceColor: Boolean(activeTourNode && activeTourNode.id === c.id)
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
      const perspectiveDimmed =
        (perspective !== 'todos' && !e.perspectives.includes(perspective)) ||
        !facetVisibleIds.has(e.source) ||
        !facetVisibleIds.has(e.target);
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
      const schemaTouches = Boolean(
        schemaActiveId && (e.source === schemaActiveId || e.target === schemaActiveId)
      );
      const schemaDimmed = Boolean(isSchema && schemaActiveId && !schemaTouches);
      const isImpactUp = Boolean(isImpact && impactChain?.upstreamEdgeIndices.has(idx));
      const isImpactDown = Boolean(isImpact && impactChain?.downstreamEdgeIndices.has(idx));
      const isImpactInChain = isImpactUp || isImpactDown;
      const srcIsHinge = impactMetrics.get(e.source)?.tier === 'hinge';
      const tgtIsHinge = impactMetrics.get(e.target)?.tier === 'hinge';
      const isHingeBackbone = Boolean(isImpact && srcIsHinge && tgtIsHinge);
      const impactChainDimmed = Boolean(isImpact && impactChain && !isImpactInChain);
      const impactHingeDimmed = Boolean(isImpact && hingesOnly && !isHingeBackbone && !isImpactInChain);
      const tensionFamily = tensionData.edgeFamilies[idx] || 'continuity';
      const tensionFilterDimmed = Boolean(
        isTension && tensionFilter !== 'all' && tensionFamily !== tensionFilter
      );
      const tensionTouches = Boolean(
        tensionActiveId && (e.source === tensionActiveId || e.target === tensionActiveId)
      );
      const tensionFocusDimmed = Boolean(isTension && tensionActiveId && !tensionTouches);
      const bookgramSourceMatch = Boolean(activeSourceEdgeSet && activeSourceEdgeSet.has(idx));
      const bookgramSourceDimmed = Boolean(activeSourceEdgeSet && !bookgramSourceMatch);
      const bookgramTouches = Boolean(
        bookgramActiveId && (e.source === bookgramActiveId || e.target === bookgramActiveId)
      );
      const bookgramFocusDimmed = Boolean(
        isBookgram && !activeSourceEdgeSet && bookgramActiveId && !bookgramTouches
      );
      const bookgramWorksDimmed = Boolean(
        isBookgram &&
          worksAndSourcesOnly &&
          !bookgramSourceMatch &&
          !(
            bookgramData.nodeMeta.get(e.source)?.isPrimaryWork ||
            bookgramData.nodeMeta.get(e.target)?.isPrimaryWork ||
            Boolean(e.fuente && !/\[citar fuente\]/i.test(e.fuente))
          )
      );
      const isDimmed =
        perspectiveDimmed ||
        timeDimmed ||
        focusDimmed ||
        galleryDimmed ||
        schemaDimmed ||
        impactChainDimmed ||
        impactHingeDimmed ||
        tensionFilterDimmed ||
        tensionFocusDimmed ||
        bookgramSourceDimmed ||
        bookgramFocusDimmed ||
        bookgramWorksDimmed;

      const edgeId = `e-${idx}-${e.source}-${e.target}`;
      const isEdgeActive = hoveredEdgeId === edgeId || selectedEdgeId === edgeId;
      const fullEdgeText = e.relationLabel || e.label || e.conectorMaestro || '';
      const shortEdgeText = truncateEdgeLabel(fullEdgeText, 28);
      const showLabel = isBookgram
        ? Boolean(isEdgeActive || bookgramSourceMatch || (bookgramTouches && !bookgramSourceDimmed))
        : isTension
          ? Boolean(
              isEdgeActive ||
                (tensionTouches && !tensionFilterDimmed) ||
                (tensionFilter !== 'all' && !tensionFilterDimmed && !tensionActiveId)
            )
          : isImpact
            ? Boolean((isImpactInChain && !perspectiveDimmed) || isEdgeActive)
            : isSchema
              ? Boolean((schemaTouches && !perspectiveDimmed) || isEdgeActive)
              : isGallery
                ? Boolean((galleryTouches && !perspectiveDimmed) || isEdgeActive)
                : isFlowsint
                  ? Boolean((neighborhood && focusTouches && !isDimmed) || isEdgeActive)
                  : zoomLevel !== 'far' || isEdgeActive;

      const accentStroke = isLight ? '#4A6FA5' : '#8BB4E0';
      const sageStroke = isLight ? '#2C6248' : '#8BC9A3';
      const terracottaStroke = isLight ? '#9E4742' : '#E0918B';
      const lavenderStroke = isLight ? '#573E7C' : '#C2A4EB';
      const defaultStroke = isLight ? 'rgba(74,111,165,0.54)' : 'rgba(139,180,224,0.52)';
      const galleryIdleStroke = isLight ? 'rgba(74,111,165,0.22)' : 'rgba(139,180,224,0.18)';
      const schemaIdleStroke = isLight ? 'rgba(74,111,165,0.34)' : 'rgba(139,180,224,0.28)';
      const impactHingeStroke = isLight ? 'rgba(118,79,37,0.58)' : 'rgba(227,196,154,0.54)';
      const dimStroke = isLight ? 'rgba(68,60,48,0.16)' : 'rgba(230,228,222,0.14)';
      const labelBg = isLight ? '#FAF7F0' : '#24262C';
      const isHighlighted =
        isEdgeActive ||
        (isFlowsint && focusTouches) ||
        (isGallery && galleryTouches) ||
        (isSchema && schemaTouches) ||
        isImpactInChain ||
        (isTension && (tensionTouches || (tensionFilter !== 'all' && !tensionFilterDimmed))) ||
        (isBookgram && (bookgramSourceMatch || bookgramTouches));

      const tensionFamilyStroke =
        tensionFamily === 'rupture'
          ? terracottaStroke
          : tensionFamily === 'resonance'
            ? lavenderStroke
            : accentStroke;

      const activeImpactStroke = isImpactDown && !isImpactUp ? sageStroke : accentStroke;
      const resolvedStroke = isDimmed
        ? dimStroke
        : isTension
          ? tensionFamilyStroke
          : isImpact && isImpactInChain
            ? activeImpactStroke
            : isHighlighted
              ? accentStroke
              : isHingeBackbone
                ? impactHingeStroke
                : isSchema || isImpact || isBookgram
                  ? schemaIdleStroke
                  : isGallery
                    ? galleryIdleStroke
                    : defaultStroke;

      const resolvedStrokeWidth = isDimmed
        ? 0.9
        : isEdgeActive
          ? 2.6
          : isTension
            ? tensionFamily === 'rupture'
              ? isHighlighted
                ? 2.5
                : 2.0
              : isHighlighted
                ? 2.2
                : 1.5
            : isImpactInChain || bookgramSourceMatch
              ? 2.4
              : isHingeBackbone
                ? 2.1
                : isHighlighted
                  ? 2.0
                  : isGallery || isSchema || isImpact || isBookgram
                    ? 1.2
                    : 1.6;

      const resolvedDash = isTension
        ? tensionFamily === 'rupture'
          ? '6 4'
          : tensionFamily === 'resonance'
            ? '2 4'
            : undefined
        : undefined;

      const labelFill = isTension
        ? isDimmed
          ? (isLight ? '#999184' : '#6C707A')
          : tensionFamilyStroke
        : isImpact && isImpactInChain
          ? activeImpactStroke
          : isHighlighted
            ? accentStroke
            : isDimmed
              ? (isLight ? '#999184' : '#6C707A')
              : (isLight ? '#2F2C27' : '#E6E4DE');

      const impactDir = isImpact ? normalizeCausalEdgeDirection(e) : null;

      return {
        id: edgeId,
        source: impactDir ? impactDir.source : e.source,
        target: impactDir ? impactDir.target : e.target,
        type: isSchema ? 'smoothstep' : isGallery || isImpact || isTension || isBookgram ? 'default' : undefined,
        label: showLabel ? shortEdgeText : undefined,
        data: {
          fullLabel: fullEdgeText,
          conector: e.conectorMaestro || '',
          fuente: e.fuente || '',
          nota: e.notaBreve || ''
        },
        animated:
          !isFlowsint &&
          !isGallery &&
          !isSchema &&
          !isImpact &&
          !isTension &&
          !isBookgram &&
          !isDimmed &&
          perspective !== 'todos',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isDimmed ? (isLight ? '#CBD5E1' : '#3C4043') : resolvedStroke,
          width: (isGallery || isSchema || isImpact || isBookgram) && !isHighlighted && !isHingeBackbone ? 11 : 15,
          height: (isGallery || isSchema || isImpact || isBookgram) && !isHighlighted && !isHingeBackbone ? 11 : 15
        },
        style: {
          stroke: resolvedStroke,
          strokeWidth: resolvedStrokeWidth,
          strokeDasharray: resolvedDash,
          opacity: isDimmed ? (isGallery || isSchema || isImpact || isTension || isBookgram ? 0.14 : 0.2) : 1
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

    return { flowNodes: [...groupBgNodes, ...entityRfNodes], flowEdges: rfEdges };
  }, [
    cards,
    edges,
    layoutPositions,
    galleryLayoutPositions,
    schemaLayoutPositions,
    schemaDegrees,
    schemaCompact,
    schemaOverrides,
    handleToggleSchemaNode,
    impactLayoutPositions,
    impactMetrics,
    impactChain,
    hingesOnly,
    tensionLayoutPositions,
    tensionData,
    tensionFilter,
    bookgramLayoutPositions,
    bookgramData,
    worksAndSourcesOnly,
    activeSourceFilter,
    epochGroupedLayout,
    groupByEpoch,
    activeTourNode,
    adjacencyMap,
    perspective,
    facetFilter,
    selectedId,
    hoveredNodeId,
    zoomLevel,
    isFlowsint,
    isGallery,
    isSchema,
    isImpact,
    isTension,
    isBookgram,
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
    // Pausa inteligente: si el usuario arrastra o hace zoom manual durante el recorrido, pausar reproducción automática
    if (!programmaticMoveRef.current) {
      setTourPlaying(false);
    }
  }, []);

  const handleMoveEnd = useCallback((_: unknown, vp: Viewport) => {
    isMovingRef.current = false;
    setZoom(vp.zoom);
  }, []);

  const handleStartTour = useCallback(() => {
    if (galleryTourOrder.length === 0) return;
    setGalleryHintVisible(false);
    setTourIndex(0);
    setTourActive(true);
    setTourPlaying(true);
  }, [galleryTourOrder.length]);

  const handleFrameImpactChain = useCallback(() => {
    if (!isImpact || !selectedId || !impactChain) return;
    const chainIds = Array.from(
      new Set<string>([
        selectedId,
        ...Array.from(impactChain.upstreamNodes),
        ...Array.from(impactChain.downstreamNodes)
      ])
    ).map((id) => ({ id }));
    triggerProgrammaticFit({
      nodes: chainIds,
      padding: 0.16,
      maxZoom: 1.12,
      duration: 420
    });
  }, [isImpact, selectedId, impactChain, triggerProgrammaticFit]);

  const handleNodeDoubleClick = useCallback(
    (_: unknown, node: Node) => {
      if (!isGallery || node.type === 'epochGroup') return;
      const card = (node.data as { card?: AtlasCardNode })?.card;
      if (!card) return;
      setTourPlaying(false);
      setTourActive(false);
      onSelectCard(card);
      const neighbors = Array.from(adjacencyMap.get(node.id) || []);
      const focusIds = [node.id, ...neighbors].map((id) => ({ id }));
      triggerProgrammaticFit({
        nodes: focusIds,
        padding: 0.25,
        duration: 450,
        maxZoom: 1.15
      });
    },
    [isGallery, onSelectCard, adjacencyMap, triggerProgrammaticFit]
  );

  return (
    <div className="relative w-full h-full bg-[var(--atlas-bg)] font-['Plus_Jakarta_Sans',sans-serif] transition-colors duration-200">
      {/* Indicador discreto de Zoom Semántico o Modo Forense / Esquema / Fuerzas / Tensiones / Lecturas */}
      {!cleanCanvas && (!isGallery || galleryHintVisible) && (!isCausalBase || causalHintVisible) && (
        <div
          className={`absolute top-16 left-16 z-10 flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--atlas-surface-glass)] border border-[color:var(--atlas-border)] text-[11px] text-[var(--atlas-muted)] backdrop-blur-md transition-opacity duration-500 ${
            isGallery || isSchema || isImpact || isTension || isBookgram || isCausalBase
              ? 'pointer-events-auto'
              : 'pointer-events-none'
          }`}
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--atlas-accent)] shrink-0"></span>
          {isBookgram ? (
            <>
              <span className="text-[var(--atlas-accent)] font-medium">Lecturas y fuentes:</span>
              <button
                type="button"
                onClick={() => setWorksAndSourcesOnly((v) => !v)}
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-medium cursor-pointer transition-colors ${
                  worksAndSourcesOnly
                    ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] font-semibold'
                    : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
                }`}
              >
                Solo obras y fuentes
              </button>
              <button
                type="button"
                onClick={() => onOpenBibliography?.()}
                className="px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[color:var(--atlas-accent-border)] hover:opacity-90 cursor-pointer transition-opacity"
              >
                Bibliografía de la sala ({bookgramData.entries.length})
              </button>
              {activeSourceFilter && (
                <button
                  type="button"
                  onClick={() => onClearSourceFilter?.()}
                  className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--atlas-sand-soft)] text-[var(--atlas-sand)] border border-[color:var(--atlas-border)] hover:opacity-90 cursor-pointer transition-opacity"
                  title="Quitar filtro de fuente"
                >
                  × Limpiar filtro de fuente
                </button>
              )}
            </>
          ) : isTension ? (
            <>
              <span className="text-[var(--atlas-accent)] font-medium">Tensiones y tesis:</span>
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'rupture', label: `Solo rupturas (${tensionData.familyCounts.rupture})` },
                    { id: 'continuity', label: `Solo continuidades (${tensionData.familyCounts.continuity})` },
                    { id: 'resonance', label: `Solo resonancias (${tensionData.familyCounts.resonance})` }
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTensionFilter(opt.id)}
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-medium cursor-pointer transition-colors ${
                      tensionFilter === opt.id
                        ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] font-semibold'
                        : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="hidden lg:inline-flex items-center gap-2 pl-2 border-l border-[color:var(--atlas-border)] font-inter text-[10px]">
                <span className="text-[var(--atlas-terracotta)] font-semibold">- - Ruptura</span>
                <span className="text-[var(--atlas-accent)] font-semibold">— Continuidad</span>
                <span className="text-[var(--atlas-lavender)] font-semibold">··· Resonancia</span>
              </span>
              {selectedId && (
                <button
                  type="button"
                  onClick={() => onOpenContrast?.()}
                  className="ml-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--atlas-terracotta-soft)] text-[var(--atlas-terracotta)] border border-[color:var(--atlas-border)] hover:opacity-90 cursor-pointer transition-opacity"
                >
                  Ver contraste
                </button>
              )}
            </>
          ) : isImpact ? (
            <>
              <span className="text-[var(--atlas-accent)] font-medium">Fuerzas e impacto:</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setHingesOnly(false)}
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-medium cursor-pointer transition-colors ${
                    !hingesOnly
                      ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] font-semibold'
                      : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
                  }`}
                >
                  Cadena completa
                </button>
                <button
                  type="button"
                  onClick={() => setHingesOnly(true)}
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-medium cursor-pointer transition-colors ${
                    hingesOnly
                      ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] font-semibold'
                      : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
                  }`}
                >
                  Solo hitos bisagra
                </button>
              </div>
              {selectedId && (
                <>
                  <button
                    type="button"
                    onClick={handleFrameImpactChain}
                    className="px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[color:var(--atlas-accent-border)] hover:opacity-90 cursor-pointer transition-opacity"
                    title="Encuadrar únicamente la cadena causal de este nodo"
                  >
                    Encuadrar cadena
                  </button>
                  <span className="hidden md:inline-flex items-center gap-1.5 pl-2 border-l border-[color:var(--atlas-border)] font-inter text-[10px]">
                    <span className="text-[var(--atlas-accent)] font-semibold">← Antecedentes</span>
                    <span>·</span>
                    <span className="text-[var(--atlas-sage)] font-semibold">Efectos →</span>
                  </span>
                </>
              )}
            </>
          ) : isSchema ? (
            <>
              <span className="text-[var(--atlas-accent)] font-medium">Esquema de atributos:</span>
              <span className="hidden sm:inline">Atributos estructurados y vínculos ortogonales</span>
              <button
                type="button"
                onClick={handleToggleSchemaCompactAll}
                className="ml-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[color:var(--atlas-accent-border)] hover:opacity-90 cursor-pointer transition-opacity"
              >
                {schemaCompact ? 'Expandir filas' : 'Compactar tablas'}
              </button>
              <button
                type="button"
                onClick={handleCopySchemaMarkdown}
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-medium border cursor-pointer transition-colors ${
                  schemaCopied
                    ? 'bg-[var(--atlas-sage-soft)] text-[var(--atlas-sage)] border-[color:var(--atlas-sage)] font-semibold'
                    : 'bg-transparent text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
                }`}
                title="Copiar tabla de atributos en formato Markdown"
              >
                {schemaCopied ? 'Copiado ✓' : 'Copiar esquema'}
              </button>
            </>
          ) : isGallery ? (
            <>
              <span className="text-[var(--atlas-accent)] font-medium">Galería visual:</span>
              <span>Pasá el cursor para ver vínculos · doble clic: mesa de luz</span>
              <button
                type="button"
                onClick={() => setGalleryHintVisible(false)}
                className="ml-1 px-1.5 py-0.5 rounded-full text-[11px] text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] cursor-pointer transition-colors"
                title="Ocultar aviso"
                aria-label="Ocultar aviso"
              >
                ×
              </button>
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
              <button
                type="button"
                onClick={() => setCausalHintVisible(false)}
                className="ml-1 px-1.5 py-0.5 rounded-full text-[11px] text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] cursor-pointer transition-colors"
                title="Ocultar aviso"
                aria-label="Ocultar aviso"
              >
                ×
              </button>
            </>
          )}
        </div>
      )}

      {/* Píldora flotante "Seguir el rastro" */}
      {!cleanCanvas && isFlowsint && selectedId && (
        <div
          className="absolute top-16 right-4 z-20 flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--atlas-surface-glass)] border border-[color:var(--atlas-accent-border)] backdrop-blur-md"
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
              onClick={() => {
                setTraceDepth(opt.id);
                onTraceDepthChange?.(opt.id);
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                traceDepth === opt.id
                  ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] font-semibold'
                  : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onOpenTraceSynthesis?.(traceDepth)}
            className="ml-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border border-[color:var(--atlas-accent-border)] hover:opacity-90 cursor-pointer transition-opacity"
          >
            Ver síntesis
          </button>
        </div>
      )}

      {/* Tarjeta discreta con el texto completo de la arista en hover / selección */}
      {activeEdgeDetail && (
        <div
          className="pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 z-20 max-w-lg px-4 py-2.5 rounded-2xl bg-[var(--atlas-surface-glass)] border border-[color:var(--atlas-accent-border)] backdrop-blur-xl text-xs space-y-1"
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

      {/* Barra curatorial inferior de Galería visual (Visita Guiada + Agrupar por época) */}
      {!cleanCanvas && isGallery && (
        <div
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--atlas-surface-glass)] border border-[color:var(--atlas-border)] backdrop-blur-xl max-w-[92vw]"
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          {!tourActive ? (
            <>
              <button
                type="button"
                onClick={handleStartTour}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] hover:opacity-90 cursor-pointer transition-opacity"
              >
                <span>▶</span>
                <span>Recorrer sala</span>
              </button>
              <button
                type="button"
                onClick={() => setGroupByEpoch((v) => !v)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                  groupByEpoch
                    ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)]'
                    : 'bg-transparent text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
                }`}
              >
                <span>{groupByEpoch ? '✓ Agrupado por época' : 'Agrupar por época'}</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-1.5 px-1">
              <button
                type="button"
                onClick={() => {
                  setTourPlaying(false);
                  setTourIndex(
                    (prev) => (prev - 1 + galleryTourOrder.length) % Math.max(1, galleryTourOrder.length)
                  );
                }}
                className="px-2.5 py-1 rounded-full text-[11px] text-[var(--atlas-text)] hover:bg-[var(--atlas-surface-hover)] cursor-pointer transition-colors"
                title="Lámina anterior (←)"
              >
                ‹ Anterior
              </button>
              <button
                type="button"
                onClick={() => setTourPlaying((p) => !p)}
                className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] hover:opacity-90 cursor-pointer transition-opacity"
              >
                {tourPlaying ? '❚❚ Pausa' : '▶ Seguir'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTourPlaying(false);
                  setTourIndex((prev) => (prev + 1) % Math.max(1, galleryTourOrder.length));
                }}
                className="px-2.5 py-1 rounded-full text-[11px] text-[var(--atlas-text)] hover:bg-[var(--atlas-surface-hover)] cursor-pointer transition-colors"
                title="Siguiente lámina (→)"
              >
                Siguiente ›
              </button>

              {activeTourNode && (
                <button
                  type="button"
                  onClick={() => {
                    setTourPlaying(false);
                    onSelectCard(activeTourNode);
                  }}
                  className="hidden sm:flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-full border-l border-[color:var(--atlas-border)] text-left hover:bg-[var(--atlas-surface-hover)] cursor-pointer transition-colors max-w-[300px]"
                  title="Abrir expediente de esta lámina"
                >
                  <span className="font-inter text-[10px] font-semibold text-[var(--atlas-accent)] shrink-0">
                    {tourIndex + 1}/{galleryTourOrder.length}
                  </span>
                  <span className="text-[11.5px] font-['Gloock',serif] text-[var(--atlas-text-strong)] truncate">
                    {activeTourNode.title}
                  </span>
                  {activeTourPrimaryLink && (
                    <span className="font-inter text-[10px] text-[var(--atlas-muted)] truncate hidden md:inline">
                      · {activeTourPrimaryLink}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setTourActive(false);
                  setTourPlaying(false);
                }}
                className="px-2 py-1 rounded-full text-[11px] text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)] cursor-pointer transition-colors"
                title="Cerrar visita guiada (Esc)"
                aria-label="Cerrar visita guiada"
              >
                ✕
              </button>
            </div>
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
              ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)]'
              : 'bg-[var(--atlas-surface-glass)] text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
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
          if (node.type === 'epochGroup') return;
          if ((isGallery || isSchema || isTension || isBookgram) && !isMovingRef.current) {
            setHoveredNodeId(node.id);
          }
        }}
        onNodeMouseLeave={() => {
          if ((isGallery || isSchema || isTension || isBookgram) && !isMovingRef.current) {
            setHoveredNodeId(null);
          }
        }}
        onNodeClick={(_, node) => {
          if (node.type === 'epochGroup') return;
          setSelectedEdgeId(null);
          setTourPlaying(false);
          const card = (node.data as { card?: AtlasCardNode })?.card;
          if (card) onSelectCard(card);
        }}
        onNodeDoubleClick={handleNodeDoubleClick}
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
          if (isFlowsint || isGallery || isSchema || isImpact || isTension || isBookgram) {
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
              if (n.type === 'epochGroup') return 'transparent';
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
