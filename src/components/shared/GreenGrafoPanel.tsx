import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type Viewport
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from '@dagrejs/dagre';

// Reutilización directa de los renderers y métricas puras de atlas. (cero duplicación, cero cambios en Historia)
import { FlowsintNode } from '../atlas/lenses/FlowsintNode';
import { GalleryNode } from '../atlas/lenses/GalleryNode';
import { SchemaTableNode } from '../atlas/lenses/SchemaTableNode';
import { computeInOutDegrees } from '../atlas/lenses/schemaLayout';
import { ImpactNode } from '../atlas/lenses/ImpactNode';
import { computeImpactMetrics } from '../atlas/lenses/impactLayout';
import { TensionNode } from '../atlas/lenses/TensionNode';
import type { TensionNodeMetric } from '../atlas/lenses/tensionLayout';
import { BookgramNode } from '../atlas/lenses/BookgramNode';
import type { BookgramNodeMeta } from '../atlas/lenses/bookgramLayout';

import {
  GREEN_CATEGORY_LABELS,
  GREEN_LENSES,
  GREEN_QUICK_VIEWS,
  GREEN_VIBE_LABELS,
  adaptGreenToAtlasGraph,
  buildGreenDossierPublicUrl,
  getGreenEdgeDisplayLabel,
  getGreenBiomePresentation,
  getGreenNodeDisplayLabels,
  resolveGreenMediaUrl,
  slugifyGreen,
  type GreenAuditSummary,
  type GreenDossierRow,
  type GreenEdgeRow,
  type GreenLensId,
  type GreenNodeRow,
  type GreenQuickViewId
} from '../../lib/greenAtlasLensAdapter';
import { GreenDossierPreviewDrawer } from './GreenDossierPreviewDrawer';

interface GreenFlowNodeData extends Record<string, unknown> {
  row: GreenNodeRow;
  degree: number;
  selected: boolean;
  dimmed: boolean;
  zoomLevel: 'far' | 'mid' | 'near';
}

type StatusFilter = 'todos' | 'verde' | 'amarillo' | 'aislados';
type ReliefFilter = 'todos' | 'bajo' | 'medio' | 'alto' | 'sin_cota';

function getReliefBucket(elevationM: number | null | undefined): Exclude<ReliefFilter, 'todos'> {
  if (elevationM === null || elevationM === undefined || Number.isNaN(Number(elevationM))) {
    return 'sin_cota';
  }
  const elev = Number(elevationM);
  if (elev < 300) return 'bajo';
  if (elev <= 1500) return 'medio';
  return 'alto';
}

const GreenBaseNode: React.FC<NodeProps> = ({ data }) => {
  const { row, degree, selected, dimmed, zoomLevel } = data as GreenFlowNodeData;
  const isYellow = row.publish_state === 'amarillo';
  const labels = getGreenNodeDisplayLabels(row);

  return (
    <div
      className={`rounded-xl border-2 px-3 py-2.5 text-left transition-all duration-150 shadow-xs ${
        dimmed ? 'opacity-35' : 'opacity-100'
      } ${
        isYellow
          ? selected
            ? 'bg-[var(--yellow-surface)] border-[color:var(--yellow-text)] shadow-md'
            : 'bg-[var(--yellow-surface)] border-[color:var(--yellow-border)] hover:border-[color:var(--yellow-text)]'
          : selected
            ? 'bg-[var(--green-surface)] border-[color:var(--green-accent)] shadow-md'
            : 'bg-[var(--cabina-surface)] border-[color:var(--green-border)] hover:border-[color:var(--green-accent)]'
      }`}
      style={{ width: zoomLevel === 'near' ? 268 : 244 }}
    >
      <Handle type="target" position={Position.Left} className="!w-2 !h-2 !bg-[var(--green-dot)] !border-none" />

      <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider">
        <span
          className={
            isYellow
              ? 'text-[var(--yellow-text)] font-semibold truncate'
              : 'text-[var(--green-text)] font-semibold truncate'
          }
        >
          {labels.hookLabel}
        </span>
        <span
          className={`inline-block h-2 w-2 shrink-0 rounded-full ${
            isYellow ? 'bg-[var(--yellow-dot)]' : 'bg-[var(--green-dot)]'
          }`}
        />
      </div>

      <div className="mt-1 text-[13px] font-['Gloock',serif] leading-snug text-[var(--cabina-text)] line-clamp-2">
        {row.title_es}
      </div>

      {zoomLevel === 'near' && row.summary_es && (
        <p className="mt-1 text-[11px] leading-snug text-[var(--cabina-text-secondary)] line-clamp-2">
          {row.summary_es}
        </p>
      )}

      <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-[var(--cabina-text-muted)]">
        <span className="truncate">{labels.taxonomySubtitle}</span>
        <span className="shrink-0 tabular-nums text-[var(--cabina-text-secondary)]">
          {row.elevation_m !== null && row.elevation_m !== undefined ? `${Math.round(row.elevation_m)} m` : '—'} ·{' '}
          {degree}v
        </span>
      </div>

      <Handle type="source" position={Position.Right} className="!w-2 !h-2 !bg-[var(--green-dot)] !border-none" />
    </div>
  );
};

// Registro unificado de tipos de nodo: base Green + los 6 lentes reciclados de atlas.
const NODE_TYPES = {
  greenNode: GreenBaseNode,
  flowsintNode: FlowsintNode,
  galleryNode: GalleryNode,
  schemaNode: SchemaTableNode,
  impactNode: ImpactNode,
  tensionNode: TensionNode,
  bookgramNode: BookgramNode
};

function getNodeSizeForLens(lensId: GreenLensId): { w: number; h: number } {
  switch (lensId) {
    case 'brober':
      return { w: 246, h: 332 };
    case 'chartdb':
      return { w: 268, h: 210 };
    case 'bookgram':
      return { w: 256, h: 230 };
    case 'ameliorate':
      return { w: 258, h: 162 };
    case 'doubleloop':
      return { w: 256, h: 138 };
    case 'flowsint':
      return { w: 246, h: 126 };
    default:
      return { w: 252, h: 98 };
  }
}

