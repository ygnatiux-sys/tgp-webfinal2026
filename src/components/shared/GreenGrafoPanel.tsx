import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  type NodeProps
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from '@dagrejs/dagre';
import { GreenDossierPreviewDrawer } from './GreenDossierPreviewDrawer';

interface GreenNodeRow {
  id: string;
  slug: string;
  wikidata_id: string | null;
  unesco_id: string | null;
  title_es: string;
  title_en: string;
  continent: string;
  country_es: string;
  country_en: string;
  category: 'natural' | 'archeo' | 'mixed' | 'hard_geo' | 'marine';
  biome_id: string | null;
  vibe_theme: 'forest' | 'archeo' | 'reef' | 'ice' | 'savanna' | null;
  lat: number;
  lng: number;
  elevation_m: number | null;
  summary_es: string;
  hero_image_url: string | null;
  publish_state: 'verde' | 'amarillo';
  updated_at: string;
}

interface GreenEdgeRow {
  id: string;
  source_id: string;
  target_id: string;
  relation_type: 'same_biome' | 'geological_twin' | 'cultural_corridor' | 'expedition_next';
  label_es: string | null;
  label_en: string | null;
  weight: number | null;
  publish_state: 'verde' | 'amarillo';
}

interface GreenDossierRow {
  slug: string;
  country: string;
  kind: 'parque' | 'region' | 'bioma';
  title_es: string;
  publish_state: 'verde' | 'amarillo';
  yellow_reasons: string[];
  hero_r2_key: string | null;
  updated_at: string;
}

interface GreenFlowNodeData extends Record<string, unknown> {
  row: GreenNodeRow;
  degree: number;
  selected: boolean;
  dimmed: boolean;
}

type StatusFilter = 'todos' | 'verde' | 'amarillo' | 'aislados';
type ReliefFilter = 'todos' | 'bajo' | 'medio' | 'alto' | 'sin_cota';

const GREEN_PUBLIC_BASE = 'https://green.thegreatpuzzleproject.com';

const CATEGORY_LABELS: Record<string, string> = {
  natural: 'Natural',
  archeo: 'Arqueológico',
  mixed: 'Mixto',
  hard_geo: 'Geología dura',
  marine: 'Marino'
};

const VIBE_LABELS: Record<string, string> = {
  forest: 'Bosque / Selva',
  archeo: 'Piedra / Ruina',
  reef: 'Arrecife / Costa',
  ice: 'Hielo / Glaciar',
  savanna: 'Sabana / Estepa'
};

const RELATION_LABELS_SHORT: Record<string, string> = {
  same_biome: 'Bioma igual',
  geological_twin: 'Gemelo geol.',
  cultural_corridor: 'Corredor',
  expedition_next: 'Próx. parada'
};

function slugifyCountry(str: string): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getReliefBucket(elevationM: number | null | undefined): Exclude<ReliefFilter, 'todos'> {
  if (elevationM === null || elevationM === undefined || Number.isNaN(Number(elevationM))) {
    return 'sin_cota';
  }
  const elev = Number(elevationM);
  if (elev < 300) return 'bajo';
  if (elev <= 1500) return 'medio';
  return 'alto';
}

function buildDossierUrl(row: GreenNodeRow, dossier?: GreenDossierRow, forcePreview?: boolean): string {
  const countrySlug = dossier?.country || slugifyCountry(row.country_es || row.country_en || 'argentina');
  const kind = dossier?.kind || 'parque';
  const basePath =
    kind === 'parque'
      ? `/es/parques/${encodeURIComponent(countrySlug)}/${encodeURIComponent(row.slug)}`
      : `/es/regiones/${encodeURIComponent(countrySlug)}/${encodeURIComponent(row.slug)}`;
  const isYellow = forcePreview ?? (dossier?.publish_state === 'amarillo' || row.publish_state === 'amarillo');
  return `${GREEN_PUBLIC_BASE}${basePath}${isYellow ? '?preview=amarillo' : ''}`;
}

