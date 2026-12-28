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
  type DynamicRoomFacets,
  type RoomFilterState
} from './BentoFiltersPopover';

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

  // Cargar datos en vivo + función reutilizable tras plantar en Aduana IA
  const reloadGraph = () => {
    fetch('/api/bento-graph/nodes')
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && ((data.nodes && data.nodes.length > 0) || (data.hubs && data.hubs.length > 0))) {
          if (Array.isArray(data.salas) && data.salas.length > 0) {
            setSalas(data.salas);
          }
          setHubs(data.hubs?.length ? data.hubs : SEED_HUBS);
          setNodes(data.nodes?.length ? data.nodes : SEED_NODES);
          setEdges(data.edges?.length ? data.edges : SEED_EDGES);
          setReports(data.reports || []);
        }
      })
      .catch(console.error);
  };

  useEffect(() => {
    reloadGraph();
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
  }, [effectiveHubId]);

  const clearRoomFilters = () => {
    setRoomFilters(DEFAULT_ROOM_FILTERS);
    setIsolatedNodeIds(null);
    setFocusedEdgeId(null);
    setCategoryFilter('ALL');
    setSelectedTopics([]);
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

  // Facetas dinámicas derivadas de los datos reales de la sala actual
  const dynamicRoomFacets = useMemo<DynamicRoomFacets>(() => {
    const relMap = new Map<string, number>();
    const weightSet = new Set<number>();
    for (const e of hubScopedEdges) {
      const code = String(e.relation_type || 'DERIVA_DE').toUpperCase();
      relMap.set(code, (relMap.get(code) || 0) + 1);
      const w = Number(e.weight ?? 1);
      if (Number.isFinite(w)) weightSet.add(Number(w.toFixed(1)));
    }
    const epochMap = new Map<string, number>();
    const regionMap = new Map<string, number>();
    for (const n of hubScopedNodes) {
      const ep = String(n.epoch || '').trim();
      if (ep) epochMap.set(ep, (epochMap.get(ep) || 0) + 1);
      const rg = String(n.region || n.city_name || '').trim();
      if (rg) regionMap.set(rg, (regionMap.get(rg) || 0) + 1);
    }
    return {
      relationTypes: Array.from(relMap.entries())
        .map(([code, count]) => ({ code, count }))
        .sort((a, b) => b.count - a.count),
      uniqueWeights: Array.from(weightSet).sort((a, b) => a - b),
      epochs: Array.from(epochMap.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count),
      regions: Array.from(regionMap.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)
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

  const activeRoomFiltersCount = useMemo(() => {
    let c = 0;
    if (roomFilters.selectionBehavior === 'hide') c++;
    if (roomFilters.hideEdgeLabelsAtRest) c++;
    if (roomFilters.selectedRelationTypes.length > 0) c += roomFilters.selectedRelationTypes.length;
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

  // Primero filtramos aristas por tipo de vínculo y peso mínimo (para acotar nodos participantes si se seleccionó tipo)
  const preFilteredEdges = useMemo(() => {
    return hubScopedEdges.filter((e) => {
      const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
      const edgeLayer = e.layer === 'analogica' || norm.layer === 'analogica' ? 'analogica' : 'analitica';
      if (edgeLayer === 'analitica' && !showAnaliticaLayer) return false;
      if (edgeLayer === 'analogica' && !showAnalogicaLayer) return false;
      if (roomFilters.selectedRelationTypes.length > 0) {
        const code = String(e.relation_type || 'DERIVA_DE').toUpperCase();
        if (!roomFilters.selectedRelationTypes.includes(code)) return false;
      }
      if (roomFilters.minWeight !== null) {
        const w = Number(e.weight ?? 1);
        if (w < roomFilters.minWeight) return false;
      }
      return true;
    });
  }, [hubScopedEdges, showAnaliticaLayer, showAnalogicaLayer, roomFilters.selectedRelationTypes, roomFilters.minWeight]);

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

    if (roomFilters.selectedRelationTypes.length > 0 || roomFilters.minWeight !== null) {
      const connectedByAllowedEdges = new Set<string>();
      for (const e of preFilteredEdges) {
        connectedByAllowedEdges.add(e.source_id);
        connectedByAllowedEdges.add(e.target_id);
      }
      result = result.filter((n) => connectedByAllowedEdges.has(n.id));
    }

    if (roomFilters.selectedEpochs.length > 0) {
      result = result.filter((n) => roomFilters.selectedEpochs.includes(String(n.epoch || '').trim()));
    }

    if (roomFilters.selectedRegions.length > 0) {
      result = result.filter((n) =>
        roomFilters.selectedRegions.includes(String(n.region || n.city_name || '').trim())
      );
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
    roomFilters,
    preFilteredEdges,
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
    const contentH = Math.max(120, maxY - minY);
    const pad = 0.15;
    const availW = rect.width * (1 - pad * 2);
    const availH = rect.height * (1 - pad * 2);
    const scale = Math.min(1.15, Math.max(0.22, Math.min(availW / contentW, availH / contentH)));
    const tx = rect.width / 2 - (minX + contentW / 2) * scale;
    const ty = rect.height / 2 - (minY + contentH / 2) * scale;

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
      mindmapSubLayout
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
    showAnaliticaLayer,
    setShowAnaliticaLayer,
    showAnalogicaLayer,
    setShowAnalogicaLayer,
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