function computePositions(
  rows: GreenNodeRow[],
  visibleEdges: GreenEdgeRow[],
  lensId: GreenLensId,
  quickView: GreenQuickViewId,
  groupByBiome: boolean
): Map<string, { x: number; y: number }> {
  const { w: nodeW, h: nodeH } = getNodeSizeForLens(lensId);
  const positions = new Map<string, { x: number; y: number }>();

  // 1. Agrupar por bioma (toggle inferior) o Estatus (vista rápida) o Territorio (vista rápida)
  if (groupByBiome || quickView === 'estatus' || quickView === 'territorio') {
    const groups = new Map<string, GreenNodeRow[]>();
    const allSameCountry = new Set(rows.map((r) => r.country_es)).size <= 1;

    if (quickView === 'territorio' && !groupByBiome && allSameCountry) {
      // Posición relativa por lat/lng dentro del mismo país (evitando solapamientos en grilla ordenada)
      const validGeo = rows.filter((r) => Number(r.lat) !== 0 || Number(r.lng) !== 0);
      if (validGeo.length >= 2) {
        const lats = validGeo.map((r) => Number(r.lat));
        const lngs = validGeo.map((r) => Number(r.lng));
        const minLat = Math.min(...lats);
        const maxLat = Math.max(...lats);
        const minLng = Math.min(...lngs);
        const maxLng = Math.max(...lngs);
        const spanLat = Math.max(1, maxLat - minLat);
        const spanLng = Math.max(1, maxLng - minLng);
        const cols = Math.max(3, Math.ceil(Math.sqrt(rows.length)));
        const widthPx = cols * (nodeW + 90);
        const heightPx = Math.ceil(rows.length / cols) * (nodeH + 75);

        rows.forEach((r, idx) => {
          const hasGeo = Number(r.lat) !== 0 || Number(r.lng) !== 0;
          if (hasGeo) {
            const nx = (Number(r.lng) - minLng) / spanLng;
            const ny = 1 - (Number(r.lat) - minLat) / spanLat;
            positions.set(r.id, {
              x: 40 + nx * widthPx + (idx % 3) * 18,
              y: 40 + ny * heightPx + (idx % 2) * 16
            });
          } else {
            positions.set(r.id, { x: 40 + (idx % cols) * (nodeW + 44), y: heightPx + 140 });
          }
        });
        return positions;
      }
    }

    for (const r of rows) {
      let key = r.biome_id || 'sin-bioma';
      if (!groupByBiome && quickView === 'estatus') {
        key =
          r.publish_state === 'amarillo'
            ? 'Zona Amarilla'
            : r.unesco_id
              ? 'UNESCO · Verde'
              : GREEN_CATEGORY_LABELS[r.category] || r.category;
      } else if (!groupByBiome && quickView === 'territorio') {
        key = allSameCountry ? r.biome_id || r.continent : `${r.continent} · ${r.country_es}`;
      }
      const list = groups.get(key) || [];
      list.push(r);
      groups.set(key, list);
    }

    const sortedKeys = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'es'));
    let curX = 36;
    const colGap = 72;
    const rowGap = 36;
    for (const k of sortedKeys) {
      const items = groups.get(k) || [];
      items.forEach((item, idx) => {
        positions.set(item.id, { x: curX, y: 40 + idx * (nodeH + rowGap) });
      });
      curX += nodeW + colGap;
    }
    return positions;
  }

  // 2. Layout horizontal Dagre (LR) con espaciado generoso
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    nodesep: lensId === 'brober' ? 62 : 52,
    ranksep: lensId === 'brober' ? 168 : 148,
    marginx: 36,
    marginy: 36
  });

  for (const r of rows) g.setNode(r.id, { width: nodeW, height: nodeH });
  for (const e of visibleEdges) {
    if (g.hasNode(e.source_id) && g.hasNode(e.target_id)) {
      g.setEdge(e.source_id, e.target_id);
    }
  }
  dagre.layout(g);

  const connectedIds = new Set<string>();
  for (const e of visibleEdges) {
    connectedIds.add(e.source_id);
    connectedIds.add(e.target_id);
  }

  let maxConnectedY = 0;
  for (const id of connectedIds) {
    const pos = g.node(id);
    if (pos && pos.y + nodeH / 2 > maxConnectedY) maxConnectedY = pos.y + nodeH / 2;
  }

  const isolatedRows = rows.filter((r) => !connectedIds.has(r.id));
  const isolatedCols = Math.max(3, Math.ceil(Math.sqrt(Math.max(1, isolatedRows.length))));
  const isolatedStartY = connectedIds.size > 0 ? maxConnectedY + 120 : 40;

  rows.forEach((row) => {
    if (connectedIds.has(row.id)) {
      const pos = g.node(row.id);
      positions.set(row.id, { x: (pos?.x || 0) - nodeW / 2, y: (pos?.y || 0) - nodeH / 2 });
    } else {
      const idx = isolatedRows.findIndex((ir) => ir.id === row.id);
      const col = idx % isolatedCols;
      const rIdx = Math.floor(idx / isolatedCols);
      positions.set(row.id, {
        x: 36 + col * (nodeW + 52),
        y: isolatedStartY + rIdx * (nodeH + 40)
      });
    }
  });

  return positions;
}

