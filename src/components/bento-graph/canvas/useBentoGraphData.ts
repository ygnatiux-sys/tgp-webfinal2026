// src/components/bento-graph/canvas/useBentoGraphData.ts
import { useState, useEffect, useRef, useMemo } from 'react';
import * as d3 from 'd3';
import {
  SEED_HUBS,
  SEED_NODES,
  SEED_EDGES,
  parseNodeTopics,
  type BentoHub,
  type BentoNode,
  type BentoEdge,
  type BentoReport,
  type BentoSala
} from '../../../lib/bentoGraphDb';
import {
  computeMindmapLayout,
  type ClusterContainer,
  type MindmapSubLayout,
  type VisualNode,
  type VisualEdge
} from '../layouts/mindmapLayout';
import { computeOrbitalLayout } from '../layouts/orbitalLayout';
import { computeLineageLayout } from '../layouts/lineageLayout';
import { computeTimelineLayout } from '../layouts/timelineLayout';
import { resolveCityAnchor } from '../../../lib/geoCoordinates';
import {
  normalizeConnectorAndCategory,
  getEdgeStrokeWidth,
  type EdgeCategory
} from '../../../lib/graphOntology';
import {
  analyzeIntellectualNetwork,
  computeClusterHulls
} from '../../../lib/graphAnalyzer';
import type { CanvasViewMode } from '../BentoGraphCanvas';
import {
  DEFAULT_ROOM_FILTERS,
  OTHER_REGIONS_KEY,
  type DynamicRoomFacets,
  type RoomFilterState
} from './BentoFiltersPopover';

function resolveEpochBand(node: BentoNode): { label: string; sortKey: number } | null {
  const rawEp = String(node.epoch || '')
    .replace(/\([^)]*\)/g, '')
    .trim();
  let yr: number | null =
    typeof node.year_start === 'number' && Number.isFinite(node.year_start) ? node.year_start : null;
  if (yr === null && rawEp) {
    const neg = rawEp.match(/(-?\d{3,4})\s*(a\.?\s*c\.?|bce)/i);
    if (neg) yr = -Math.abs(parseInt(neg[1], 10));
    else {
      const m = rawEp.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
      if (m) yr = parseInt(m[1], 10);
    }
  }
  if (yr !== null) {
    if (yr <= -3000) return { label: 'Predinástico / Neolítico', sortKey: -3500 };
    if (yr <= -1200) return { label: 'Edad del Bronce', sortKey: -2000 };
    if (yr < 500) return { label: 'Antigüedad / Edad del Hierro', sortKey: -500 };
    if (yr < 1500) return { label: 'Edad Media (s. V–XV)', sortKey: 1200 };
    if (yr < 1700) return { label: 'Siglos XVI–XVII', sortKey: 1600 };
    if (yr < 1800) return { label: 'Siglo XVIII (Ilustración)', sortKey: 1750 };
    if (yr < 1900) return { label: 'Siglo XIX', sortKey: 1850 };
    if (yr < 2000) return { label: 'Siglo XX', sortKey: 1950 };
    return { label: 'Siglo XXI / Presente', sortKey: 2015 };
  }
  if (!rawEp) return null;
  if (/predin[aá]stic|neol[ií]tic/i.test(rawEp)) return { label: 'Predinástico / Neolítico', sortKey: -3500 };
  if (/bronce|shang|sanxingdui|fara[oó]nic/i.test(rawEp)) return { label: 'Edad del Bronce', sortKey: -2000 };
  if (/hierro|woodland|antig[uü]edad|cl[aá]sic/i.test(rawEp)) return { label: 'Antigüedad / Edad del Hierro', sortKey: -500 };
  if (/media|medieval/i.test(rawEp)) return { label: 'Edad Media (s. V–XV)', sortKey: 1200 };
  if (/moderna|renacimiento|barroco|thule/i.test(rawEp)) return { label: 'Siglos XVI–XVII', sortKey: 1600 };
  return { label: rawEp.slice(0, 28), sortKey: 9000 };
}

