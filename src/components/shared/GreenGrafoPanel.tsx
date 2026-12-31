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

const RELATION_LABELS: Record<string, string> = {
  same_biome: 'Mismo bioma',
  geological_twin: 'Gemelo geológico',
  cultural_corridor: 'Corredor cultural',
  expedition_next: 'Siguiente parada'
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
  const { row, degree, selected } = data as GreenFlowNodeData;
  const isYellow = row.publish_state === 'amarillo';

  return (
    <div
      className={`w-[236px] rounded-xl border-2 px-3 py-2.5 text-left transition-shadow shadow-md ${
        isYellow
          ? selected
            ? 'bg-[#2A2210] border-amber-300 shadow-amber-500/25'
            : 'bg-[#231E12] border-amber-400/80 hover:border-amber-300'
          : selected
            ? 'bg-[#142920] border-emerald-300 shadow-emerald-500/25'
            : 'bg-[#18211E] border-emerald-500/65 hover:border-emerald-400'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2 !h-2 !bg-emerald-300/80 !border-none"
      />

      <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider">
        <span className={isYellow ? 'text-amber-300 font-semibold truncate' : 'text-emerald-300 font-semibold truncate'}>
          {row.country_es} · {CATEGORY_LABELS[row.category] || row.category}
        </span>
        <span
          className={`inline-block h-2 w-2 shrink-0 rounded-full ${
            isYellow ? 'bg-amber-400' : 'bg-emerald-400'
          }`}
        />
      </div>

      <div className="mt-1 text-[13px] font-semibold leading-snug text-[#F5F3EE] line-clamp-2">
        {row.title_es}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-[#9FA4AE]">
        <span className="truncate">{row.biome_id || VIBE_LABELS[row.vibe_theme || ''] || row.continent}</span>
        <span className="shrink-0 text-[10px] text-[#CBD5E1]">
          {row.elevation_m !== null && row.elevation_m !== undefined ? `${Math.round(row.elevation_m)} m` : '—'} ·{' '}
          {degree}v
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!w-2 !h-2 !bg-emerald-300/80 !border-none"
      />
    </div>
  );
};

const NODE_TYPES = { greenNode: GreenGraphNode };

function computeHorizontalLayout(
  rows: GreenNodeRow[],
  edges: GreenEdgeRow[],
  degreeMap: Map<string, number>,
  selectedId: string | null
): { rfNodes: Node[]; rfEdges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    nodesep: 42,
    ranksep: 88,
    marginx: 32,
    marginy: 32
  });

  const nodeW = 240;
  const nodeH = 92;

  for (const r of rows) {
    g.setNode(r.id, { width: nodeW, height: nodeH });
  }

  const visibleIds = new Set(rows.map((r) => r.id));
  const validEdges = edges.filter((e) => visibleIds.has(e.source_id) && visibleIds.has(e.target_id));

  for (const e of validEdges) {
    g.setEdge(e.source_id, e.target_id);
  }

  dagre.layout(g);

  // Acomodar nodos aislados en una grilla ordenada debajo del bloque conectado para evitar una columna infinita
  const connectedIds = new Set<string>();
  for (const e of validEdges) {
    connectedIds.add(e.source_id);
    connectedIds.add(e.target_id);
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
  const isolatedStartY = connectedIds.size > 0 ? maxConnectedY + 110 : 40;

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
      x = 32 + col * (nodeW + 44);
      y = isolatedStartY + rIdx * (nodeH + 34);
    }

    return {
      id: row.id,
      type: 'greenNode',
      position: { x, y },
      data: {
        row,
        degree: degreeMap.get(row.id) || 0,
        selected: row.id === selectedId
      } satisfies GreenFlowNodeData
    };
  });

  const rfEdges: Edge[] = validEdges.map((e) => {
    const isYellow = e.publish_state === 'amarillo';
    return {
      id: e.id,
      source: e.source_id,
      target: e.target_id,
      label: e.label_es || RELATION_LABELS[e.relation_type] || e.relation_type,
      animated: isYellow,
      style: {
        stroke: isYellow ? '#F59E0B' : '#34D399',
        strokeWidth: isYellow ? 1.8 : 1.5,
        strokeDasharray: isYellow ? '5 4' : undefined
      },
      labelStyle: {
        fill: isYellow ? '#FDE68A' : '#A7F3D0',
        fontSize: 10,
        fontWeight: 500
      },
      labelBgStyle: {
        fill: '#14171A',
        fillOpacity: 0.88
      },
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 4,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: isYellow ? '#F59E0B' : '#34D399',
        width: 14,
        height: 14
      }
    };
  });

  return { rfNodes, rfEdges };
}

const GreenGrafoInner: React.FC = () => {
  const { fitView } = useReactFlow();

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
  const [authorizing, setAuthorizing] = useState<boolean>(false);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  const loadGraph = useCallback(async () => {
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
        const slugParam = (new URLSearchParams(window.location.search).get('slug') || '').trim().toLowerCase();
        if (slugParam) {
          const match = loadedNodes.find((n) => n.slug.toLowerCase() === slugParam);
          if (match) setSelectedNodeId(match.id);
        }
      }
    } catch {
      setError('Error de conexión al cargar /api/v1/green-graph.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGraph();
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

  const { rfNodes, rfEdges } = useMemo(
    () => computeHorizontalLayout(filteredNodes, edges, degreeMap, selectedNodeId),
    [filteredNodes, edges, degreeMap, selectedNodeId]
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

  return (
    <div className="min-h-[calc(100vh-3rem)] bg-[#14171A] text-[#E6E3DC] flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Barra superior de filtros Atlas Verde */}
      <div className="border-b border-emerald-500/20 bg-[#171B1E] px-3.5 sm:px-6 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[10.5px] uppercase tracking-[0.2em] text-emerald-400 font-semibold">
              ATLAS VERDE
            </span>
            <h1 className="font-['Gloock',serif] text-lg sm:text-xl text-[#F5F3EE]">
              Green Grafo
            </h1>
            <span className="text-xs text-[#9FA4AE]">
              {rfNodes.length}/{counts.total} nodos · {rfEdges.length} aristas
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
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
                className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer border ${
                  statusFilter === st.id
                    ? st.id === 'amarillo'
                      ? 'bg-[#3A2E14] text-amber-200 border-amber-400/60 font-semibold'
                      : 'bg-emerald-900/75 text-emerald-200 border-emerald-400/50 font-semibold'
                    : 'bg-[#121518] text-[#9CA3AF] border-white/10 hover:text-[#E5E7EB]'
                }`}
              >
                {st.label}
              </button>
            ))}

            <button
              type="button"
              onClick={loadGraph}
              className="rounded-full border border-white/10 bg-[#121518] px-3 py-1 text-[11.5px] text-[#CBD5E1] hover:bg-white/5 cursor-pointer"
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
            className="rounded-lg border border-white/10 bg-[#121518] px-2.5 py-1.5 text-xs text-[#E5E7EB] outline-none focus:border-emerald-400"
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
            className="rounded-lg border border-white/10 bg-[#121518] px-2.5 py-1.5 text-xs text-[#E5E7EB] outline-none focus:border-emerald-400"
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
            className="rounded-lg border border-white/10 bg-[#121518] px-2.5 py-1.5 text-xs text-[#E5E7EB] outline-none focus:border-emerald-400"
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
            className="rounded-lg border border-white/10 bg-[#121518] px-2.5 py-1.5 text-xs text-[#E5E7EB] outline-none focus:border-emerald-400"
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
            className="rounded-lg border border-white/10 bg-[#121518] px-2.5 py-1.5 text-xs text-[#E5E7EB] outline-none focus:border-emerald-400"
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
            className="rounded-lg border border-white/10 bg-[#121518] px-2.5 py-1.5 text-xs text-[#E5E7EB] outline-none focus:border-emerald-400"
          >
            <option value="">País: Todos</option>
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
              className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-2.5 py-1.5 text-xs text-emerald-200 hover:bg-emerald-900/50 cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        {toast && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">
            {toast}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-rose-500/60 bg-[#3B191E] px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>

      {/* Lienzo React Flow + Panel lateral compacto */}
      <div className="relative flex-1 min-h-[68vh] flex">
        <div className="flex-1 relative">
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-[#9FA4AE]">
              Cargando grafo de The Green Puzzle…
            </div>
          ) : rfNodes.length === 0 ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-[#9FA4AE] px-4 text-center">
              <div>No hay nodos que coincidan con estos filtros.</div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full border border-emerald-400/40 bg-emerald-950/50 px-4 py-1.5 text-xs font-semibold text-emerald-200 cursor-pointer"
                >
                  Restablecer filtros
                </button>
              )}
            </div>
          ) : (
            <ReactFlow
              nodes={rfNodes}
              edges={rfEdges}
              nodeTypes={NODE_TYPES}
              onNodeClick={(_, node) => setSelectedNodeId(node.id)}
              onPaneClick={() => setSelectedNodeId(null)}
              fitView
              minZoom={0.18}
              maxZoom={1.8}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#2A3234" gap={22} size={1.2} />
              <Controls className="!bg-[#1B2024] !border-white/10 !text-[#E5E7EB]" />
              <MiniMap
                nodeColor={(n) => {
                  const row = (n.data as GreenFlowNodeData | undefined)?.row;
                  return row?.publish_state === 'amarillo' ? '#F59E0B' : '#34D399';
                }}
                maskColor="rgba(16, 20, 22, 0.72)"
                className="!bg-[#171B1E] !border !border-white/10"
              />
            </ReactFlow>
          )}
        </div>

        {/* Panel lateral compacto al seleccionar un nodo */}
        {selectedNode && (
          <aside className="w-full sm:w-[340px] shrink-0 border-l border-white/10 bg-[#171B1E] p-4 overflow-y-auto space-y-3.5 shadow-2xl z-20">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full ${
                      selectedIsYellow ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                  />
                  <span
                    className={`text-[10.5px] font-semibold uppercase tracking-wider ${
                      selectedIsYellow ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {selectedIsYellow ? 'Zona Amarilla' : 'Verde (Oficial)'}
                  </span>
                  {selectedNode.wikidata_id && (
                    <span className="text-[10.5px] text-[#8E98A8] font-mono">{selectedNode.wikidata_id}</span>
                  )}
                </div>
                <h2 className="font-['Gloock',serif] text-lg text-[#F5F3EE] leading-snug">
                  {selectedNode.title_es}
                </h2>
                <div className="text-xs text-[#9FA4AE]">
                  {selectedNode.country_es} · {selectedNode.continent}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                aria-label="Cerrar panel"
                className="rounded-md px-2 py-1 text-xs text-[#9FA4AE] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                ×
              </button>
            </div>

            {selectedIsYellow && (
              <button
                type="button"
                disabled={authorizing}
                onClick={handleAuthorizeSelected}
                className="w-full rounded-full bg-emerald-400 hover:bg-emerald-300 py-2 text-xs font-bold text-[#072016] cursor-pointer disabled:opacity-50 transition-colors"
              >
                {authorizing ? 'Autorizando…' : 'ok-autorizo'}
              </button>
            )}

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg bg-[#121518] border border-white/5 p-2">
                <div className="text-[#8E98A8]">Naturaleza</div>
                <div className="text-[#E6E3DC] font-medium">
                  {CATEGORY_LABELS[selectedNode.category] || selectedNode.category}
                </div>
              </div>
              <div className="rounded-lg bg-[#121518] border border-white/5 p-2">
                <div className="text-[#8E98A8]">Bioma</div>
                <div className="text-[#E6E3DC] font-medium truncate">{selectedNode.biome_id || '—'}</div>
              </div>
              <div className="rounded-lg bg-[#121518] border border-white/5 p-2">
                <div className="text-[#8E98A8]">Vibe</div>
                <div className="text-[#E6E3DC] font-medium">
                  {VIBE_LABELS[selectedNode.vibe_theme || ''] || selectedNode.vibe_theme || '—'}
                </div>
              </div>
              <div className="rounded-lg bg-[#121518] border border-white/5 p-2">
                <div className="text-[#8E98A8]">Relieve / Coords</div>
                <div className="text-[#E6E3DC] font-medium">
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
              <p className="text-xs leading-relaxed text-[#CBD5E1]">{selectedNode.summary_es}</p>
            )}

            {selectedIsYellow && selectedDossier?.yellow_reasons && selectedDossier.yellow_reasons.length > 0 && (
              <div className="rounded-lg border border-amber-500/45 bg-[#292111] p-3 space-y-1">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-300">
                  Motivos Zona Amarilla
                </div>
                <ul className="list-disc pl-4 text-[11.5px] text-amber-100 space-y-1">
                  {selectedDossier.yellow_reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-white/10 text-xs font-semibold">
              <a
                href={buildDossierUrl(selectedNode, selectedDossier, selectedIsYellow)}
                target="_blank"
                rel="noopener noreferrer"
                className={selectedIsYellow ? 'text-amber-300 hover:underline' : 'text-emerald-300 hover:underline'}
              >
                {selectedIsYellow ? 'Vista previa amarilla ↗' : 'Abrir página HTML ↗'}
              </a>
              <a
                href="/tgp-app/informes/?destino=green"
                className="text-[#9CA3AF] hover:text-emerald-200 hover:underline"
              >
                Informes Green
              </a>
            </div>

            {selectedNeighbors.length > 0 && (
              <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8E98A8]">
                  Vínculos ({selectedNeighbors.length})
                </div>
                <div className="space-y-1">
                  {selectedNeighbors.map(({ edge, other }) =>
                    other ? (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => setSelectedNodeId(other.id)}
                        className="w-full text-left rounded-lg border border-white/5 bg-[#121518] hover:border-emerald-400/40 px-2.5 py-1.5 text-xs transition cursor-pointer"
                      >
                        <div className="font-medium text-[#E6E3DC] truncate">{other.title_es}</div>
                        <div className="text-[10.5px] text-[#8E98A8]">
                          {edge.label_es || RELATION_LABELS[edge.relation_type] || edge.relation_type}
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
    </div>
  );
};

export const GreenGrafoPanel: React.FC = () => (
  <ReactFlowProvider>
    <GreenGrafoInner />
  </ReactFlowProvider>
);