const GreenGrafoInner: React.FC = () => {
  const { fitView, setCenter } = useReactFlow();

  const [themeMode, setThemeMode] = useState<string>(() =>
    typeof document !== 'undefined' ? document.documentElement.getAttribute('data-grafo-theme') || 'cozy' : 'cozy'
  );
  const [nodes, setNodes] = useState<GreenNodeRow[]>([]);
  const [edges, setEdges] = useState<GreenEdgeRow[]>([]);
  const [dossiers, setDossiers] = useState<GreenDossierRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 5 vistas rápidas + 8 lentes de lectura + 3 controles inferiores
  const [quickView, setQuickView] = useState<GreenQuickViewId>('flujo');
  const [lensId, setLensId] = useState<GreenLensId>('causal');
  const [lensesMenuOpen, setLensesMenuOpen] = useState<boolean>(false);
  const [groupByBiome, setGroupByBiome] = useState<boolean>(false);
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [zoomLevel, setZoomLevel] = useState<'far' | 'mid' | 'near'>('mid');
  const [collapsedSchemaIds, setCollapsedSchemaIds] = useState<Set<string>>(() => new Set());

  // 6 filtros de Atlas + estado operativo
  const [continentFilter, setContinentFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [biomeFilter, setBiomeFilter] = useState<string>('');
  const [vibeFilter, setVibeFilter] = useState<string>('');
  const [reliefFilter, setReliefFilter] = useState<ReliefFilter>('todos');
  const [countryFilter, setCountryFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [authorizing, setAuthorizing] = useState<boolean>(false);
  const [previewSlug, setPreviewSlug] = useState<string | null>(null);

  const lensMenuRef = useRef<HTMLDivElement | null>(null);
  const isDarkTheme = themeMode === 'dark';

  useEffect(() => {
    const onThemeChange = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail) setThemeMode(detail);
      else setThemeMode(document.documentElement.getAttribute('data-grafo-theme') || 'cozy');
    };
    window.addEventListener('tgp-grafo-theme-change', onThemeChange);
    return () => window.removeEventListener('tgp-grafo-theme-change', onThemeChange);
  }, []);

  useEffect(() => {
    if (!lensesMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (lensMenuRef.current && !lensMenuRef.current.contains(e.target as HTMLElement)) {
        setLensesMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onClickOutside);
    return () => window.removeEventListener('mousedown', onClickOutside);
  }, [lensesMenuOpen]);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  const loadGraph = useCallback(async (applyInitialCountryDefault = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/green-graph', { credentials: 'include' });
      const data = await res.json().catch(() => ({ ok: false, error: `Error ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'No se pudo cargar el grafo Green.');
        return;
      }
      const loadedNodes: GreenNodeRow[] = Array.isArray(data.nodes) ? data.nodes : [];
      const loadedEdges: GreenEdgeRow[] = Array.isArray(data.edges) ? data.edges : [];
      const loadedDossiers: GreenDossierRow[] = Array.isArray(data.dossiers) ? data.dossiers : [];
      setNodes(loadedNodes);
      setEdges(loadedEdges);
      setDossiers(loadedDossiers);

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const slugParam = (params.get('slug') || '').trim().toLowerCase();
        const paisParam = (params.get('pais') || params.get('country') || '').trim().toLowerCase();
        const showAllParam = params.get('all') === '1';

        if (slugParam) {
          const match = loadedNodes.find((n) => n.slug.toLowerCase() === slugParam);
          if (match) {
            setSelectedNodeId(match.id);
            if (applyInitialCountryDefault && match.country_es) setCountryFilter(match.country_es);
          }
        } else if (applyInitialCountryDefault && !showAllParam) {
          if (paisParam) {
            const matchedCountry = loadedNodes.find(
              (n) => slugifyGreen(n.country_es) === paisParam || n.country_es.toLowerCase() === paisParam
            )?.country_es;
            if (matchedCountry) setCountryFilter(matchedCountry);
          } else {
            const hasArgentina = loadedNodes.find((n) => n.country_es.toLowerCase() === 'argentina')?.country_es;
            if (hasArgentina) setCountryFilter(hasArgentina);
          }
        }
      }
    } catch {
      setError('Error de conexión al cargar /api/v1/green-graph.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGraph(true);
  }, [loadGraph]);

  const fullDegreeMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of nodes) map.set(n.id, 0);
    for (const e of edges) {
      map.set(e.source_id, (map.get(e.source_id) || 0) + 1);
      map.set(e.target_id, (map.get(e.target_id) || 0) + 1);
    }
    return map;
  }, [nodes, edges]);

  const filterOptions = useMemo(() => {
    const continents = Array.from(new Set(nodes.map((n) => n.continent).filter(Boolean))).sort();
    const categories = Array.from(new Set(nodes.map((n) => n.category).filter(Boolean))).sort();
    const biomes = Array.from(new Set(nodes.map((n) => n.biome_id).filter(Boolean) as string[])).sort();
    const vibes = Array.from(new Set(nodes.map((n) => n.vibe_theme).filter(Boolean) as string[])).sort();
    const countries = Array.from(new Set(nodes.map((n) => n.country_es).filter(Boolean))).sort();
    return { continents, categories, biomes, vibes, countries };
  }, [nodes]);

  const filteredNodes = useMemo(() => {
    return nodes.filter((n) => {
      if (continentFilter && n.continent !== continentFilter) return false;
      if (categoryFilter && n.category !== categoryFilter) return false;
      if (biomeFilter && (n.biome_id || '') !== biomeFilter) return false;
      if (vibeFilter && (n.vibe_theme || '') !== vibeFilter) return false;
      if (countryFilter && n.country_es !== countryFilter) return false;
      if (reliefFilter !== 'todos' && getReliefBucket(n.elevation_m) !== reliefFilter) return false;

      if (statusFilter === 'verde' && n.publish_state !== 'verde') return false;
      if (statusFilter === 'amarillo' && n.publish_state !== 'amarillo') return false;
      if (statusFilter === 'aislados' && (fullDegreeMap.get(n.id) || 0) !== 0) return false;
      return true;
    });
  }, [
    nodes,
    continentFilter,
    categoryFilter,
    biomeFilter,
    vibeFilter,
    countryFilter,
    reliefFilter,
    statusFilter,
    fullDegreeMap
  ]);

  const visibleRawEdges = useMemo(() => {
    const visibleIds = new Set(filteredNodes.map((n) => n.id));
    return edges.filter((e) => {
      if (!visibleIds.has(e.source_id) || !visibleIds.has(e.target_id)) return false;
      if (quickView === 'corredores') {
        return e.relation_type === 'cultural_corridor' || e.relation_type === 'expedition_next';
      }
      return true;
    });
  }, [filteredNodes, edges, quickView]);

  // Adaptador único DB_GREEN -> AtlasEntityNode[] / AtlasEntityEdge[]
  const adapted = useMemo(
    () => adaptGreenToAtlasGraph(filteredNodes, visibleRawEdges, dossiers, fullDegreeMap),
    [filteredNodes, visibleRawEdges, dossiers, fullDegreeMap]
  );

  const schemaDegrees = useMemo(
    () => computeInOutDegrees(adapted.cards, adapted.edges),
    [adapted.cards, adapted.edges]
  );

  const impactMetrics = useMemo(
    () => computeImpactMetrics(adapted.cards, adapted.edges),
    [adapted.cards, adapted.edges]
  );

  const toggleSchemaCollapse = useCallback((nodeId: string) => {
    setCollapsedSchemaIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }, []);

  const activeFocusId = hoveredNodeId || selectedNodeId;

  const { rfNodes, rfEdges, nodePositions } = useMemo(() => {
    const posMap = computePositions(filteredNodes, visibleRawEdges, lensId, quickView, groupByBiome);
    const focusNeighbors = new Set<string>();
    if (activeFocusId) {
      focusNeighbors.add(activeFocusId);
      for (const e of visibleRawEdges) {
        if (e.source_id === activeFocusId) focusNeighbors.add(e.target_id);
        if (e.target_id === activeFocusId) focusNeighbors.add(e.source_id);
      }
    }

    const builtNodes: Node[] = adapted.cards.map((card) => {
      const row = adapted.nodeById.get(card.id)!;
      const pos = posMap.get(card.id) || { x: 0, y: 0 };
      const isSelected = card.id === selectedNodeId;
      const isNeighbor = Boolean(activeFocusId && focusNeighbors.has(card.id) && !isSelected);
      const isDimmed = Boolean(activeFocusId && !focusNeighbors.has(card.id));
      const audit: GreenAuditSummary = adapted.auditByNodeId.get(card.id) || {
        isYellow: false,
        missingPhoto: true,
        missingCoords: true,
        isIsolated: true,
        yellowReasons: [],
        issueCount: 0
      };

      if (lensId === 'brober') {
        return {
          id: card.id,
          type: 'galleryNode',
          position: pos,
          data: {
            card,
            zoomLevel,
            isDimmed,
            isSelected,
            isNeighbor,
            isLight: !isDarkTheme,
            forceColor: isSelected || tourIndex !== null
          }
        };
      }

      if (lensId === 'flowsint') {
        return {
          id: card.id,
          type: 'flowsintNode',
          position: pos,
          data: { card, isDimmed, isSelected, isNeighbor }
        };
      }

      if (lensId === 'chartdb') {
        const isCollapsed = collapsedSchemaIds.has(card.id);
        return {
          id: card.id,
          type: 'schemaNode',
          position: pos,
          zIndex: isSelected ? 20 : 1,
          data: {
            card,
            degreeInfo: schemaDegrees.get(card.id) || { inDeg: 0, outDeg: 0, total: 0 },
            isCollapsed,
            isElevated: isSelected,
            isDimmed,
            isSelected,
            isNeighbor,
            isLight: !isDarkTheme,
            onToggleCollapse: toggleSchemaCollapse
          }
        };
      }

      if (lensId === 'doubleloop') {
        const metric = impactMetrics.get(card.id) || {
          inDeg: 0,
          outDeg: 0,
          totalDeg: 0,
          score: 0,
          intensity: 0.2,
          tier: 'satellite' as const
        };
        return {
          id: card.id,
          type: 'impactNode',
          position: pos,
          data: {
            card,
            metric,
            chainRole: isSelected ? 'selected' : isNeighbor ? 'downstream' : 'none',
            isDimmed,
            isLight: !isDarkTheme
          }
        };
      }

      if (lensId === 'ameliorate') {
        const dominant: TensionNodeMetric['dominant'] =
          audit.isYellow || audit.missingCoords
            ? 'rupture'
            : audit.missingPhoto || audit.isIsolated
              ? 'resonance'
              : 'continuity';
        const auditCard = {
          ...card,
          summary:
            audit.yellowReasons.length > 0
              ? audit.yellowReasons.join(' · ')
              : audit.issueCount > 0
                ? [
                    audit.isYellow ? 'Zona Amarilla' : '',
                    audit.missingPhoto ? 'Sin foto' : '',
                    audit.missingCoords ? 'Sin coords' : '',
                    audit.isIsolated ? 'Sin conexión' : ''
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : `Oficial · ${card.summary}`
        };
        return {
          id: card.id,
          type: 'tensionNode',
          position: pos,
          data: {
            card: auditCard,
            metric: {
              ruptures: (audit.isYellow ? 1 : 0) + (audit.missingCoords ? 1 : 0),
              continuities: audit.isYellow ? 0 : 1,
              resonances: (audit.missingPhoto ? 1 : 0) + (audit.isIsolated ? 1 : 0),
              verifiedSources: card.wikidataQid ? 1 : 0,
              dominant
            } satisfies TensionNodeMetric,
            isDimmed,
            isSelected,
            isNeighbor,
            isLight: !isDarkTheme
          }
        };
      }

      if (lensId === 'bookgram') {
        const meta: BookgramNodeMeta = {
          isPrimaryWork: Boolean(row.unesco_id || row.source_url),
          citationCount: (row.wikidata_id ? 1 : 0) + (row.unesco_id ? 1 : 0) + (row.source_url ? 1 : 0),
          sources: [
            row.source_url ? `Fuente (${row.license || 'CC BY-SA 4.0'})` : '',
            row.wikidata_id ? `Wikidata ${row.wikidata_id}` : '',
            row.unesco_id ? `UNESCO ${row.unesco_id}` : ''
          ].filter(Boolean)
        };
        return {
          id: card.id,
          type: 'bookgramNode',
          position: pos,
          data: {
            card,
            meta,
            isDimmed,
            isSelected,
            isSourceMatch: Boolean(row.wikidata_id),
            isLight: !isDarkTheme
          }
        };
      }

      return {
        id: card.id,
        type: 'greenNode',
        position: pos,
        data: {
          row,
          degree: fullDegreeMap.get(card.id) || 0,
          selected: isSelected,
          dimmed: isDimmed,
          zoomLevel
        } satisfies GreenFlowNodeData
      };
    });

    const greenStrokeRest = isDarkTheme ? '#8AB09E' : '#7A9486';
    const greenStrokeFocus = isDarkTheme ? '#A8CCBA' : '#264D3E';
    const yellowStrokeRest = isDarkTheme ? '#D9A85B' : '#B88635';
    const yellowStrokeFocus = isDarkTheme ? '#E0B46C' : '#8A5A19';
    const labelBg = isDarkTheme ? '#1B1E24' : '#FFFFFF';
    const labelInkGreen = isDarkTheme ? '#A8CCBA' : '#264D3E';
    const labelInkYellow = isDarkTheme ? '#E0B46C' : '#8A5A19';

    const builtEdges: Edge[] = visibleRawEdges.map((e) => {
      const isYellow = e.publish_state === 'amarillo';
      const isAdjacentToFocus = Boolean(activeFocusId && (e.source_id === activeFocusId || e.target_id === activeFocusId));
      const strokeColor = isYellow
        ? isAdjacentToFocus
          ? yellowStrokeFocus
          : yellowStrokeRest
        : isAdjacentToFocus
          ? greenStrokeFocus
          : greenStrokeRest;

      const restOpacity = isDarkTheme ? 0.45 : 0.6;
      const dimmedOpacity = isDarkTheme ? 0.14 : 0.18;
      const strokeOpacity = activeFocusId ? (isAdjacentToFocus ? 1 : dimmedOpacity) : restOpacity;
      const activeLabel = getGreenEdgeDisplayLabel(e);

      return {
        id: e.id,
        type: 'smoothstep',
        source: e.source_id,
        target: e.target_id,
        label: isAdjacentToFocus ? activeLabel : undefined,
        animated: isYellow && isAdjacentToFocus,
        style: {
          stroke: strokeColor,
          strokeWidth: isAdjacentToFocus ? 2.2 : 1.5,
          strokeDasharray: isYellow ? '5 4' : undefined,
          strokeOpacity,
          transition: 'stroke-opacity 160ms ease, stroke-width 160ms ease'
        },
        labelStyle: {
          fill: isYellow ? labelInkYellow : labelInkGreen,
          fontSize: 10.5,
          fontWeight: 600
        },
        labelBgStyle: {
          fill: labelBg,
          fillOpacity: 0.94
        },
        labelBgPadding: [6, 3],
        labelBgBorderRadius: 6,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: 13,
          height: 13
        }
      };
    });

    return { rfNodes: builtNodes, rfEdges: builtEdges, nodePositions: posMap };
  }, [
    filteredNodes,
    visibleRawEdges,
    adapted,
    lensId,
    quickView,
    groupByBiome,
    activeFocusId,
    selectedNodeId,
    zoomLevel,
    isDarkTheme,
    tourIndex,
    collapsedSchemaIds,
    schemaDegrees,
    impactMetrics,
    toggleSchemaCollapse,
    fullDegreeMap
  ]);

  useEffect(() => {
    if (lensId !== 'epoch-gallery' && rfNodes.length > 0) {
      const t = setTimeout(() => {
        fitView({ padding: 0.16, maxZoom: 1.15, duration: 320 });
      }, 60);
      return () => clearTimeout(t);
    }
  }, [
    continentFilter,
    categoryFilter,
    biomeFilter,
    vibeFilter,
    reliefFilter,
    countryFilter,
    statusFilter,
    lensId,
    quickView,
    groupByBiome,
    loading,
    fitView
  ]);

  // Acción inferior: Recorrer ruta (ciclo paso a paso con setCenter/foco)
  const focusTourStep = useCallback(
    (nextIdx: number) => {
      if (!filteredNodes.length) return;
      const safeIdx = ((nextIdx % filteredNodes.length) + filteredNodes.length) % filteredNodes.length;
      const target = filteredNodes[safeIdx];
      setTourIndex(safeIdx);
      setSelectedNodeId(target.id);
      const pos = nodePositions.get(target.id);
      if (pos && lensId !== 'epoch-gallery') {
        const { w, h } = getNodeSizeForLens(lensId);
        setCenter(pos.x + w / 2, pos.y + h / 2, { zoom: 1.02, duration: 420 });
      }
    },
    [filteredNodes, nodePositions, lensId, setCenter]
  );

  // Agrupación para lente 4: Galería por bioma (grilla Bento sin líneas cruzadas)
  const biomeGalleryGroups = useMemo(() => {
    const map = new Map<string, GreenNodeRow[]>();
    for (const n of filteredNodes) {
      const key = n.biome_id || n.country_es || 'sin-bioma';
      const arr = map.get(key) || [];
      arr.push(n);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'es'));
  }, [filteredNodes]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const selectedDossier = selectedNode ? adapted.dossierBySlug.get(selectedNode.slug) : undefined;
  const selectedIsYellow =
    Boolean(selectedNode && selectedNode.publish_state === 'amarillo') ||
    Boolean(selectedDossier && selectedDossier.publish_state === 'amarillo');

  const selectedNeighbors = useMemo(() => {
    if (!selectedNode) return [];
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    return edges
      .filter((e) => e.source_id === selectedNode.id || e.target_id === selectedNode.id)
      .map((e) => {
        const otherId = e.source_id === selectedNode.id ? e.target_id : e.source_id;
        return { edge: e, other: nodeById.get(otherId) || null };
      })
      .filter((item) => Boolean(item.other));
  }, [selectedNode, nodes, edges]);

  const counts = useMemo(() => {
    let verde = 0;
    let amarillo = 0;
    let aislados = 0;
    for (const n of nodes) {
      if (n.publish_state === 'amarillo') amarillo++;
      else verde++;
      if ((fullDegreeMap.get(n.id) || 0) === 0) aislados++;
    }
    return { total: nodes.length, verde, amarillo, aislados };
  }, [nodes, fullDegreeMap]);

  const hasActiveFilters =
    Boolean(continentFilter || categoryFilter || biomeFilter || vibeFilter || countryFilter) ||
    reliefFilter !== 'todos' ||
    statusFilter !== 'todos';

  const resetFilters = () => {
    setContinentFilter('');
    setCategoryFilter('');
    setBiomeFilter('');
    setVibeFilter('');
    setReliefFilter('todos');
    setCountryFilter('');
    setStatusFilter('todos');
    setTourIndex(null);
  };

  const handleAuthorizeSelected = async () => {
    if (!selectedNode || authorizing) return;
    setAuthorizing(true);
    try {
      const res = await fetch('/api/v1/green-authorize', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: selectedNode.slug })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo autorizar.' }));
      if (!res.ok || !data?.ok) {
        flashToast(data?.error || 'Error al ejecutar ok-autorizo.');
        return;
      }

      const neighborIds = new Set<string>([selectedNode.id]);
      for (const e of edges) {
        if (e.source_id === selectedNode.id) neighborIds.add(e.target_id);
        if (e.target_id === selectedNode.id) neighborIds.add(e.source_id);
      }

      setNodes((prev) =>
        prev.map((n) => (neighborIds.has(n.id) && n.publish_state === 'amarillo' ? { ...n, publish_state: 'verde' } : n))
      );
      setEdges((prev) =>
        prev.map((e) =>
          (e.source_id === selectedNode.id || e.target_id === selectedNode.id) && e.publish_state === 'amarillo'
            ? { ...e, publish_state: 'verde' }
            : e
        )
      );
      setDossiers((prev) =>
        prev.map((d) => (d.slug === selectedNode.slug ? { ...d, publish_state: 'verde' } : d))
      );

      flashToast(
        `ok-autorizo aplicado en "${selectedNode.title_es}" (${Number(data.promoted_nodes || 0)} nodos · ${Number(data.promoted_edges || 0)} aristas).`
      );
    } catch {
      flashToast('Error de conexión al ejecutar ok-autorizo.');
    } finally {
      setAuthorizing(false);
    }
  };

  const canvasPalette = useMemo(() => {
    if (themeMode === 'dark') return { bg: '#1B1E24', dot: '#38414E', mask: 'rgba(20, 23, 28, 0.72)' };
    if (themeMode === 'cielo') return { bg: '#F6F9FC', dot: '#BCCADB', mask: 'rgba(246, 249, 252, 0.72)' };
    if (themeMode === 'pizarra') return { bg: '#F4F7FA', dot: '#B9C5D2', mask: 'rgba(244, 247, 250, 0.72)' };
    return { bg: '#F8F5F0', dot: '#C7BEB0', mask: 'rgba(248, 245, 240, 0.72)' };
  }, [themeMode]);

  const activeLensMeta = GREEN_LENSES.find((l) => l.id === lensId) || GREEN_LENSES[0];

  const handleViewportChange = useCallback((_: unknown, vp: Viewport) => {
    const next: 'far' | 'mid' | 'near' = vp.zoom < 0.58 ? 'far' : vp.zoom > 1.08 ? 'near' : 'mid';
    setZoomLevel((cur) => (cur === next ? cur : next));
  }, []);

  return (
    <div className="cabina-green-flow min-h-[calc(100vh-3rem)] w-full max-w-full overflow-x-hidden bg-[var(--cabina-canvas)] text-[var(--cabina-text)] flex flex-col font-['Plus_Jakarta_Sans',sans-serif] transition-colors duration-200">
      {/* Barra superior: LENTES DE LECTURA (8) + 5 Vistas rápidas + Estados + 6 Filtros de Atlas */}
      <div className="border-b border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] px-3 sm:px-5 py-2.5 space-y-2">
        {/* Fila 1: Título + Menú desplegable LENTES DE LECTURA + 5 Vistas rápidas */}
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-[10.5px] uppercase tracking-[0.2em] text-[var(--green-text)] font-semibold">
              ATLAS VERDE
            </span>
            <h1 className="font-['Gloock',serif] text-lg sm:text-xl text-[var(--cabina-text)]">Green Grafo</h1>

            {/* Menú desplegable LENTES DE LECTURA (8 lentes reciclados de atlas.) */}
            <div ref={lensMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setLensesMenuOpen((v) => !v)}
                aria-expanded={lensesMenuOpen}
                className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--green-border)] bg-[var(--green-surface)] hover:bg-[var(--green-surface-hover)] px-3 py-1 text-xs font-semibold text-[var(--green-text)] cursor-pointer transition-colors"
              >
                <span className="text-[10px] uppercase tracking-wider opacity-80">Lente:</span>
                <span>{activeLensMeta.label}</span>
                <span aria-hidden="true" className="text-[10px]">
                  {lensesMenuOpen ? '▴' : '▾'}
                </span>
              </button>

              {lensesMenuOpen && (
                <div className="absolute left-0 mt-1.5 w-[310px] rounded-2xl border border-[color:var(--cabina-border-strong)] bg-[var(--cabina-surface)] shadow-xl p-1.5 z-50">
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--cabina-text-muted)]">
                    Lentes de lectura (8)
                  </div>
                  <div className="space-y-0.5">
                    {GREEN_LENSES.map((l) => {
                      const active = l.id === lensId;
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => {
                            setLensId(l.id);
                            setLensesMenuOpen(false);
                          }}
                          className={`w-full text-left rounded-xl px-2.5 py-2 transition cursor-pointer ${
                            active
                              ? 'bg-[var(--green-surface)] text-[var(--green-text)]'
                              : 'hover:bg-[var(--cabina-surface-subtle)] text-[var(--cabina-text)]'
                          }`}
                        >
                          <div className="text-xs font-semibold flex items-center justify-between">
                            <span>{l.label}</span>
                            {active && <span className="text-[10px]">●</span>}
                          </div>
                          <div className="text-[11px] text-[var(--cabina-text-muted)] leading-snug">{l.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <span className="text-xs text-[var(--cabina-text-muted)] tabular-nums">
              {filteredNodes.length}/{counts.total} nodos · {visibleRawEdges.length} aristas
            </span>

            {countryFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-full border border-[color:var(--green-border)] bg-[var(--green-surface)] hover:bg-[var(--green-surface-hover)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--green-text)] cursor-pointer transition-colors"
              >
                Ver todos ({counts.total})
              </button>
            )}
          </div>

          {/* 5 Vistas rápidas */}
          <div
            role="group"
            aria-label="Vistas rápidas de Green Grafo"
            className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-0.5"
          >
            {GREEN_QUICK_VIEWS.map((v) => {
              const active = quickView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  title={v.desc}
                  onClick={() => {
                    setQuickView(v.id);
                    if (lensId === 'epoch-gallery') setLensId('causal');
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--green-cta-bg)] text-[var(--green-cta-text)] font-semibold'
                      : 'text-[var(--cabina-text-muted)] hover:text-[var(--cabina-text)]'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Fila 2: 6 filtros de Atlas + Filtros operativos */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={continentFilter}
              onChange={(e) => setContinentFilter(e.target.value)}
              aria-label="Filtrar por Territorio"
              className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2 py-1 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
            >
              <option value="">Territorio: Todos</option>
              {filterOptions.continents.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar por Naturaleza"
              className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2 py-1 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
            >
              <option value="">Naturaleza: Todas</option>
              {filterOptions.categories.map((c) => (
                <option key={c} value={c}>
                  {GREEN_CATEGORY_LABELS[c] || c}
                </option>
              ))}
            </select>

            <select
              value={biomeFilter}
              onChange={(e) => setBiomeFilter(e.target.value)}
              aria-label="Filtrar por Bioma"
              className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2 py-1 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
            >
              <option value="">Bioma: Todos</option>
              {filterOptions.biomes.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <select
              value={vibeFilter}
              onChange={(e) => setVibeFilter(e.target.value)}
              aria-label="Filtrar por Vibe"
              className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2 py-1 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
            >
              <option value="">Vibe: Todos</option>
              {filterOptions.vibes.map((v) => (
                <option key={v} value={v}>
                  {GREEN_VIBE_LABELS[v] || v}
                </option>
              ))}
            </select>

            <select
              value={reliefFilter}
              onChange={(e) => setReliefFilter(e.target.value as ReliefFilter)}
              aria-label="Filtrar por Relieve"
              className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2 py-1 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
            >
              <option value="todos">Relieve: Todos</option>
              <option value="bajo">Costero / Bajo (&lt; 300 m)</option>
              <option value="medio">Meseta / Sierra (300–1500 m)</option>
              <option value="alto">Alta montaña (&gt; 1500 m)</option>
              <option value="sin_cota">Sin cota</option>
            </select>

            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              aria-label="Filtrar por País"
              className="rounded-lg border border-[color:var(--green-border)] bg-[var(--cabina-input-bg)] px-2 py-1 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
            >
              <option value="">País: Todos ({counts.total})</option>
              {filterOptions.countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-[color:var(--green-border)] bg-[var(--green-surface)] px-2 py-1 text-xs font-semibold text-[var(--green-text)] hover:bg-[var(--green-surface-hover)] cursor-pointer"
              >
                Limpiar
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 max-w-full">
            {(
              [
                { id: 'todos', label: `Todos (${counts.total})` },
                { id: 'verde', label: `Verde (${counts.verde})` },
                { id: 'amarillo', label: `Zona Amarilla (${counts.amarillo})` },
                { id: 'aislados', label: `Sin conexión (${counts.aislados})` }
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer border whitespace-nowrap ${
                  statusFilter === st.id
                    ? st.id === 'amarillo'
                      ? 'bg-[var(--yellow-surface)] text-[var(--yellow-text)] border-[color:var(--yellow-border)] font-semibold'
                      : 'bg-[var(--green-surface)] text-[var(--green-text)] border-[color:var(--green-border)] font-semibold'
                    : 'bg-[var(--cabina-surface-subtle)] text-[var(--cabina-text-muted)] border-[color:var(--cabina-border)] hover:text-[var(--cabina-text)]'
                }`}
              >
                {st.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void loadGraph(false)}
              className="rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] px-2.5 py-1 text-[11px] text-[var(--cabina-text-secondary)] hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              Actualizar
            </button>
          </div>
        </div>

        {toast && (
          <div className="rounded-lg border border-[color:var(--green-border)] bg-[var(--green-surface)] px-3 py-2 text-xs font-medium text-[var(--green-text)]">
            {toast}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-[color:var(--danger-border)] bg-[var(--danger-surface)] px-3 py-2 text-xs text-[var(--danger-text)]">
            {error}
          </div>
        )}
      </div>

      {/* Lienzo principal (React Flow o Galería por bioma Bento) + Panel lateral */}
      <div className="relative flex-1 min-h-[68vh] flex">
        <div className="flex-1 relative overflow-hidden">
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-[var(--cabina-text-muted)]">
              Cargando grafo de The Green Puzzle…
            </div>
          ) : filteredNodes.length === 0 ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-[var(--cabina-text-muted)] px-4 text-center">
              <div>No hay nodos que coincidan con estos filtros.</div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full border border-[color:var(--green-border)] bg-[var(--green-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--green-text)] cursor-pointer"
                >
                  Ver todos ({counts.total})
                </button>
              )}
            </div>
          ) : lensId === 'epoch-gallery' ? (
            /* Lente 4: Galería por bioma (grilla Bento ordenada por biome_id / country_es, sin líneas cruzadas) */
            <div className="h-[calc(100vh-11rem)] overflow-y-auto px-4 sm:px-6 py-5 space-y-6 bg-[var(--cabina-canvas)]">
              {biomeGalleryGroups.map(([groupName, groupItems]) => (
                <section key={groupName} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[color:var(--cabina-border)] pb-1.5">
                    <h2 className="font-['Gloock',serif] text-lg text-[var(--cabina-text)]">{groupName}</h2>
                    <span className="text-xs text-[var(--cabina-text-muted)]">{groupItems.length} fichas</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                    {groupItems.map((item) => {
                      const d = adapted.dossierBySlug.get(item.slug);
                      const imgUrl = resolveGreenMediaUrl(item.hero_image_url, item.hero_r2_key || d?.hero_r2_key);
                      const isY = item.publish_state === 'amarillo' || d?.publish_state === 'amarillo';
                      const isSel = selectedNodeId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedNodeId(item.id)}
                          className={`text-left rounded-2xl border overflow-hidden transition cursor-pointer shadow-xs ${
                            isSel
                              ? 'border-[color:var(--green-accent)] ring-2 ring-[var(--green-surface)] bg-[var(--cabina-surface)]'
                              : isY
                                ? 'border-[color:var(--yellow-border)] bg-[var(--yellow-surface)]'
                                : 'border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] hover:border-[color:var(--green-border)]'
                          }`}
                        >
                          <div className="h-32 w-full bg-[var(--cabina-surface-subtle)] overflow-hidden relative">
                            {imgUrl ? (
                              <img
                                src={imgUrl}
                                alt={item.title_es}
                                loading="lazy"
                                className="w-full h-full object-cover object-[50%_25%]"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-[var(--green-surface)] font-['Gloock',serif] text-3xl text-[var(--green-text)] opacity-45">
                                {item.title_es.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <span
                              className={`absolute top-2 right-2 h-2.5 w-2.5 rounded-full ${
                                isY ? 'bg-[var(--yellow-dot)]' : 'bg-[var(--green-dot)]'
                              }`}
                            />
                          </div>
                          <div className="p-3 space-y-1">
                            <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--green-text)]">
                              {item.country_es} · {GREEN_CATEGORY_LABELS[item.category] || item.category}
                            </div>
                            <div className="font-['Gloock',serif] text-sm text-[var(--cabina-text)] line-clamp-2">
                              {item.title_es}
                            </div>
                            {item.summary_es && (
                              <p className="text-[11px] text-[var(--cabina-text-muted)] line-clamp-2">
                                {item.summary_es}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <ReactFlow
              nodes={rfNodes}
              edges={rfEdges}
              nodeTypes={NODE_TYPES}
              onNodeClick={(_, node) => setSelectedNodeId(node.id)}
              onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)}
              onNodeMouseLeave={() => setHoveredNodeId(null)}
              onPaneClick={() => setSelectedNodeId(null)}
              onMoveEnd={handleViewportChange}
              fitView
              minZoom={0.18}
              maxZoom={1.8}
              style={{ backgroundColor: canvasPalette.bg }}
              proOptions={{ hideAttribution: true }}
            >
              <Background bgColor={canvasPalette.bg} color={canvasPalette.dot} gap={24} size={1.25} />
              <Controls />
              <MiniMap
                nodeColor={(n) => {
                  const row = adapted.nodeById.get(n.id);
                  if (row?.publish_state === 'amarillo') return isDarkTheme ? '#D9A85B' : '#B87D24';
                  return isDarkTheme ? '#7AA892' : '#264D3E';
                }}
                maskColor={canvasPalette.mask}
              />
            </ReactFlow>
          )}

          {/* Dock inferior flotante (3 acciones de atlas.: Recorrer ruta · Agrupar por bioma · Vista general) */}
          {!loading && filteredNodes.length > 0 && (
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-full border border-[color:var(--cabina-border-strong)] bg-[var(--cabina-surface)]/95 backdrop-blur-md px-2 py-1.5 shadow-lg">
              {tourIndex === null ? (
                <button
                  type="button"
                  onClick={() => focusTourStep(0)}
                  className="pointer-events-auto rounded-full bg-[var(--green-cta-bg)] hover:bg-[var(--green-cta-hover)] px-3 py-1 text-[11px] font-semibold text-[var(--green-cta-text)] cursor-pointer transition-colors whitespace-nowrap"
                >
                  ▶ Recorrer ruta
                </button>
              ) : (
                <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-[var(--green-surface)] border border-[color:var(--green-border)] px-2 py-0.5 text-[11px] text-[var(--green-text)] font-semibold">
                  <button
                    type="button"
                    onClick={() => focusTourStep(tourIndex - 1)}
                    className="px-1.5 hover:opacity-80 cursor-pointer"
                    title="Anterior"
                  >
                    ←
                  </button>
                  <span className="tabular-nums">
                    {tourIndex + 1}/{filteredNodes.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => focusTourStep(tourIndex + 1)}
                    className="px-1.5 hover:opacity-80 cursor-pointer"
                    title="Siguiente"
                  >
                    →
                  </button>
                  <button
                    type="button"
                    onClick={() => setTourIndex(null)}
                    className="px-1 text-[var(--cabina-text-muted)] hover:text-[var(--cabina-text)] cursor-pointer"
                    title="Detener recorrido"
                  >
                    ×
                  </button>
                </div>
              )}

              {lensId !== 'epoch-gallery' && (
                <>
                  <button
                    type="button"
                    onClick={() => setGroupByBiome((v) => !v)}
                    aria-pressed={groupByBiome}
                    className={`pointer-events-auto rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer transition-colors border whitespace-nowrap ${
                      groupByBiome
                        ? 'bg-[var(--green-surface)] text-[var(--green-text)] border-[color:var(--green-border)]'
                        : 'bg-transparent text-[var(--cabina-text-secondary)] border-[color:var(--cabina-border)] hover:bg-[var(--cabina-surface-subtle)]'
                    }`}
                  >
                    Agrupar por bioma
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTourIndex(null);
                      fitView({ padding: 0.16, maxZoom: 1.15, duration: 360 });
                    }}
                    className="pointer-events-auto rounded-full border border-[color:var(--cabina-border)] bg-transparent hover:bg-[var(--cabina-surface-subtle)] px-3 py-1 text-[11px] font-medium text-[var(--cabina-text-secondary)] cursor-pointer whitespace-nowrap"
                  >
                    Vista general
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Panel lateral compacto al seleccionar un nodo */}
        {selectedNode && (() => {
          const selLabels = getGreenNodeDisplayLabels(selectedNode);
          return (
          <aside className="w-full sm:w-[348px] shrink-0 border-l border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-4 overflow-y-auto space-y-3.5 shadow-lg z-20">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full ${
                      selectedIsYellow ? 'bg-[var(--yellow-dot)]' : 'bg-[var(--green-dot)]'
                    }`}
                  />
                  <span
                    className={`text-[10.5px] font-semibold uppercase tracking-wider ${
                      selectedIsYellow ? 'text-[var(--yellow-text)]' : 'text-[var(--green-text)]'
                    }`}
                  >
                    {selectedIsYellow ? 'Zona Amarilla' : 'Verde (Oficial)'}
                  </span>
                  {selectedNode.wikidata_id && (
                    <span className="text-[10.5px] text-[var(--cabina-text-muted)] font-mono">
                      {selectedNode.wikidata_id}
                    </span>
                  )}
                </div>
                <div className="text-[10.5px] uppercase tracking-[0.14em] font-semibold text-[var(--green-text)]">
                  {selLabels.hookLabel}
                </div>
                <h2 className="font-['Gloock',serif] text-lg text-[var(--cabina-text)] leading-snug">
                  {selectedNode.title_es}
                </h2>
                <div className="text-xs text-[var(--cabina-text-muted)]">
                  {selLabels.kindLabel} · {selectedNode.country_es} · {selectedNode.continent}
                </div>
                {selLabels.technicalMeta && (
                  <div className="text-[10px] font-mono text-[var(--cabina-text-muted)] opacity-80">
                    {selLabels.technicalMeta}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                aria-label="Cerrar panel"
                className="rounded-md px-2 py-1 text-xs text-[var(--cabina-text-muted)] hover:bg-[var(--cabina-surface-subtle)] hover:text-[var(--cabina-text)] cursor-pointer"
              >
                ×
              </button>
            </div>

            {selectedIsYellow && (
              <button
                type="button"
                disabled={authorizing}
                onClick={handleAuthorizeSelected}
                className="w-full rounded-full bg-[var(--green-cta-bg)] hover:bg-[var(--green-cta-hover)] py-2 text-xs font-semibold text-[var(--green-cta-text)] cursor-pointer disabled:opacity-50 transition-colors"
              >
                {authorizing ? 'Autorizando…' : 'ok-autorizo'}
              </button>
            )}

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg bg-[var(--cabina-surface-subtle)] border border-[color:var(--cabina-border)] p-2">
                <div className="text-[var(--cabina-text-muted)]">Naturaleza</div>
                <div className="text-[var(--cabina-text)] font-medium">
                  {GREEN_CATEGORY_LABELS[selectedNode.category] || selectedNode.category}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--cabina-surface-subtle)] border border-[color:var(--cabina-border)] p-2">
                <div className="text-[var(--cabina-text-muted)]">Bioma</div>
                {(() => {
                  const biomePres = getGreenBiomePresentation(selectedNode);
                  return (
                    <>
                      <div className="text-[var(--cabina-text)] font-medium truncate" title={biomePres.publicHubLabel}>
                        {biomePres.publicHubLabel}
                      </div>
                      {biomePres.taxonomyMetaLine && (
                        <div className="text-[9.5px] font-mono text-[var(--cabina-text-muted)] truncate mt-0.5" title={biomePres.taxonomyMetaLine}>
                          {biomePres.taxonomyMetaLine}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
              <div className="rounded-lg bg-[var(--cabina-surface-subtle)] border border-[color:var(--cabina-border)] p-2">
                <div className="text-[var(--cabina-text-muted)]">Vibe</div>
                <div className="text-[var(--cabina-text)] font-medium">
                  {GREEN_VIBE_LABELS[selectedNode.vibe_theme || ''] || selectedNode.vibe_theme || '—'}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--cabina-surface-subtle)] border border-[color:var(--cabina-border)] p-2">
                <div className="text-[var(--cabina-text-muted)]">Relieve / Coords</div>
                <div className="text-[var(--cabina-text)] font-medium tabular-nums">
                  {selectedNode.elevation_m !== null && selectedNode.elevation_m !== undefined
                    ? `${Math.round(selectedNode.elevation_m)} m`
                    : 'Sin cota'}
                  {selectedNode.lat || selectedNode.lng
                    ? ` · ${Number(selectedNode.lat).toFixed(2)}, ${Number(selectedNode.lng).toFixed(2)}`
                    : ''}
                </div>
              </div>
            </div>

            {selectedNode.summary_es && (
              <p className="text-xs leading-relaxed text-[var(--cabina-text-secondary)]">{selectedNode.summary_es}</p>
            )}

            {selectedIsYellow && selectedDossier?.yellow_reasons && selectedDossier.yellow_reasons.length > 0 && (
              <div className="rounded-lg border border-[color:var(--yellow-border)] bg-[var(--yellow-surface)] p-3 space-y-1">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--yellow-text)]">
                  Motivos Zona Amarilla
                </div>
                <ul className="list-disc pl-4 text-[11.5px] text-[var(--yellow-text)] space-y-1">
                  {selectedDossier.yellow_reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedNode.magazine_pool && selectedNode.magazine_pool.length > 0 && (
              <div className="space-y-1.5 border-t border-[color:var(--cabina-border)] pt-2.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--green-text)]">
                  Lote revista ({selectedNode.magazine_pool.length} fotos en R2)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {selectedNode.magazine_pool.slice(0, 5).map((ph, i) => (
                    <img
                      key={ph.r2_key || i}
                      src={`/api/v1/green-magazine-asset?key=${encodeURIComponent(String(ph.r2_key || ''))}`}
                      alt={`${selectedNode.title_es} revista ${i + 1}`}
                      loading="lazy"
                      className="w-full h-14 rounded-lg object-cover border border-[color:var(--cabina-border)]"
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[color:var(--cabina-border)] text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPreviewSlug(selectedNode.slug)}
                className="rounded-full bg-[var(--green-surface)] border border-[color:var(--green-border)] px-3 py-1 text-[var(--green-text)] hover:bg-[var(--green-surface-hover)] cursor-pointer transition-colors"
              >
                Ver vista previa / Lote revista
              </button>
              {!selectedIsYellow && (
                <a
                  href={buildGreenDossierPublicUrl(selectedNode, selectedDossier, false)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--green-text)] hover:underline"
                >
                  Abrir HTML público ↗
                </a>
              )}
              <a
                href="/tgp-app/informes/?destino=green"
                className="text-[var(--cabina-text-muted)] hover:text-[var(--green-text)] hover:underline"
              >
                Informes Green
              </a>
            </div>

            {selectedNeighbors.length > 0 && (
              <div className="space-y-1.5 border-t border-[color:var(--cabina-border)] pt-2.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--cabina-text-muted)]">
                  Vínculos ({selectedNeighbors.length})
                </div>
                <div className="space-y-1">
                  {selectedNeighbors.map(({ edge, other }) =>
                    other ? (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => setSelectedNodeId(other.id)}
                        className="w-full text-left rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] hover:border-[color:var(--green-accent)] px-2.5 py-1.5 text-xs transition cursor-pointer"
                      >
                        <div className="font-medium text-[var(--cabina-text)] truncate">{other.title_es}</div>
                        <div className="text-[10.5px] text-[var(--cabina-text-muted)]">
                          {getGreenEdgeDisplayLabel(edge)}
                        </div>
                      </button>
                    ) : null
                  )}
                </div>
              </div>
            )}
          </aside>
          );
        })()}
      </div>

      <GreenDossierPreviewDrawer
        slug={previewSlug}
        onClose={() => setPreviewSlug(null)}
        onAuthorized={(authSlug, res) => {
          const targetNode = nodes.find((n) => n.slug === authSlug);
          if (targetNode) {
            const neighborIds = new Set<string>([targetNode.id]);
            for (const e of edges) {
              if (e.source_id === targetNode.id) neighborIds.add(e.target_id);
              if (e.target_id === targetNode.id) neighborIds.add(e.source_id);
            }
            setNodes((prev) =>
              prev.map((n) =>
                neighborIds.has(n.id) && n.publish_state === 'amarillo' ? { ...n, publish_state: 'verde' } : n
              )
            );
            setEdges((prev) =>
              prev.map((e) =>
                (e.source_id === targetNode.id || e.target_id === targetNode.id) && e.publish_state === 'amarillo'
                  ? { ...e, publish_state: 'verde' }
                  : e
              )
            );
          }
          setDossiers((prev) =>
            prev.map((d) => (d.slug === authSlug ? { ...d, publish_state: 'verde' } : d))
          );
          flashToast(
            `ok-autorizo aplicado (${Number(res.promoted_nodes || 0)} nodos · ${Number(res.promoted_edges || 0)} aristas).`
          );
        }}
      />
    </div>
  );
};

export const GreenGrafoPanel: React.FC = () => (
  <ReactFlowProvider>
    <GreenGrafoInner />
  </ReactFlowProvider>
);