function normalizeRegionName(raw?: string | null): string {
  const first = String(raw || '')
    .split(/[/,;·]/)
    .map((s) => s.trim())
    .find(Boolean);
  if (!first) return '';
  const low = first.toLowerCase().replace(/\./g, '').trim();
  if (low === 'ee uu' || low === 'eeuu' || low === 'usa' || low === 'us' || low === 'united states' || low === 'estados unidos') {
    return 'Estados Unidos';
  }
  if (low === 'uk' || low === 'reino unido' || low === 'inglaterra' || low === 'gran bretaña' || low === 'escocia' || low === 'británico') {
    return 'Reino Unido';
  }
  if (low === 'mexico' || low === 'méxico') return 'México';
  if (low === 'peru' || low === 'perú') return 'Perú';
  if (low === 'italia' || low === 'italy') return 'Italia';
  if (low === 'francia' || low === 'france') return 'Francia';
  if (low === 'alemania' || low === 'germany') return 'Alemania';
  if (low === 'egipto' || low === 'egypt') return 'Egipto';
  if (low === 'rusia' || low === 'russia') return 'Rusia';
  if (low === 'españa' || low === 'spain') return 'España';
  if (low === 'suecia' || low === 'sweden') return 'Suecia';
  if (low === 'suiza' || low === 'switzerland') return 'Suiza';
  if (low === 'argentina') return 'Argentina';
  if (low === 'china' || low === 'sichuan') return 'China';
  return first;
}

export type GrafoEstatutoMode = 'canonico' | 'semilla_chat' | 'todos';

export interface PuzzleScopeOverride {
  slug: string;
  title: string;
  nodes: BentoNode[];
  edges: BentoEdge[];
}

interface UseBentoGraphDataProps {
  initialHubs?: BentoHub[];
  initialNodes?: BentoNode[];
  initialEdges?: BentoEdge[];
  initialReports?: BentoReport[];
  activeHubId?: string;
  puzzleScope?: PuzzleScopeOverride | null;
}