const GreenGraphNode: React.FC<NodeProps> = ({ data }) => {
  const { row, degree, selected, dimmed } = data as GreenFlowNodeData;
  const isYellow = row.publish_state === 'amarillo';

  return (
    <div
      className={`w-[244px] rounded-xl border-2 px-3 py-2.5 text-left transition-all duration-150 shadow-xs ${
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
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2 !h-2 !bg-[var(--green-dot)] !border-none"
      />

      <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider">
        <span
          className={
            isYellow
              ? 'text-[var(--yellow-text)] font-semibold truncate'
              : 'text-[var(--green-text)] font-semibold truncate'
          }
        >
          {row.country_es} · {CATEGORY_LABELS[row.category] || row.category}
        </span>
        <span
          className={`inline-block h-2 w-2 shrink-0 rounded-full ${
            isYellow ? 'bg-[var(--yellow-dot)]' : 'bg-[var(--green-dot)]'
          }`}
        />
      </div>

      <div className="mt-1 text-[13px] font-semibold leading-snug text-[var(--cabina-text)] line-clamp-2">
        {row.title_es}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-[var(--cabina-text-muted)]">
        <span className="truncate">{row.biome_id || VIBE_LABELS[row.vibe_theme || ''] || row.continent}</span>
        <span className="shrink-0 text-[10px] tabular-nums text-[var(--cabina-text-secondary)]">
          {row.elevation_m !== null && row.elevation_m !== undefined ? `${Math.round(row.elevation_m)} m` : '—'} ·{' '}
          {degree}v
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!w-2 !h-2 !bg-[var(--green-dot)] !border-none"
      />
    </div>
  );
};

const NODE_TYPES = { greenNode: GreenGraphNode };

function computeHorizontalLayout(
  rows: GreenNodeRow[],
  edges: GreenEdgeRow[],
  degreeMap: Map<string, number>,
  selectedId: string | null,
  focusId: string | null,
  isDarkTheme: boolean
): { rfNodes: Node[]; rfEdges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    nodesep: 52,
    ranksep: 148,
    marginx: 36,
    marginy: 36
  });

  const nodeW = 248;
  const nodeH = 94;

  for (const r of rows) {
    g.setNode(r.id, { width: nodeW, height: nodeH });
  }

  const visibleIds = new Set(rows.map((r) => r.id));
  const validEdges = edges.filter((e) => visibleIds.has(e.source_id) && visibleIds.has(e.target_id));

  for (const e of validEdges) {
    g.setEdge(e.source_id, e.target_id);
  }

  dagre.layout(g);

  const connectedIds = new Set<string>();
  for (const e of validEdges) {
    connectedIds.add(e.source_id);
    connectedIds.add(e.target_id);
  }

  const focusNeighbors = new Set<string>();
  if (focusId) {
    focusNeighbors.add(focusId);
    for (const e of validEdges) {
      if (e.source_id === focusId) focusNeighbors.add(e.target_id);
      if (e.target_id === focusId) focusNeighbors.add(e.source_id);
    }
  }

  let maxConnectedY = 0;
  for (const id of connectedIds) {
    const pos = g.node(id);
    if (pos && pos.y + nodeH / 2 > maxConnectedY) {
      maxConnectedY = pos.y + nodeH / 2;
    }
  }

  const isolatedRows = rows.filter((r) => !connectedIds.has(r.id));
  const isolatedCols = Math.max(3, Math.ceil(Math.sqrt(Math.max(1, isolatedRows.length))));
  const isolatedStartY = connectedIds.size > 0 ? maxConnectedY + 118 : 40;

  const rfNodes: Node[] = rows.map((row) => {
    let x = 0;
    let y = 0;
    if (connectedIds.has(row.id)) {
      const pos = g.node(row.id);
      x = (pos?.x || 0) - nodeW / 2;
      y = (pos?.y || 0) - nodeH / 2;
    } else {
      const idx = isolatedRows.findIndex((ir) => ir.id === row.id);
      const col = idx % isolatedCols;
      const rIdx = Math.floor(idx / isolatedCols);
      x = 36 + col * (nodeW + 52);
      y = isolatedStartY + rIdx * (nodeH + 40);
    }

    const dimmed = Boolean(focusId && !focusNeighbors.has(row.id));

    return {
      id: row.id,
      type: 'greenNode',
      position: { x, y },
      data: {
        row,
        degree: degreeMap.get(row.id) || 0,
        selected: row.id === selectedId,
        dimmed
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

  const rfEdges: Edge[] = validEdges.map((e) => {
    const isYellow = e.publish_state === 'amarillo';
    const isAdjacentToFocus = Boolean(focusId && (e.source_id === focusId || e.target_id === focusId));
    const strokeColor = isYellow
      ? isAdjacentToFocus
        ? yellowStrokeFocus
        : yellowStrokeRest
      : isAdjacentToFocus
        ? greenStrokeFocus
        : greenStrokeRest;

    // Aristas legibles en reposo (claro 0.6 / noche 0.45) y marcadas al enfocar/seleccionar
    const restOpacity = isDarkTheme ? 0.45 : 0.6;
    const dimmedOpacity = isDarkTheme ? 0.14 : 0.18;
    const strokeOpacity = focusId ? (isAdjacentToFocus ? 1 : dimmedOpacity) : restOpacity;
    const shortRel = RELATION_LABELS_SHORT[e.relation_type] || e.relation_type;
    const activeLabel = e.label_es ? `${shortRel} · ${e.label_es}` : shortRel;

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

  return { rfNodes, rfEdges };
}

const GreenGrafoInner: React.FC = () => {
  const { fitView } = useReactFlow();

  const [themeMode, setThemeMode] = useState<string>(() =>
    typeof document !== 'undefined' ? document.documentElement.getAttribute('data-grafo-theme') || 'cozy' : 'cozy'
  );
  const [nodes, setNodes] = useState<GreenNodeRow[]>([]);
  const [edges, setEdges] = useState<GreenEdgeRow[]>([]);
  const [dossiers, setDossiers] = useState<GreenDossierRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
            if (applyInitialCountryDefault && match.country_es) {
              setCountryFilter(match.country_es);
            }
          }
        } else if (applyInitialCountryDefault && !showAllParam) {
          if (paisParam) {
            const matchedCountry = loadedNodes.find(
              (n) => slugifyCountry(n.country_es) === paisParam || n.country_es.toLowerCase() === paisParam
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

  const degreeMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of nodes) map.set(n.id, 0);
    for (const e of edges) {
      map.set(e.source_id, (map.get(e.source_id) || 0) + 1);
      map.set(e.target_id, (map.get(e.target_id) || 0) + 1);
    }
    return map;
  }, [nodes, edges]);

  const dossierBySlug = useMemo(() => {
    const map = new Map<string, GreenDossierRow>();
    for (const d of dossiers) map.set(d.slug, d);
    return map;
  }, [dossiers]);

  // Opciones dinámicas de los 6 filtros de Atlas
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
      if (statusFilter === 'aislados' && (degreeMap.get(n.id) || 0) !== 0) return false;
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
    degreeMap
  ]);

  const activeFocusId = hoveredNodeId || selectedNodeId;

  const { rfNodes, rfEdges } = useMemo(
    () => computeHorizontalLayout(filteredNodes, edges, degreeMap, selectedNodeId, activeFocusId, isDarkTheme),
    [filteredNodes, edges, degreeMap, selectedNodeId, activeFocusId, isDarkTheme]
  );

  useEffect(() => {
    if (rfNodes.length > 0) {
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
    loading,
    fitView
  ]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const selectedDossier = selectedNode ? dossierBySlug.get(selectedNode.slug) : undefined;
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
        return {
          edge: e,
          other: nodeById.get(otherId) || null
        };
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
      if ((degreeMap.get(n.id) || 0) === 0) aislados++;
    }
    return { total: nodes.length, verde, amarillo, aislados };
  }, [nodes, degreeMap]);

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

  return (
    <div className="cabina-green-flow min-h-[calc(100vh-3rem)] w-full max-w-full overflow-x-hidden bg-[var(--cabina-canvas)] text-[var(--cabina-text)] flex flex-col font-['Plus_Jakarta_Sans',sans-serif] transition-colors duration-200">
      {/* Barra superior de filtros Atlas Verde */}
      <div className="border-b border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] px-3 sm:px-5 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-[10.5px] uppercase tracking-[0.2em] text-[var(--green-text)] font-semibold">
              ATLAS VERDE
            </span>
            <h1 className="font-['Gloock',serif] text-lg sm:text-xl text-[var(--cabina-text)]">
              Green Grafo
            </h1>
            <span className="text-xs text-[var(--cabina-text-muted)] tabular-nums">
              {rfNodes.length}/{counts.total} nodos · {rfEdges.length} aristas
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

          <div className="flex flex-wrap items-center gap-1.5 max-w-full">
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

        {/* 6 filtros de Atlas */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={continentFilter}
            onChange={(e) => setContinentFilter(e.target.value)}
            aria-label="Filtrar por Territorio"
            className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2.5 py-1.5 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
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
            className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2.5 py-1.5 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
          >
            <option value="">Naturaleza: Todas</option>
            {filterOptions.categories.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c] || c}
              </option>
            ))}
          </select>

          <select
            value={biomeFilter}
            onChange={(e) => setBiomeFilter(e.target.value)}
            aria-label="Filtrar por Bioma"
            className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2.5 py-1.5 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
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
            className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2.5 py-1.5 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
          >
            <option value="">Vibe: Todos</option>
            {filterOptions.vibes.map((v) => (
              <option key={v} value={v}>
                {VIBE_LABELS[v] || v}
              </option>
            ))}
          </select>

          <select
            value={reliefFilter}
            onChange={(e) => setReliefFilter(e.target.value as ReliefFilter)}
            aria-label="Filtrar por Relieve"
            className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-2.5 py-1.5 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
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
            className="rounded-lg border border-[color:var(--green-border)] bg-[var(--cabina-input-bg)] px-2.5 py-1.5 text-xs text-[var(--cabina-text)] outline-none focus:border-[color:var(--green-accent)]"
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
              className="rounded-lg border border-[color:var(--green-border)] bg-[var(--green-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--green-text)] hover:bg-[var(--green-surface-hover)] cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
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

      {/* Lienzo React Flow + Panel lateral compacto */}
      <div className="relative flex-1 min-h-[68vh] flex">
        <div className="flex-1 relative">
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-[var(--cabina-text-muted)]">
              Cargando grafo de The Green Puzzle…
            </div>
          ) : rfNodes.length === 0 ? (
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
          ) : (
            <ReactFlow
              nodes={rfNodes}
              edges={rfEdges}
              nodeTypes={NODE_TYPES}
              onNodeClick={(_, node) => setSelectedNodeId(node.id)}
              onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)}
              onNodeMouseLeave={() => setHoveredNodeId(null)}
              onPaneClick={() => setSelectedNodeId(null)}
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
                  const row = (n.data as GreenFlowNodeData | undefined)?.row;
                  if (row?.publish_state === 'amarillo') return isDarkTheme ? '#D9A85B' : '#B87D24';
                  return isDarkTheme ? '#7AA892' : '#264D3E';
                }}
                maskColor={canvasPalette.mask}
              />
            </ReactFlow>
          )}
        </div>

        {/* Panel lateral compacto al seleccionar un nodo */}
        {selectedNode && (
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
                <h2 className="font-['Gloock',serif] text-lg text-[var(--cabina-text)] leading-snug">
                  {selectedNode.title_es}
                </h2>
                <div className="text-xs text-[var(--cabina-text-muted)]">
                  {selectedNode.country_es} · {selectedNode.continent}
                </div>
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
                  {CATEGORY_LABELS[selectedNode.category] || selectedNode.category}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--cabina-surface-subtle)] border border-[color:var(--cabina-border)] p-2">
                <div className="text-[var(--cabina-text-muted)]">Bioma</div>
                <div className="text-[var(--cabina-text)] font-medium truncate">{selectedNode.biome_id || '—'}</div>
              </div>
              <div className="rounded-lg bg-[var(--cabina-surface-subtle)] border border-[color:var(--cabina-border)] p-2">
                <div className="text-[var(--cabina-text-muted)]">Vibe</div>
                <div className="text-[var(--cabina-text)] font-medium">
                  {VIBE_LABELS[selectedNode.vibe_theme || ''] || selectedNode.vibe_theme || '—'}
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

            <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[color:var(--cabina-border)] text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPreviewSlug(selectedNode.slug)}
                className="text-[var(--green-text)] hover:underline cursor-pointer"
              >
                Ver vista previa
              </button>
              {!selectedIsYellow && (
                <a
                  href={buildDossierUrl(selectedNode, selectedDossier, false)}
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
                          {RELATION_LABELS_SHORT[edge.relation_type] || edge.relation_type}
                          {edge.label_es ? ` · ${edge.label_es}` : ''}
                        </div>
                      </button>
                    ) : null
                  )}
                </div>
              </div>
            )}
          </aside>
        )}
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