export function useBentoGraphData({
  initialHubs = [],
  initialNodes = [],
  initialEdges = [],
  initialReports = [],
  activeHubId,
  puzzleScope = null
}: UseBentoGraphDataProps) {
  const [salas, setSalas] = useState<BentoSala[]>([
    {
      id: 'sala-transmision-hermetismo',
      slug: 'transmision-y-hermetismo',
      titulo: 'Transmisión del Saber y Hermetismo',
      subtitulo: 'De Toledo y Palermo al barroco hermético y la revolución científica',
      acceso: 'publica',
      orden: 1,
      ecosystem_links: []
    },
    {
      id: 'sala-civilizaciones-territorios',
      slug: 'civilizaciones-y-territorios',
      titulo: 'Civilizaciones y Territorios Antiguos',
      subtitulo: 'Geohistoria, centros rituales y confederaciones precolombinas',
      acceso: 'publica',
      orden: 2,
      ecosystem_links: []
    },
    {
      id: 'sala-genealogias-heterodoxas',
      slug: 'genealogias-heterodoxas',
      titulo: 'Genealogías Alternativas e Historia del Mito',
      subtitulo: 'De Babel y la Atlántida a la arqueología prohibida del siglo XX',
      acceso: 'publica',
      orden: 3,
      ecosystem_links: []
    }
  ]);
  const [hubs, setHubs] = useState<BentoHub[]>(initialHubs.length > 0 ? initialHubs : SEED_HUBS);
  const [nodes, setNodes] = useState<BentoNode[]>(initialNodes.length > 0 ? initialNodes : SEED_NODES);
  const [edges, setEdges] = useState<BentoEdge[]>(initialEdges.length > 0 ? initialEdges : SEED_EDGES);
  const [, setReports] = useState<BentoReport[]>(initialReports);

  // Selector de Universo / Hub Histórico (Aislamiento Macro de Época)
  const [currentHubId, setCurrentHubId] = useState<string | undefined>(activeHubId);
  const [viewMode, setViewMode] = useState<CanvasViewMode>('mindmap');

  // V3: Filtro Dinámico Multi-Tema (Píldoras de Saberes) + Modo Híbrido Fondo Geo 1:1
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [showGeoBackdrop, setShowGeoBackdrop] = useState<boolean>(false);
  const [geoFocusHubId, setGeoFocusHubId] = useState<string | undefined>(undefined);

  // Menús desplegables
  const [isTopicsMenuOpen, setIsTopicsMenuOpen] = useState<boolean>(false);
  const [isRelationsMenuOpen, setIsRelationsMenuOpen] = useState<boolean>(false);
  const [isFiltersMenuOpen, setIsFiltersMenuOpen] = useState<boolean>(false);
  const [roomFilters, setRoomFilters] = useState<RoomFilterState>(DEFAULT_ROOM_FILTERS);
  const [isolatedNodeIds, setIsolatedNodeIds] = useState<string[] | null>(null);
  const [focusedEdgeId, setFocusedEdgeId] = useState<string | null>(null);
  const topicsMenuRef = useRef<HTMLDivElement | null>(null);
  const relationsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (topicsMenuRef.current && !topicsMenuRef.current.contains(e.target as Node)) {
        setIsTopicsMenuOpen(false);
      }
      if (relationsMenuRef.current && !relationsMenuRef.current.contains(e.target as Node)) {
        setIsRelationsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Filtros semánticos, Capas Encendibles (Analítica / Analógica) y Clústeres
  const [categoryFilter, setCategoryFilter] = useState<EdgeCategory | 'ALL'>('ALL');
  const [selectedRelationType, setSelectedRelationType] = useState<string | null>(null);
  const [showAnaliticaLayer, setShowAnaliticaLayer] = useState<boolean>(true);
  const [showAnalogicaLayer, setShowAnalogicaLayer] = useState<boolean>(true);
  const [showClusterHulls, setShowClusterHulls] = useState<boolean>(true);

  // LOD y Filtro Temporal
  const [zoomScale, setZoomScale] = useState<number>(0.86);
  const [mindmapSubLayout, setMindmapSubLayout] = useState<MindmapSubLayout>('compact');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [showTimeFilter, setShowTimeFilter] = useState<boolean>(false);
  const [timeMinYear, setTimeMinYear] = useState<number>(1100);
  const [timeMaxYear, setTimeMaxYear] = useState<number>(1750);

  // Panel Lateral Izquierdo
  const [selectedEntity, setSelectedEntity] = useState<VisualNode | null>(null);
  const [activeCarouselIdx, setActiveCarouselIdx] = useState<number>(0);

  // Arista en Hover
  const [hoveredEdge, setHoveredEdge] = useState<{
    edge: VisualEdge;
    category: EdgeCategory;
    relationType: string;
    weight: number;
    x: number;
    y: number;
  } | null>(null);

  // Nodos colapsados
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  // Referencias Zoom D3
  const svgRef = useRef<SVGSVGElement | null>(null);
  const gRef = useRef<SVGGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);

  // Carril Vivero (Oficial | Vivero | Fantasmas) — inicializado desde ?estatuto=
  const [estatutoMode, setEstatutoModeState] = useState<GrafoEstatutoMode>(() => {
    if (typeof window === 'undefined') return 'canonico';
    const raw = (new URLSearchParams(window.location.search).get('estatuto') || '').trim().toLowerCase();
    if (raw === 'todos' || raw === 'semilla_chat' || raw === 'canonico') return raw;
    return 'canonico';
  });

  // Cargar datos en vivo + función reutilizable tras plantar en Aduana IA
  const reloadGraph = (overrideEstatuto?: GrafoEstatutoMode) => {
    const mode = overrideEstatuto || estatutoMode;
    fetch(`/api/bento-graph/nodes?estatuto=${encodeURIComponent(mode)}`, { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        if (!data.ok) return;
        if (Array.isArray(data.salas) && data.salas.length > 0) {
          setSalas(data.salas);
        }
        if (mode === 'semilla_chat') {
          setHubs(data.hubs?.length ? data.hubs : SEED_HUBS);
          setNodes(Array.isArray(data.nodes) ? data.nodes : []);
          setEdges(Array.isArray(data.edges) ? data.edges : []);
          setReports(data.reports || []);
        } else if ((data.nodes && data.nodes.length > 0) || (data.hubs && data.hubs.length > 0)) {
          setHubs(data.hubs?.length ? data.hubs : SEED_HUBS);
          setNodes(data.nodes?.length ? data.nodes : SEED_NODES);
          setEdges(data.edges?.length ? data.edges : SEED_EDGES);
          setReports(data.reports || []);
        }
      })
      .catch(console.error);
  };

  const setEstatutoMode = (nextMode: GrafoEstatutoMode) => {
    setEstatutoModeState(nextMode);
    setSelectedEntity(null);
    reloadGraph(nextMode);
  };

  const promoteEntity = async (
    entityType: 'node' | 'edge',
    id: string
  ): Promise<{ ok: boolean; error?: string; promotedNodeIds?: string[] }> => {
    try {
      const res = await fetch('/api/bento-graph/promote', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityType, id })
      });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        return { ok: false, error: data?.error || `Error HTTP ${res.status}` };
      }

      const promotedNodes = new Set<string>(Array.isArray(data.promotedNodeIds) ? data.promotedNodeIds : []);
      if (entityType === 'node') promotedNodes.add(id);

      setNodes((prev) =>
        prev.map((n) =>
          promotedNodes.has(n.id) ? { ...n, estatuto_grafo: 'canonico', status: 'grounded' } : n
        )
      );
      if (entityType === 'edge') {
        setEdges((prev) =>
          prev.map((e) => (e.id === id ? { ...e, estatuto_grafo: 'canonico' } : e))
        );
      }
      setSelectedEntity((prev) => {
        if (!prev || !promotedNodes.has(prev.id)) return prev;
        return {
          ...prev,
          rawNode: prev.rawNode ? { ...prev.rawNode, estatuto_grafo: 'canonico', status: 'grounded' } : prev.rawNode
        };
      });
      return { ok: true, promotedNodeIds: Array.from(promotedNodes) };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Error de red al ascender entidad.' };
    }
  };

  useEffect(() => {
    reloadGraph('canonico');
  }, []);

  // Sincronización con barra superior
  useEffect(() => {
    const onSelectHubEvent = (e: Event) => {
      const custom = e as CustomEvent;
      const nextHubId = custom.detail?.hubId || undefined;
      setCurrentHubId(nextHubId);
      setGeoFocusHubId(nextHubId);
      setSelectedTopics([]);
      setSelectedEntity(null);
    };
    window.addEventListener('tgp:select-hub', onSelectHubEvent);
    return () => window.removeEventListener('tgp:select-hub', onSelectHubEvent);
  }, []);

  const handleSelectHub = (nextHubId?: string) => {
    setCurrentHubId(nextHubId);
    setGeoFocusHubId(nextHubId);
    setSelectedTopics([]);
    setSelectedEntity(null);
    window.dispatchEvent(
      new CustomEvent('tgp:hub-changed', { detail: { hubId: nextHubId } })
    );
  };

  const puzzleVirtualHubId = puzzleScope ? `hub-puzzle-${puzzleScope.slug}` : undefined;
  const effectiveHubId = puzzleVirtualHubId || currentHubId;

  // Al cambiar de sala/puzzle, reiniciar filtros específicos de sala para evitar pantalla vacía
  useEffect(() => {
    setRoomFilters((prev) => ({
      ...DEFAULT_ROOM_FILTERS,
      selectionBehavior: prev.selectionBehavior,
      hideEdgeLabelsAtRest: prev.hideEdgeLabelsAtRest
    }));
    setIsolatedNodeIds(null);
    setFocusedEdgeId(null);
    setCategoryFilter('ALL');
    setSelectedRelationType(null);
  }, [effectiveHubId]);

  const clearRoomFilters = () => {
    setRoomFilters(DEFAULT_ROOM_FILTERS);
    setIsolatedNodeIds(null);
    setFocusedEdgeId(null);
    setCategoryFilter('ALL');
    setSelectedRelationType(null);
    setSelectedTopics([]);
    setShowAnaliticaLayer(true);
    setShowAnalogicaLayer(true);
  };

  const hubScopedNodes = useMemo(() => {
    if (puzzleScope && puzzleVirtualHubId) {
      return puzzleScope.nodes.map((n) => ({
        ...n,
        hub_id: puzzleVirtualHubId,
        hub_ids: [puzzleVirtualHubId]
      }));
    }
    if (!currentHubId) return nodes;
    return nodes.filter((n) => n.hub_id === currentHubId || (Array.isArray(n.hub_ids) && n.hub_ids.includes(currentHubId)));
  }, [puzzleScope, puzzleVirtualHubId, nodes, currentHubId]);

  const hubScopedNodeIds = useMemo(() => new Set(hubScopedNodes.map((n) => n.id)), [hubScopedNodes]);
  const baseEdges = puzzleScope ? puzzleScope.edges : edges;
  const hubScopedEdges = useMemo(
    () => baseEdges.filter((e) => hubScopedNodeIds.has(e.source_id) && hubScopedNodeIds.has(e.target_id)),
    [baseEdges, hubScopedNodeIds]
  );

  // Facetas dinámicas derivadas de los datos reales de la sala actual (épocas agrupadas + regiones normalizadas)
  const dynamicRoomFacets = useMemo<DynamicRoomFacets>(() => {
    const relMap = new Map<string, number>();
    const weightSet = new Set<number>();
    for (const e of hubScopedEdges) {
      const code = String(e.relation_type || 'DERIVA_DE').toUpperCase();
      relMap.set(code, (relMap.get(code) || 0) + 1);
      const w = Number(e.weight ?? 1);
      if (Number.isFinite(w)) weightSet.add(Number(w.toFixed(1)));
    }
    const epochMap = new Map<string, { count: number; sortKey: number }>();
    const regionMap = new Map<string, number>();
    for (const n of hubScopedNodes) {
      const band = resolveEpochBand(n);
      if (band) {
        const prev = epochMap.get(band.label);
        epochMap.set(band.label, { count: (prev?.count || 0) + 1, sortKey: band.sortKey });
      }
      const rg = normalizeRegionName(n.region || n.city_name);
      if (rg) regionMap.set(rg, (regionMap.get(rg) || 0) + 1);
    }

    const allRegions = Array.from(regionMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'));

    // Mostrar primero regiones con >= 2 nodos; si hay muchas únicas (> 3), agrupar las de 1 nodo en "Otras regiones"
    const multiRegions = allRegions.filter((r) => r.count >= 2);
    const singleRegions = allRegions.filter((r) => r.count === 1);
    const collapseSingles = multiRegions.length > 0 && singleRegions.length > 3;

    return {
      relationTypes: Array.from(relMap.entries())
        .map(([code, count]) => ({ code, count }))
        .sort((a, b) => b.count - a.count),
      uniqueWeights: Array.from(weightSet).sort((a, b) => a - b),
      epochs: Array.from(epochMap.entries())
        .map(([label, meta]) => ({ label, count: meta.count, sortKey: meta.sortKey }))
        .sort((a, b) => a.sortKey - b.sortKey),
      regions: collapseSingles ? multiRegions : allRegions,
      otherRegionLabels: collapseSingles ? singleRegions.map((r) => r.label) : []
    };
  }, [hubScopedNodes, hubScopedEdges]);

  // Grados y nodos con cita/fuente en la sala actual
  const roomNodeStats = useMemo(() => {
    const degree = new Map<string, number>();
    const citedNodes = new Set<string>();
    for (const e of hubScopedEdges) {
      degree.set(e.source_id, (degree.get(e.source_id) || 0) + 1);
      degree.set(e.target_id, (degree.get(e.target_id) || 0) + 1);
      if ((e.book_or_source_title || e.evidence_book || e.evidence_note || '').trim()) {
        citedNodes.add(e.source_id);
        citedNodes.add(e.target_id);
      }
    }
    return { degree, citedNodes };
  }, [hubScopedEdges]);

  // Contador EXCLUSIVO de filtros dentro del popover Filtros (sin mezclar el selector externo Conexiones)
  const activeRoomFiltersCount = useMemo(() => {
    let c = 0;
    if (roomFilters.selectionBehavior === 'hide') c++;
    if (roomFilters.hideEdgeLabelsAtRest) c++;
    if (roomFilters.minWeight !== null) c++;
    if (roomFilters.onlyBridgeOrCentral) c++;
    if (roomFilters.selectedEpochs.length > 0) c += roomFilters.selectedEpochs.length;
    if (roomFilters.selectedRegions.length > 0) c += roomFilters.selectedRegions.length;
    if (roomFilters.onlyWithImage) c++;
    if (roomFilters.onlyWithCitation) c++;
    if (isolatedNodeIds && isolatedNodeIds.length > 0) c++;
    return c;
  }, [roomFilters, isolatedNodeIds]);

  const availableTopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const node of hubScopedNodes) {
      const tList = parseNodeTopics(node);
      for (const t of tList) {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count);
  }, [hubScopedNodes]);

  // Primero filtramos aristas por capa (Analítica / Analógica), tipo de vínculo (Conexiones) y peso mínimo
  const preFilteredEdges = useMemo(() => {
    return hubScopedEdges.filter((e) => {
      const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
      const edgeLayer = e.layer === 'analogica' || norm.layer === 'analogica' ? 'analogica' : 'analitica';
      if (edgeLayer === 'analitica' && !showAnaliticaLayer) return false;
      if (edgeLayer === 'analogica' && !showAnalogicaLayer) return false;
      if (selectedRelationType) {
        const code = String(e.relation_type || 'DERIVA_DE').toUpperCase();
        if (code !== selectedRelationType) return false;
      }
      if (categoryFilter !== 'ALL' && norm.category !== categoryFilter) {
        return false;
      }
      if (roomFilters.minWeight !== null) {
        const w = Number(e.weight ?? 1);
        if (w < roomFilters.minWeight) return false;
      }
      return true;
    });
  }, [
    hubScopedEdges,
    showAnaliticaLayer,
    showAnalogicaLayer,
    selectedRelationType,
    categoryFilter,
    roomFilters.minWeight
  ]);

  const hasEdgeFilterActive =
    !showAnaliticaLayer ||
    !showAnalogicaLayer ||
    Boolean(selectedRelationType) ||
    categoryFilter !== 'ALL' ||
    roomFilters.minWeight !== null;

  const filteredNodes = useMemo(() => {
    let result = hubScopedNodes;

    if (isolatedNodeIds && isolatedNodeIds.length > 0) {
      const isoSet = new Set(isolatedNodeIds);
      result = result.filter((n) => isoSet.has(n.id));
    }

    if (selectedTopics.length > 0) {
      result = result.filter((node) => {
        const nodeT = parseNodeTopics(node);
        return selectedTopics.some((st) => nodeT.includes(st));
      });
    }

    // Al apagar Analítica/Analógica o elegir relación/peso, acotar también nodos participantes (afecta Árbol, Radial y Bento)
    if (hasEdgeFilterActive) {
      const connectedByAllowedEdges = new Set<string>();
      for (const e of preFilteredEdges) {
        connectedByAllowedEdges.add(e.source_id);
        connectedByAllowedEdges.add(e.target_id);
      }
      result = result.filter((n) => connectedByAllowedEdges.has(n.id));
    }

    if (roomFilters.selectedEpochs.length > 0) {
      result = result.filter((n) => {
        const b = resolveEpochBand(n);
        return Boolean(b && roomFilters.selectedEpochs.includes(b.label));
      });
    }

    if (roomFilters.selectedRegions.length > 0) {
      const otherSet = new Set(dynamicRoomFacets.otherRegionLabels);
      result = result.filter((n) => {
        const rg = normalizeRegionName(n.region || n.city_name);
        if (!rg) return false;
        if (roomFilters.selectedRegions.includes(rg)) return true;
        if (roomFilters.selectedRegions.includes(OTHER_REGIONS_KEY) && otherSet.has(rg)) return true;
        return false;
      });
    }

    if (roomFilters.onlyWithImage) {
      result = result.filter((n) => Boolean(n.primary_image_url && String(n.primary_image_url).trim()));
    }

    if (roomFilters.onlyWithCitation) {
      result = result.filter((n) => roomNodeStats.citedNodes.has(n.id));
    }

    if (roomFilters.onlyBridgeOrCentral) {
      const degrees = result.map((n) => roomNodeStats.degree.get(n.id) || 0);
      const maxDeg = degrees.length ? Math.max(...degrees) : 0;
      const threshold = maxDeg >= 3 ? 2 : 1;
      result = result.filter((n) => (roomNodeStats.degree.get(n.id) || 0) >= threshold);
    }

    return result;
  }, [
    hubScopedNodes,
    isolatedNodeIds,
    selectedTopics,
    hasEdgeFilterActive,
    preFilteredEdges,
    roomFilters,
    dynamicRoomFacets.otherRegionLabels,
    roomNodeStats
  ]);

  const filteredNodeIds = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes]);

  const filteredEdges = useMemo(
    () =>
      preFilteredEdges.filter(
        (e) => filteredNodeIds.has(e.source_id) && filteredNodeIds.has(e.target_id)
      ),
    [preFilteredEdges, filteredNodeIds]
  );

  const filteredHubs = useMemo(() => {
    if (puzzleScope && puzzleVirtualHubId) {
      return [
        {
          id: puzzleVirtualHubId,
          slug: puzzleScope.slug,
          title: puzzleScope.title,
          type: 'hub'
        } as unknown as BentoHub
      ];
    }
    if (!currentHubId) return hubs;
    const single = hubs.find((h) => h.id === currentHubId);
    return single ? [single] : hubs;
  }, [puzzleScope, puzzleVirtualHubId, hubs, currentHubId]);

  const networkAnalysis = useMemo(
    () =>
      analyzeIntellectualNetwork(filteredNodes, filteredEdges, {
        useHermeticLabels: !puzzleScope || puzzleScope.slug === 'transmision-y-hermetismo'
      }),
    [filteredNodes, filteredEdges, puzzleScope]
  );

  const backdropMapNodes = useMemo(() => {
    if (!effectiveHubId) return filteredNodes;
    const inHub = filteredNodes.filter((n) => n.hub_id === effectiveHubId);
    return inHub.length > 0 ? inHub : filteredNodes;
  }, [filteredNodes, effectiveHubId]);

  const edgeWeightScale = useMemo(
    () => (w: number) => getEdgeStrokeWidth(w),
    []
  );

  // Zoom D3 Setup
  useEffect(() => {
    if (!svgRef.current || !gRef.current) return;

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.15, 3.5])
      .on('zoom', (event) => {
        if (gRef.current) {
          d3.select(gRef.current).attr('transform', event.transform);
          setZoomScale(event.transform.k);
        }
      });

    d3.select(svgRef.current).call(zoom);
    zoomBehaviorRef.current = zoom;

    d3.select(svgRef.current).call(
      zoom.transform,
      d3.zoomIdentity.translate(80, 125).scale(0.84)
    );
  }, [viewMode, effectiveHubId]);

  const handleZoomIn = () => {
    if (svgRef.current && zoomBehaviorRef.current) {
      d3.select(svgRef.current).transition().duration(250).call(zoomBehaviorRef.current.scaleBy, 1.25);
    }
  };

  const handleZoomOut = () => {
    if (svgRef.current && zoomBehaviorRef.current) {
      d3.select(svgRef.current).transition().duration(250).call(zoomBehaviorRef.current.scaleBy, 0.8);
    }
  };

  const handleCenter = (duration = 400) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    if (visualNodes.length === 0) {
      d3.select(svgRef.current)
        .transition()
        .duration(duration)
        .call(zoomBehaviorRef.current.transform, d3.zoomIdentity.translate(80, 125).scale(0.84));
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const vn of visualNodes) {
      minX = Math.min(minX, vn.x);
      minY = Math.min(minY, vn.y);
      maxX = Math.max(maxX, vn.x + vn.width);
      maxY = Math.max(maxY, vn.y + vn.height);
    }
    for (const box of clusterContainers) {
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.width);
      maxY = Math.max(maxY, box.y + box.height);
    }

    const contentW = Math.max(120, maxX - minX);
    const contentH = Math.max(120, maxY - minY + 56);
    const pad = 0.14;
    const availW = rect.width * (1 - pad * 2);
    const availH = (rect.height - 44) * (1 - pad * 2);
    const scale = Math.min(1.15, Math.max(0.22, Math.min(availW / contentW, availH / contentH)));
    const tx = rect.width / 2 - (minX + contentW / 2) * scale;
    const ty = (rect.height - 32) / 2 - (minY + contentH / 2) * scale;

    d3.select(svgRef.current)
      .transition()
      .duration(duration)
      .call(zoomBehaviorRef.current.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
  };

  const toggleCollapse = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      const willExpand = next.has(id);
      if (willExpand) {
        next.delete(id);
        if (id.startsWith('hub-')) {
          setGeoFocusHubId(id);
        }
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleTopicPill = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  // Layouts
  let visualNodes: VisualNode[] = [];
  let visualEdges: VisualEdge[] = [];
  let clusterContainers: ClusterContainer[] = [];
  let timelineDecades: { decade: string; x: number }[] = [];

  if (viewMode === 'mindmap') {
    const res = computeMindmapLayout(
      filteredHubs,
      filteredNodes,
      filteredEdges,
      collapsedIds,
      effectiveHubId,
      mindmapSubLayout,
      {
        hideEmptyHubs: roomFilters.selectionBehavior === 'hide',
        hasActiveFilters: activeRoomFiltersCount > 0 || hasEdgeFilterActive
      }
    );
    visualNodes = res.visualNodes;
    visualEdges = res.visualEdges;
    clusterContainers = res.clusterContainers;
  } else if (viewMode === 'orbital') {
    const res = computeOrbitalLayout(filteredHubs, filteredNodes, filteredEdges, effectiveHubId);
    visualNodes = res.visualNodes;
    visualEdges = res.visualEdges;
  } else if (viewMode === 'lineage') {
    const res = computeLineageLayout(filteredHubs, filteredNodes, filteredEdges, effectiveHubId);
    visualNodes = res.visualNodes;
    visualEdges = res.visualEdges;
  } else if (viewMode === 'timeline') {
    const res = computeTimelineLayout(filteredHubs, filteredNodes, filteredEdges, effectiveHubId);
    visualNodes = res.visualNodes;
    visualEdges = res.visualEdges;
    timelineDecades = res.timelineDecades;
  }

  const clusterHulls = useMemo(() => {
    if (!showClusterHulls || viewMode === 'map') return [];
    const coordsMap = new Map<string, { x: number; y: number }>();
    for (const vn of visualNodes) {
      if (vn.type === 'root' || vn.type === 'hub') continue;
      coordsMap.set(vn.id, {
        x: vn.x + vn.width / 2,
        y: vn.y + vn.height / 2
      });
    }
    return computeClusterHulls(
      networkAnalysis.clusters,
      coordsMap,
      viewMode === 'orbital' ? 62 : 76
    );
  }, [showClusterHulls, viewMode, visualNodes, networkAnalysis.clusters]);

  // Auto-Fit suave (400ms, 15% padding) al inicializar, cambiar disposición o expandir/colapsar
  useEffect(() => {
    if (viewMode === 'map' || viewMode === 'cytoscape' || viewMode === 'orbital' || viewMode === 'sigma') return;
    const t = window.setTimeout(() => handleCenter(400), 60);
    return () => window.clearTimeout(t);
  }, [viewMode, effectiveHubId, mindmapSubLayout, collapsedIds, filteredNodes.length]);

  // Atajo de teclado 'F' para centrar vista en vistas SVG
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (
        (e.key === 'f' || e.key === 'F') &&
        viewMode !== 'orbital' &&
        viewMode !== 'map' &&
        viewMode !== 'cytoscape' &&
        viewMode !== 'sigma'
      ) {
        e.preventDefault();
        handleCenter(400);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, visualNodes.length]);

  // Focus + Context: conjunto de IDs conectados al nodo en hover, nodo/hub seleccionado o arista enfocada
  const focusConnectedIds = useMemo(() => {
    if (focusedEdgeId) {
      const fe = visualEdges.find((ve) => ve.id === focusedEdgeId || ve.rawEdge?.id === focusedEdgeId);
      if (fe) {
        return new Set<string>([fe.sourceId, fe.targetId]);
      }
    }
    const activeId = hoveredNodeId || selectedEntity?.id || null;
    if (!activeId) return null;
    const set = new Set<string>([activeId]);
    for (const ve of visualEdges) {
      if (ve.sourceId === activeId) set.add(ve.targetId);
      if (ve.targetId === activeId) set.add(ve.sourceId);
    }
    return set;
  }, [focusedEdgeId, hoveredNodeId, selectedEntity?.id, visualEdges]);

  const isLODMode = zoomScale < 0.45;

  const getNodeYear = (epochText?: string | null, yStart?: number | null): number => {
    if (yStart) return yStart;
    if (!epochText) return 1600;
    const match = epochText.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
    return match ? parseInt(match[1], 10) : 1600;
  };

  const isNodeDimmedByTime = (vn: VisualNode): boolean => {
    if (!showTimeFilter) return false;
    if (vn.type === 'root' || vn.type === 'hub') return false;
    const yr = getNodeYear(vn.epoch, vn.rawNode?.year_start);
    return yr < timeMinYear || yr > timeMaxYear;
  };

  const nodeYearMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const vn of visualNodes) {
      map.set(vn.id, isNodeDimmedByTime(vn));
    }
    return map;
  }, [visualNodes, showTimeFilter, timeMinYear, timeMaxYear]);

  const selectedPhotos = selectedEntity?.rawNode
    ? (() => {
        try {
          return JSON.parse(selectedEntity.rawNode.images_array_json || '[]');
        } catch {
          return selectedEntity.rawNode.primary_image_url ? [selectedEntity.rawNode.primary_image_url] : [];
        }
      })()
    : selectedEntity?.imageUrl
      ? [selectedEntity.imageUrl]
      : [];

  const selectedMetrics = selectedEntity ? networkAnalysis.nodeMetrics[selectedEntity.id] : undefined;
  const selectedCityInfo = selectedEntity?.rawNode ? resolveCityAnchor(selectedEntity.rawNode) : null;
  const selectedNodeTopics = selectedEntity?.rawNode ? parseNodeTopics(selectedEntity.rawNode) : [];

  return {
    salas,
    hubs,
    nodes,
    edges,
    currentHubId,
    setCurrentHubId,
    handleSelectHub,
    viewMode,
    setViewMode,
    selectedTopics,
    toggleTopicPill,
    setSelectedTopics,
    showGeoBackdrop,
    setShowGeoBackdrop,
    geoFocusHubId,
    setGeoFocusHubId,
    isTopicsMenuOpen,
    setIsTopicsMenuOpen,
    isRelationsMenuOpen,
    setIsRelationsMenuOpen,
    isFiltersMenuOpen,
    setIsFiltersMenuOpen,
    roomFilters,
    setRoomFilters,
    dynamicRoomFacets,
    activeRoomFiltersCount,
    clearRoomFilters,
    isolatedNodeIds,
    setIsolatedNodeIds,
    focusedEdgeId,
    setFocusedEdgeId,
    hubScopedEdges,
    topicsMenuRef,
    relationsMenuRef,
    categoryFilter,
    setCategoryFilter,
    selectedRelationType,
    setSelectedRelationType,
    showAnaliticaLayer,
    setShowAnaliticaLayer,
    showAnalogicaLayer,
    setShowAnalogicaLayer,
    estatutoMode,
    setEstatutoMode,
    promoteEntity,
    reloadGraph,
    showClusterHulls,
    setShowClusterHulls,
    showTimeFilter,
    setShowTimeFilter,
    timeMinYear,
    setTimeMinYear,
    timeMaxYear,
    setTimeMaxYear,
    selectedEntity,
    setSelectedEntity,
    activeCarouselIdx,
    setActiveCarouselIdx,
    hoveredEdge,
    setHoveredEdge,
    svgRef,
    gRef,
    handleZoomIn,
    handleZoomOut,
    handleCenter,
    toggleCollapse,
    effectiveHubId,
    hubScopedNodes,
    availableTopics,
    filteredNodes,
    filteredEdges,
    filteredHubs,
    networkAnalysis,
    backdropMapNodes,
    edgeWeightScale,
    visualNodes,
    visualEdges,
    clusterContainers,
    timelineDecades,
    clusterHulls,
    zoomScale,
    mindmapSubLayout,
    setMindmapSubLayout,
    hoveredNodeId,
    setHoveredNodeId,
    focusConnectedIds,
    isLODMode,
    nodeYearMap,
    selectedPhotos,
    selectedMetrics,
    selectedCityInfo,
    selectedNodeTopics
  };
}

