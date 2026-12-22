/**
 * src/components/bento-graph/canvas/BentoDissectionView.tsx
 * FASE 1B + FASE 1C — Vista "Mesa de Disección" (Six Degrees of Francis Bacon).
 * - Componente 100 % desacoplado (`DissectionNode` / `DissectionEdge`), reutilizable en `grafo` y `atlas`.
 * - Panel lateral izquierdo plegable con 3 secciones en acordeón:
 *   1) Inspector de Entidad Y de Arista (con botón manual bajo demanda a Turso 1.514 libros).
 *   2) Lentes Matemáticos en cliente (cero gasto de IA): Puentes de Intermediación (Brandes),
 *      Camino más corto (Dijkstra sobre capa activa), Detector de Islas y Detector de Ausencias (±N años).
 *   3) Maqueta visual bloqueada de Edición de Aristas (lista para conectar a D1 en Fase 1D).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeConnectedIslands,
  computeDatasetYearBounds,
  computeDissectionSubgraph,
  computeShortestPath,
  computeStructuralAbsences,
  rankBridgeNodes,
  resolveDissectionEdgeLayer,
  type DissectionDegreeLimit,
  type DissectionEdge,
  type DissectionLayerFilter,
  type DissectionNode
} from '../../../lib/dissectionMath';

export interface DissectionSelectionSummary<
  N extends DissectionNode = DissectionNode,
  E extends DissectionEdge = DissectionEdge
> {
  nodes: N[];
  edges: E[];
}

export interface TursoBookHit {
  excerpt: string;
  book: string;
  author: string;
  estatuto: string;
}

export interface BentoDissectionViewProps<
  N extends DissectionNode = DissectionNode,
  E extends DissectionEdge = DissectionEdge
> {
  nodes: N[];
  edges: E[];
  initialPivotNodeId?: string | null;
  tursoEndpoint?: string;
  onSelectNode?: (node: N) => void;
  onCropSelectionChange?: (selection: DissectionSelectionSummary<N, E>) => void;
}

const NODE_KIND_PALETTE: Record<string, { fill: string; border: string; label: string }> = {
  autor: { fill: '#C89B54', border: '#E5C17B', label: 'Autor / Persona' },
  persona: { fill: '#C89B54', border: '#E5C17B', label: 'Persona' },
  obra: { fill: '#5F87A8', border: '#8FB6D8', label: 'Obra / Fuente' },
  concepto: { fill: '#8B74A8', border: '#B49DD2', label: 'Concepto / Símbolo' },
  concepto_simbolo: { fill: '#8B74A8', border: '#B49DD2', label: 'Concepto / Símbolo' },
  acontecimiento: { fill: '#A86454', border: '#D48A78', label: 'Acontecimiento / Lugar' },
  hecho: { fill: '#A86454', border: '#D48A78', label: 'Hecho' },
  lugar: { fill: '#5B8C7A', border: '#85B8A5', label: 'Lugar' },
  institucion: { fill: '#7E8863', border: '#A8B38A', label: 'Institución' }
};

function resolveNodePalette(node: DissectionNode) {
  const key = String(node.subtipo_entidad || node.type || 'autor').toLowerCase();
  return NODE_KIND_PALETTE[key] || { fill: '#9A845C', border: '#DFBE82', label: 'Entidad' };
}

type AccordionSection = 'inspector' | 'lenses' | 'editor';

export function BentoDissectionView<
  N extends DissectionNode = DissectionNode,
  E extends DissectionEdge = DissectionEdge
>({
  nodes,
  edges,
  initialPivotNodeId = null,
  tursoEndpoint = '/api/bento-graph/smart-assistant',
  onSelectNode,
  onCropSelectionChange
}: BentoDissectionViewProps<N, E>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<any>(null);

  const yearBounds = useMemo(() => computeDatasetYearBounds(nodes), [nodes]);

  // Barra superior Six Degrees
  const [pivotNodeId, setPivotNodeId] = useState<string | null>(initialPivotNodeId);
  const [pivotQuery, setPivotQuery] = useState<string>('');
  const [pivotDropdownOpen, setPivotDropdownOpen] = useState<boolean>(false);
  const [degreeLimit, setDegreeLimit] = useState<DissectionDegreeLimit>('all');
  const [layerFilter, setLayerFilter] = useState<DissectionLayerFilter>('all');
  const [yearMinInput, setYearMinInput] = useState<string>('');
  const [yearMaxInput, setYearMaxInput] = useState<string>('');
  const [includeUndated, setIncludeUndated] = useState<boolean>(true);
  const [maxVisibleNodes, setMaxVisibleNodes] = useState<number>(100);
  const [pointerMode, setPointerMode] = useState<'pan' | 'box'>('pan');

  // Recorte manual activo (subgrafo seleccionado)
  const [croppedNodeIds, setCroppedNodeIds] = useState<string[]>([]);

  // Fase 1C — Panel lateral izquierdo plegable + Acordeón
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [openSections, setOpenSections] = useState<Record<AccordionSection, boolean>>({
    inspector: true,
    lenses: true,
    editor: false
  });

  // Sección 1: Inspector de Nodo O Arista + Consulta manual a Turso
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(initialPivotNodeId);
  const [inspectedEdgeId, setInspectedEdgeId] = useState<string | null>(null);
  const [tursoState, setTursoState] = useState<{
    forNodeId: string | null;
    loading: boolean;
    hits: TursoBookHit[];
    notice: string | null;
    error: string | null;
  }>({ forNodeId: null, loading: false, hits: [], notice: null, error: null });

  // Sección 2: Lentes Matemáticos
  const [bridgesEnabled, setBridgesEnabled] = useState<boolean>(false);
  const [pathNodeAId, setPathNodeAId] = useState<string>('');
  const [pathNodeBId, setPathNodeBId] = useState<string>('');
  const [activeIslandIndex, setActiveIslandIndex] = useState<number | null>(null);
  const [absencesEnabled, setAbsencesEnabled] = useState<boolean>(false);
  const [absenceWindowYears, setAbsenceWindowYears] = useState<number>(30);

  const pivotSearchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (pivotSearchRef.current && !pivotSearchRef.current.contains(ev.target as Node)) {
        setPivotDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (pivotNodeId && !nodes.some((n) => n.id === pivotNodeId)) {
      setPivotNodeId(null);
      setPivotQuery('');
    }
  }, [nodes, pivotNodeId]);

  const parsedYearMin = useMemo(() => {
    const t = yearMinInput.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }, [yearMinInput]);

  const parsedYearMax = useMemo(() => {
    const t = yearMaxInput.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }, [yearMaxInput]);

  // 1. Subgrafo visible
  const subgraph = useMemo(
    () =>
      computeDissectionSubgraph(nodes, edges, {
        pivotNodeId,
        degreeLimit: pivotNodeId ? degreeLimit : 'all',
        layerFilter,
        yearMin: parsedYearMin,
        yearMax: parsedYearMax,
        includeUndated,
        maxVisibleNodes
      }),
    [
      nodes,
      edges,
      pivotNodeId,
      degreeLimit,
      layerFilter,
      parsedYearMin,
      parsedYearMax,
      includeUndated,
      maxVisibleNodes
    ]
  );

  const visibleNodeMap = useMemo(
    () => new Map<string, N>(subgraph.visibleNodes.map((n) => [n.id, n])),
    [subgraph.visibleNodes]
  );

  const allNodeMap = useMemo(
    () => new Map<string, N>(nodes.map((n) => [n.id, n])),
    [nodes]
  );

  // 2. Lentes matemáticos calculados en cliente (cero llamadas de IA)
  const bridgeAnalysis = useMemo(
    () => rankBridgeNodes(subgraph.visibleNodes, subgraph.visibleEdges, subgraph.degreeByNode, 7),
    [subgraph.visibleNodes, subgraph.visibleEdges, subgraph.degreeByNode]
  );

  const islands = useMemo(
    () => computeConnectedIslands(subgraph.visibleNodes, subgraph.visibleEdges, subgraph.degreeByNode),
    [subgraph.visibleNodes, subgraph.visibleEdges, subgraph.degreeByNode]
  );

  const shortestPath = useMemo(() => {
    if (!pathNodeAId || !pathNodeBId) return null;
    return computeShortestPath(subgraph.visibleNodes, subgraph.visibleEdges, pathNodeAId, pathNodeBId);
  }, [subgraph.visibleNodes, subgraph.visibleEdges, pathNodeAId, pathNodeBId]);

  const absences = useMemo(() => {
    if (!absencesEnabled) return [];
    return computeStructuralAbsences(subgraph.visibleNodes, subgraph.visibleEdges, {
      yearWindow: absenceWindowYears,
      minSharedNeighbors: 2,
      maxResults: 20
    });
  }, [absencesEnabled, absenceWindowYears, subgraph.visibleNodes, subgraph.visibleEdges]);

  // Limpiar isla activa si cambia el subgrafo
  useEffect(() => {
    setActiveIslandIndex(null);
  }, [subgraph.visibleNodes.length, layerFilter, pivotNodeId]);

  const sortedVisibleNodesAlpha = useMemo(
    () => [...subgraph.visibleNodes].sort((a, b) => a.label.localeCompare(b.label, 'es')),
    [subgraph.visibleNodes]
  );

  const pivotMatches = useMemo(() => {
    const q = pivotQuery.trim().toLowerCase();
    const sorted = [...nodes].sort((a, b) => a.label.localeCompare(b.label, 'es'));
    if (!q) return sorted.slice(0, 40);
    return sorted.filter((n) => n.label.toLowerCase().includes(q)).slice(0, 30);
  }, [nodes, pivotQuery]);

  const activePivotNode = useMemo(
    () => (pivotNodeId ? allNodeMap.get(pivotNodeId) || null : null),
    [allNodeMap, pivotNodeId]
  );

  const inspectedNode = useMemo(
    () => (inspectedNodeId ? allNodeMap.get(inspectedNodeId) || null : null),
    [allNodeMap, inspectedNodeId]
  );

  const inspectedEdge = useMemo(
    () => (inspectedEdgeId ? subgraph.visibleEdges.find((e) => e.id === inspectedEdgeId) || null : null),
    [subgraph.visibleEdges, inspectedEdgeId]
  );

  // Estadísticas del recorte activo y elevación al contenedor padre (`BentoGraphCanvas`)
  const cropStats = useMemo(() => {
    if (croppedNodeIds.length === 0) {
      return { nodes: [] as N[], edges: [] as E[] };
    }
    const selectedNodes = croppedNodeIds
      .map((id) => visibleNodeMap.get(id))
      .filter((n): n is N => Boolean(n));
    const selectedSet = new Set(selectedNodes.map((n) => n.id));
    const inducedEdges = subgraph.visibleEdges.filter(
      (e) => selectedSet.has(e.source_id) && selectedSet.has(e.target_id)
    );
    return { nodes: selectedNodes, edges: inducedEdges };
  }, [croppedNodeIds, visibleNodeMap, subgraph.visibleEdges]);

  useEffect(() => {
    onCropSelectionChange?.(cropStats);
  }, [cropStats, onCropSelectionChange]);

  // Consulta MANUAL bajo demanda a Turso (solo lectura, nunca automática en clic de nodo)
  const handleManualTursoLookup = async (node: N) => {
    setTursoState({ forNodeId: node.id, loading: true, hits: [], notice: null, error: null });
    try {
      const res = await fetch(tursoEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'turso-mentions',
          prompt: node.label,
          focusNodes: [{ id: node.id, label: node.label }]
        })
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      setTursoState({
        forNodeId: node.id,
        loading: false,
        hits: Array.isArray(data.hits) ? data.hits : [],
        notice: data.configured === false ? data.notice : null,
        error: null
      });
    } catch {
      setTursoState({
        forNodeId: node.id,
        loading: false,
        hits: [],
        notice:
          'Endpoint de Turso no disponible en este servidor local sin Pages Functions (.dev.vars). En Cloudflare Pages consulta los 1.514 libros.',
        error: null
      });
    }
  };

  // Construcción del lienzo Cytoscape base
  useEffect(() => {
    let destroyed = false;

    (async () => {
      if (!containerRef.current) return;
      const cytoscapeModule = await import('cytoscape');
      const cytoscape = cytoscapeModule.default || (cytoscapeModule as any);
      if (destroyed || !containerRef.current) return;

      if (cyRef.current) {
        cyRef.current.destroy();
        cyRef.current = null;
      }

      const elements: any[] = [];
      for (const n of subgraph.visibleNodes) {
        const deg = subgraph.degreeByNode.get(n.id) || 0;
        const baseSize = Math.max(20, Math.min(50, 20 + Math.round(Math.sqrt(deg) * 7)));
        const pal = resolveNodePalette(n);
        const isPivot = pivotNodeId === n.id;

        elements.push({
          data: {
            id: n.id,
            label: n.label,
            baseSize: isPivot ? Math.max(baseSize + 8, 38) : baseSize,
            size: isPivot ? Math.max(baseSize + 8, 38) : baseSize,
            fillColor: isPivot ? '#DFBE82' : pal.fill,
            borderColor: isPivot ? '#FFF3D1' : pal.border,
            isPivot: isPivot ? 'yes' : 'no'
          }
        });
      }

      for (const e of subgraph.visibleEdges) {
        const layer = resolveDissectionEdgeLayer(e);
        elements.push({
          data: {
            id: e.id,
            source: e.source_id,
            target: e.target_id,
            layer,
            relLabel: e.relation_type || e.relation_label || '',
            isAbsence: 'no'
          }
        });
      }

      const useConcentric = Boolean(
        pivotNodeId && subgraph.visibleNodes.some((n) => n.id === pivotNodeId)
      );

      const cy = cytoscape({
        container: containerRef.current,
        elements,
        boxSelectionEnabled: true,
        selectionType: 'additive',
        userPanningEnabled: pointerMode === 'pan',
        wheelSensitivity: 0.24,
        minZoom: 0.18,
        maxZoom: 3.2,
        style: [
          {
            selector: 'node',
            style: {
              shape: 'ellipse',
              width: 'data(size)',
              height: 'data(size)',
              'background-color': 'data(fillColor)',
              'background-opacity': 0.9,
              'border-width': 1.8,
              'border-color': 'data(borderColor)',
              label: 'data(label)',
              color: '#EAE5DA',
              'font-family': 'Inter, Plus Jakarta Sans, system-ui, sans-serif',
              'font-size': 11,
              'font-weight': 500,
              'text-valign': 'bottom',
              'text-halign': 'center',
              'text-margin-y': 6,
              'text-background-color': '#121413',
              'text-background-opacity': 0.86,
              'text-background-padding': '3px',
              'text-background-shape': 'roundrectangle',
              'text-max-width': '155px',
              'text-wrap': 'wrap'
            }
          },
          {
            selector: 'node[isPivot = "yes"]',
            style: {
              'border-width': 3.2,
              'font-weight': 700,
              color: '#FFF6DE'
            }
          },
          {
            selector: 'node.bridge-highlight',
            style: {
              'border-width': 3.6,
              'border-color': '#F5D061',
              'background-color': '#D99B38',
              color: '#FFF8E6',
              'font-weight': 700
            }
          },
          {
            selector: 'node.lens-dimmed',
            style: {
              opacity: 0.18
            }
          },
          {
            selector: 'node.path-highlight',
            style: {
              opacity: 1,
              'border-width': 3.8,
              'border-color': '#FFF3D1',
              'background-color': '#DFBE82',
              color: '#FFFFFF',
              'font-weight': 700
            }
          },
          {
            selector: 'node.island-highlight',
            style: {
              opacity: 1,
              'border-width': 3,
              'border-color': '#E5C17B'
            }
          },
          {
            selector: 'node:selected',
            style: {
              'border-width': 3.5,
              'border-color': '#F5D061',
              'background-color': '#E2B45A',
              'overlay-color': '#DFBE82',
              'overlay-padding': 5,
              'overlay-opacity': 0.18
            }
          },
          {
            selector: 'edge',
            style: {
              width: 1.35,
              'curve-style': 'bezier',
              'target-arrow-shape': 'triangle',
              'arrow-scale': 0.82,
              'line-color': '#A8894E',
              'target-arrow-color': '#A8894E',
              opacity: 0.78
            }
          },
          {
            selector: 'edge[layer = "analitica"]',
            style: {
              'line-style': 'solid',
              'line-color': '#C8A25A',
              'target-arrow-color': '#C8A25A'
            }
          },
          {
            selector: 'edge[layer = "analogica"]',
            style: {
              'line-style': 'dashed',
              'line-dash-pattern': [6, 4],
              'line-color': '#879B8F',
              'target-arrow-color': '#879B8F'
            }
          },
          {
            selector: 'edge.absence-edge',
            style: {
              width: 1.8,
              'line-style': 'dashed',
              'line-dash-pattern': [3, 5],
              'line-color': '#D97757',
              'target-arrow-shape': 'none',
              opacity: 0.88
            }
          },
          {
            selector: 'edge.lens-dimmed',
            style: {
              opacity: 0.1
            }
          },
          {
            selector: 'edge.path-highlight',
            style: {
              width: 3,
              opacity: 1,
              'line-color': '#F5D061',
              'target-arrow-color': '#F5D061'
            }
          },
          {
            selector: 'edge:selected',
            style: {
              width: 2.6,
              opacity: 1,
              'line-color': '#F5D061',
              'target-arrow-color': '#F5D061'
            }
          }
        ],
        layout: useConcentric
          ? ({
              name: 'concentric',
              animate: false,
              padding: 54,
              minNodeSpacing: 42,
              concentric: (ele: any) => {
                const dist = subgraph.hopDistanceByNode.get(ele.id()) ?? 4;
                return 10 - Math.min(9, dist);
              },
              levelWidth: () => 1
            } as any)
          : ({
              name: 'cose',
              animate: false,
              padding: 52,
              nodeRepulsion: () => 11000,
              idealEdgeLength: () => 125
            } as any)
      });

      const syncSelectedNodes = () => {
        const ids: string[] = cy.$('node:selected').map((ele: any) => String(ele.id()));
        setCroppedNodeIds(ids);
      };

      cy.on('select unselect', 'node', syncSelectedNodes);

      cy.on('tap', 'node', (evt: any) => {
        const clickedId = String(evt.target.id());
        const raw = visibleNodeMap.get(clickedId);
        const origEvent = evt.originalEvent as MouseEvent | undefined;
        const isAdditiveClick = Boolean(origEvent?.shiftKey || pointerMode === 'box');

        setInspectedEdgeId(null);
        setInspectedNodeId(clickedId);
        setDrawerOpen(true);
        setOpenSections((prev) => ({ ...prev, inspector: true }));

        if (!isAdditiveClick && cy.$('node:selected').length <= 1) {
          cy.$('node:selected').unselect();
          evt.target.select();
        }
        if (raw && onSelectNode && !isAdditiveClick) {
          onSelectNode(raw);
        }
      });

      cy.on('tap', 'edge', (evt: any) => {
        const edgeEle = evt.target;
        if (edgeEle.data('isAbsence') === 'yes') return;
        const eid = String(edgeEle.id());
        setInspectedEdgeId(eid);
        setDrawerOpen(true);
        setOpenSections((prev) => ({ ...prev, inspector: true }));
      });

      if (croppedNodeIds.length > 0) {
        cy.batch(() => {
          for (const id of croppedNodeIds) {
            const ele = cy.getElementById(id);
            if (ele && ele.length > 0) ele.select();
          }
        });
        syncSelectedNodes();
      }

      cyRef.current = cy;
    })();

    return () => {
      destroyed = true;
      if (cyRef.current) {
        cyRef.current.destroy();
        cyRef.current = null;
      }
    };
  }, [subgraph, pivotNodeId]);

  // Aplicar en caliente los Lentes Matemáticos (Puentes Brandes, Camino Dijkstra, Islas y Ausencias) sin reconstruir el layout
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    cy.batch(() => {
      // 1. Limpiar clases previas y aristas fantasma de ausencia
      cy.elements('.absence-edge').remove();
      cy.nodes().removeClass('bridge-highlight lens-dimmed path-highlight island-highlight');
      cy.edges().removeClass('lens-dimmed path-highlight');

      // Restaurar tamaños base o agrandar Puentes de Intermediación
      cy.nodes().forEach((ele: any) => {
        const base = Number(ele.data('baseSize')) || 24;
        if (bridgesEnabled) {
          const pct = bridgeAnalysis.flowByNode.get(String(ele.id())) || 0;
          if (pct >= 25) {
            ele.data('size', Math.min(64, base + Math.round((pct / 100) * 22)));
            ele.addClass('bridge-highlight');
          } else {
            ele.data('size', base);
          }
        } else {
          ele.data('size', base);
        }
      });

      // 2. Lente de Camino más corto (Dijkstra)
      if (shortestPath && shortestPath.found && shortestPath.nodeIds.length > 0) {
        cy.nodes().addClass('lens-dimmed');
        cy.edges().addClass('lens-dimmed');
        for (const nid of shortestPath.nodeIds) {
          const nEle = cy.getElementById(nid);
          nEle.removeClass('lens-dimmed').addClass('path-highlight');
        }
        for (const eid of shortestPath.edgeIds) {
          const eEle = cy.getElementById(eid);
          eEle.removeClass('lens-dimmed').addClass('path-highlight');
        }
      } else if (activeIslandIndex !== null) {
        // 3. Lente de Isla seleccionada
        const targetIsland = islands.find((isl) => isl.index === activeIslandIndex);
        if (targetIsland) {
          const idSet = new Set(targetIsland.nodeIds);
          cy.nodes().forEach((nEle: any) => {
            if (idSet.has(String(nEle.id()))) {
              nEle.addClass('island-highlight');
            } else {
              nEle.addClass('lens-dimmed');
            }
          });
          cy.edges().forEach((eEle: any) => {
            const s = String(eEle.data('source'));
            const t = String(eEle.data('target'));
            if (!idSet.has(s) || !idSet.has(t)) {
              eEle.addClass('lens-dimmed');
            }
          });
        }
      }

      // 4. Lente Detector de Ausencias (líneas punteadas de alerta cobre/ámbar)
      if (absencesEnabled && absences.length > 0) {
        for (const ab of absences) {
          if (cy.getElementById(ab.nodeAId).length > 0 && cy.getElementById(ab.nodeBId).length > 0) {
            cy.add({
              group: 'edges',
              data: {
                id: ab.id,
                source: ab.nodeAId,
                target: ab.nodeBId,
                isAbsence: 'yes'
              },
              classes: 'absence-edge',
              selectable: false
            });
          }
        }
      }
    });
  }, [
    subgraph,
    bridgesEnabled,
    bridgeAnalysis,
    shortestPath,
    activeIslandIndex,
    islands,
    absencesEnabled,
    absences
  ]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.userPanningEnabled(pointerMode === 'pan');
    cy.boxSelectionEnabled(true);
  }, [pointerMode]);

  const focusNodeInCanvas = (nodeId: string) => {
    setInspectedEdgeId(null);
    setInspectedNodeId(nodeId);
    const cy = cyRef.current;
    if (!cy) return;
    const ele = cy.getElementById(nodeId);
    if (ele && ele.length > 0) {
      cy.animate({ center: { eles: ele }, duration: 260 });
    }
  };

  const focusIslandInCanvas = (islandIndex: number) => {
    const next = activeIslandIndex === islandIndex ? null : islandIndex;
    setActiveIslandIndex(next);
    const cy = cyRef.current;
    if (!cy || next === null) return;
    const isl = islands.find((i) => i.index === next);
    if (!isl) return;
    const selector = isl.nodeIds.map((id) => `#${CSS.escape(id)}`).join(', ');
    const eles = cy.$(selector);
    if (eles && eles.length > 0) {
      cy.fit(eles, 64);
    }
  };

  const handleClearCrop = () => {
    const cy = cyRef.current;
    if (cy) cy.$('node:selected').unselect();
    setCroppedNodeIds([]);
  };

  const handleSelectAllVisible = () => {
    cyRef.current?.nodes().select();
  };

  const handleResetFilters = () => {
    setPivotNodeId(null);
    setPivotQuery('');
    setDegreeLimit('all');
    setLayerFilter('all');
    setYearMinInput('');
    setYearMaxInput('');
    setIncludeUndated(true);
    setMaxVisibleNodes(100);
    setBridgesEnabled(false);
    setPathNodeAId('');
    setPathNodeBId('');
    setActiveIslandIndex(null);
    setAbsencesEnabled(false);
  };

  const toggleSection = (key: AccordionSection) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#121413] text-[#E6E1D6] select-none overflow-hidden">
      {/* BARRA SUPERIOR FIJA DE FILTROS (ESTILO SIX DEGREES) */}
      <header className="shrink-0 bg-[#161513] border-b border-[#DFBE82]/15 px-3.5 py-2.5 flex flex-wrap items-center gap-2.5 z-20">
        {/* Botón plegar/desplegar Acordeón Izquierdo */}
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className={`px-2.5 py-1 rounded-lg border text-xs font-mono transition cursor-pointer ${
            drawerOpen
              ? 'bg-[#22201C] text-[#DFBE82] border-[#DFBE82]/40'
              : 'bg-[#121413] text-[#ABA69B] border-[#E6E1D6]/15 hover:text-[#F2EDE4]'
          }`}
          title="Mostrar u ocultar el panel acordeón de lentes e inspector"
        >
          {drawerOpen ? '◂ Panel' : '▸ Lentes'}
        </button>

        {/* 1. Buscador / Selector de Nodo Pivote */}
        <div ref={pivotSearchRef} className="relative min-w-[205px] max-w-[250px]">
          <div className="flex items-center rounded-lg bg-[#121413] border border-[#E6E1D6]/15 focus-within:border-[#DFBE82]/60 px-2.5 py-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#DFBE82] mr-2 shrink-0">
              Pivote
            </span>
            <input
              type="text"
              value={pivotDropdownOpen ? pivotQuery : activePivotNode?.label || pivotQuery}
              onFocus={() => {
                setPivotQuery('');
                setPivotDropdownOpen(true);
              }}
              onChange={(e) => {
                setPivotQuery(e.target.value);
                setPivotDropdownOpen(true);
              }}
              placeholder="Elegir centro..."
              className="w-full bg-transparent text-xs text-[#F2EDE4] placeholder-[#8A857B] focus:outline-none"
            />
            {activePivotNode && (
              <button
                type="button"
                onClick={() => {
                  setPivotNodeId(null);
                  setPivotQuery('');
                }}
                title="Quitar nodo pivote"
                className="ml-1 text-xs text-[#8A857B] hover:text-[#F2EDE4] cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {pivotDropdownOpen && (
            <div className="absolute left-0 top-full mt-1 w-72 max-h-64 overflow-y-auto rounded-xl bg-[#161513] border border-[#DFBE82]/30 shadow-2xl py-1 z-40">
              <button
                type="button"
                onClick={() => {
                  setPivotNodeId(null);
                  setPivotQuery('');
                  setPivotDropdownOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#ABA69B] hover:bg-[#1E1D1A] hover:text-[#F2EDE4] cursor-pointer"
              >
                — Sin pivote (ver constelación completa)
              </button>
              {pivotMatches.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setPivotNodeId(n.id);
                    setPivotQuery(n.label);
                    if (degreeLimit === 'all') setDegreeLimit(2);
                    setPivotDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                    n.id === pivotNodeId
                      ? 'bg-[#DFBE82]/20 text-[#DFBE82] font-medium'
                      : 'text-[#E6E1D6] hover:bg-[#1E1D1A]'
                  }`}
                >
                  <span className="truncate">{n.label}</span>
                  {n.year_start != null && (
                    <span className="text-[10px] font-mono text-[#8A857B] shrink-0">
                      {n.year_start}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. Grados de Separación (BFS 1, 2, 3, Todos) */}
        <div
          className={`flex items-center rounded-lg bg-[#121413] border border-[#E6E1D6]/12 p-0.5 text-[11px] ${
            !activePivotNode ? 'opacity-50' : ''
          }`}
        >
          {(
            [
              { val: 1, label: '1°' },
              { val: 2, label: '2°' },
              { val: 3, label: '3°' },
              { val: 'all', label: 'Todos' }
            ] as Array<{ val: DissectionDegreeLimit; label: string }>
          ).map((opt) => {
            const active = (activePivotNode ? degreeLimit : 'all') === opt.val;
            return (
              <button
                key={String(opt.val)}
                type="button"
                disabled={!activePivotNode && opt.val !== 'all'}
                onClick={() => setDegreeLimit(opt.val)}
                className={`px-2 py-1 rounded-md font-mono transition cursor-pointer disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#DFBE82]/20 text-[#DFBE82] border border-[#DFBE82]/40 font-semibold'
                    : 'text-[#ABA69B] hover:text-[#F2EDE4]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* 3. Capa de Aristas */}
        <div className="flex items-center rounded-lg bg-[#121413] border border-[#E6E1D6]/12 p-0.5 text-[11px]">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'analitica', label: 'Analítica (―)' },
              { id: 'analogica', label: 'Analógica (┄)' }
            ] as Array<{ id: DissectionLayerFilter; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLayerFilter(opt.id)}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                layerFilter === opt.id
                  ? 'bg-[#DFBE82]/20 text-[#DFBE82] border border-[#DFBE82]/40 font-medium'
                  : 'text-[#ABA69B] hover:text-[#F2EDE4]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* 4. Rango de Años + Incluir nodos sin fecha */}
        <div className="flex items-center gap-1.5 rounded-lg bg-[#121413] border border-[#E6E1D6]/12 px-2.5 py-1 text-[11px]">
          <span className="text-[10px] font-mono uppercase text-[#8A857B]">Años</span>
          <input
            type="number"
            value={yearMinInput}
            onChange={(e) => setYearMinInput(e.target.value)}
            placeholder={String(yearBounds.min)}
            className="w-16 bg-[#161513] border border-[#E6E1D6]/12 rounded px-1.5 py-0.5 text-xs font-mono text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/50 focus:outline-none"
          />
          <span className="text-[#8A857B]">–</span>
          <input
            type="number"
            value={yearMaxInput}
            onChange={(e) => setYearMaxInput(e.target.value)}
            placeholder={String(yearBounds.max)}
            className="w-16 bg-[#161513] border border-[#E6E1D6]/12 rounded px-1.5 py-0.5 text-xs font-mono text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/50 focus:outline-none"
          />
          <label className="ml-1 inline-flex items-center gap-1 text-[11px] text-[#CFC9BD] cursor-pointer">
            <input
              type="checkbox"
              checked={includeUndated}
              onChange={(e) => setIncludeUndated(e.target.checked)}
              className="accent-[#DFBE82]"
            />
            <span>Incluir nodos sin fecha</span>
          </label>
        </div>

        {/* 5. Límite visible */}
        <div className="flex items-center gap-1.5 rounded-lg bg-[#121413] border border-[#E6E1D6]/12 px-2.5 py-1 text-[11px]">
          <span className="text-[10px] font-mono uppercase text-[#8A857B]">Tope</span>
          <select
            value={maxVisibleNodes}
            onChange={(e) => setMaxVisibleNodes(Number(e.target.value))}
            className="bg-[#161513] text-xs font-mono text-[#F2EDE4] focus:outline-none cursor-pointer"
          >
            <option value={50}>50 nodos</option>
            <option value={100}>100 nodos</option>
            <option value={200}>200 nodos</option>
            <option value={500}>500 nodos</option>
          </select>
        </div>

        {/* 6. Conmutador táctil para notebook: Mover mapa vs Recortar caja */}
        <div className="flex items-center rounded-lg bg-[#121413] border border-[#DFBE82]/30 p-0.5 text-[11px] ml-auto">
          <button
            type="button"
            onClick={() => setPointerMode('pan')}
            className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
              pointerMode === 'pan'
                ? 'bg-[#262420] text-[#F2EDE4] font-medium'
                : 'text-[#ABA69B] hover:text-[#F2EDE4]'
            }`}
          >
            ✋ Mover mapa
          </button>
          <button
            type="button"
            onClick={() => setPointerMode('box')}
            className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
              pointerMode === 'box'
                ? 'bg-[#DFBE82] text-[#121413] font-semibold'
                : 'text-[#DFBE82]/85 hover:text-[#DFBE82]'
            }`}
          >
            ⬚ Recortar caja
          </button>
        </div>
      </header>

      {/* CUERPO PRINCIPAL: PANEL ACORDEÓN IZQUIERDO PLEGABLE + LIENZO CYTOSCAPE */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {drawerOpen && (
          <aside className="w-[330px] sm:w-[350px] shrink-0 h-full bg-[#161513] border-r border-[#DFBE82]/15 overflow-y-auto select-text divide-y divide-white/8">
            {/* ── SECCIÓN 1: INSPECTOR DE ENTIDAD Y DE ARISTA ── */}
            <section>
              <button
                type="button"
                onClick={() => toggleSection('inspector')}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#1C1B18] cursor-pointer transition"
              >
                <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#DFBE82] font-semibold">
                  1. Inspector {inspectedEdge ? '· Arista' : '· Entidad'}
                </span>
                <span className="text-xs text-[#8A857B]">{openSections.inspector ? '▾' : '▸'}</span>
              </button>

              {openSections.inspector && (
                <div className="px-4 pb-4 space-y-3 text-xs">
                  {inspectedEdge ? (
                    /* INSPECTOR DE ARISTA (Auditoría documental y sentido de DERIVA_DE) */
                    (() => {
                      const srcNode = allNodeMap.get(inspectedEdge.source_id);
                      const tgtNode = allNodeMap.get(inspectedEdge.target_id);
                      const layer = resolveDissectionEdgeLayer(inspectedEdge);
                      const bookSource =
                        inspectedEdge.book_or_source_title || inspectedEdge.evidence_book || '';
                      return (
                        <div className="rounded-xl bg-[#121413] border border-[#DFBE82]/25 p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                                layer === 'analogica'
                                  ? 'bg-[#879B8F]/20 text-[#B8CCC0] border border-[#879B8F]/40'
                                  : 'bg-[#DFBE82]/15 text-[#DFBE82] border border-[#DFBE82]/35'
                              }`}
                            >
                              Capa {layer}
                            </span>
                            <button
                              type="button"
                              onClick={() => setInspectedEdgeId(null)}
                              className="text-[11px] text-[#8A857B] hover:text-white cursor-pointer"
                            >
                              Ver nodo ✕
                            </button>
                          </div>

                          {/* Dirección exacta: Origen -> Conector -> Destino */}
                          <div className="rounded-lg bg-[#181715] border border-white/8 p-2.5 space-y-1.5 font-mono text-[11px]">
                            <button
                              type="button"
                              onClick={() => srcNode && focusNodeInCanvas(srcNode.id)}
                              className="block text-left text-[#F2EDE4] hover:text-[#DFBE82] font-semibold cursor-pointer"
                            >
                              {srcNode?.label || inspectedEdge.source_id}
                            </button>
                            <div className="text-[#DFBE82] pl-2">
                              ↓ {inspectedEdge.relation_type || 'VÍNCULO'}
                            </div>
                            <button
                              type="button"
                              onClick={() => tgtNode && focusNodeInCanvas(tgtNode.id)}
                              className="block text-left text-[#F2EDE4] hover:text-[#DFBE82] font-semibold cursor-pointer"
                            >
                              {tgtNode?.label || inspectedEdge.target_id}
                            </button>
                          </div>

                          {inspectedEdge.relation_label && (
                            <p className="text-[#DDD7CB] leading-relaxed">
                              {inspectedEdge.relation_label}
                            </p>
                          )}

                          <div className="space-y-1 pt-1 border-t border-white/8 text-[11px]">
                            <div>
                              <span className="text-[#8A857B] font-mono">Fuente/Libro: </span>
                              <span className="text-[#E6E1D6]">
                                {bookSource || 'Sin libro consignado'}
                              </span>
                            </div>
                            {inspectedEdge.evidence_note && (
                              <div>
                                <span className="text-[#8A857B] font-mono">Nota documental: </span>
                                <span className="text-[#CFC9BD]">{inspectedEdge.evidence_note}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()
                  ) : inspectedNode ? (
                    /* INSPECTOR DE ENTIDAD + CONSULTA MANUAL A TURSO */
                    <div className="rounded-xl bg-[#121413] border border-white/10 p-3.5 space-y-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px] font-mono text-[#DFBE82]">
                          <span className="uppercase">
                            {inspectedNode.subtipo_entidad || inspectedNode.type || 'entidad'}
                          </span>
                          <span>
                            {inspectedNode.year_start != null
                              ? `${inspectedNode.year_start}${
                                  inspectedNode.year_end ? `–${inspectedNode.year_end}` : ''
                                }`
                              : inspectedNode.epoch || 'Sin fecha numérica'}
                          </span>
                        </div>
                        <h3 className="text-base font-serif font-semibold text-[#F5F2EB]">
                          {inspectedNode.label}
                        </h3>
                        {inspectedNode.epoch && inspectedNode.year_start != null && (
                          <div className="text-[11px] text-[#8A857B]">{inspectedNode.epoch}</div>
                        )}
                      </div>

                      {inspectedNode.summary && (
                        <p className="text-xs text-[#CFC9BD] leading-relaxed">
                          {inspectedNode.summary}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {inspectedNode.wikidata_qid && (
                          <a
                            href={`https://www.wikidata.org/wiki/${inspectedNode.wikidata_qid}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-md bg-[#1B1A17] hover:bg-[#25231E] border border-[#DFBE82]/30 text-[10.5px] font-mono text-[#DFBE82] transition"
                          >
                            Wikidata {inspectedNode.wikidata_qid} ↗
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPivotNodeId(inspectedNode.id);
                            setPivotQuery(inspectedNode.label);
                            if (degreeLimit === 'all') setDegreeLimit(2);
                          }}
                          className="px-2.5 py-1 rounded-md bg-[#1B1A17] hover:bg-[#25231E] border border-white/12 text-[10.5px] font-mono text-[#CFC9BD] hover:text-white cursor-pointer transition"
                        >
                          Usar como Pivote
                        </button>
                      </div>

                      {/* Slot de consulta MANUAL a pedido sobre los 1.514 libros de Turso */}
                      <div className="pt-2.5 border-t border-white/8 space-y-2">
                        <button
                          type="button"
                          disabled={tursoState.loading && tursoState.forNodeId === inspectedNode.id}
                          onClick={() => handleManualTursoLookup(inspectedNode)}
                          className="w-full py-1.5 px-3 rounded-lg bg-[#1D1B17] hover:bg-[#27241E] border border-[#DFBE82]/35 text-[11px] font-mono text-[#DFBE82] cursor-pointer transition disabled:opacity-50"
                        >
                          {tursoState.loading && tursoState.forNodeId === inspectedNode.id
                            ? 'Buscando en corpus Turso...'
                            : 'Buscar menciones en mis libros (Turso)'}
                        </button>

                        {tursoState.forNodeId === inspectedNode.id && !tursoState.loading && (
                          <div className="space-y-1.5">
                            {tursoState.notice ? (
                              <div className="rounded-lg bg-[#181714] border border-white/10 p-2.5 text-[11px] text-[#ABA69B] leading-relaxed">
                                {tursoState.notice}
                              </div>
                            ) : tursoState.hits.length === 0 ? (
                              <div className="text-[11px] text-[#8A857B]">
                                Sin fragmentos directos para «{inspectedNode.label}» en el índice FTS5 de Turso.
                              </div>
                            ) : (
                              tursoState.hits.map((h, i) => (
                                <div
                                  key={`${h.book}-${i}`}
                                  className="rounded-lg bg-[#181714] border border-white/8 p-2.5 space-y-1"
                                >
                                  <div className="text-[10.5px] font-mono text-[#DFBE82] truncate">
                                    {h.author} · {h.book}
                                  </div>
                                  <p className="text-[11px] text-[#CFC9BD] leading-snug line-clamp-3">
                                    {h.excerpt}
                                  </p>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[#8A857B] leading-relaxed">
                      Hacé clic en cualquier círculo (nodo) o flecha (arista) del lienzo para auditar sus fechas, dirección exacta y fuentes.
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* ── SECCIÓN 2: LENTES MATEMÁTICOS (CÁLCULO PURO EN CLIENTE, CERO IA) ── */}
            <section>
              <button
                type="button"
                onClick={() => toggleSection('lenses')}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#1C1B18] cursor-pointer transition"
              >
                <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#DFBE82] font-semibold">
                  2. Lentes Matemáticos (0 IA)
                </span>
                <span className="text-xs text-[#8A857B]">{openSections.lenses ? '▾' : '▸'}</span>
              </button>

              {openSections.lenses && (
                <div className="px-4 pb-4 space-y-4 text-xs">
                  {/* Lente A: Detector de Islas (Componentes Conexos) */}
                  <div className="rounded-xl bg-[#121413] border border-white/10 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-mono uppercase text-[#CFC9BD]">
                        Islas / Componentes
                      </span>
                      <span className="text-[10.5px] font-mono text-[#DFBE82]">
                        {islands.length} {islands.length === 1 ? 'isla' : 'islas'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {islands.map((isl) => {
                        const active = activeIslandIndex === isl.index;
                        return (
                          <button
                            key={isl.index}
                            type="button"
                            onClick={() => focusIslandInCanvas(isl.index)}
                            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-mono border transition cursor-pointer ${
                              active
                                ? 'bg-[#DFBE82] text-[#121413] border-[#DFBE82] font-semibold'
                                : 'bg-[#181715] text-[#CFC9BD] border-white/10 hover:border-[#DFBE82]/45'
                            }`}
                            title={`Núcleo: ${isl.leadLabel}`}
                          >
                            Isla {isl.index}: {isl.size} nodos ({isl.leadLabel.split(' ').slice(-1)[0]})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Lente B: Puentes de Intermediación (Brandes) */}
                  <div className="rounded-xl bg-[#121413] border border-white/10 p-3 space-y-2.5">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-[10.5px] font-mono uppercase text-[#CFC9BD]">
                        Puentes de Intermediación
                      </span>
                      <input
                        type="checkbox"
                        checked={bridgesEnabled}
                        onChange={(e) => setBridgesEnabled(e.target.checked)}
                        className="accent-[#DFBE82]"
                      />
                    </label>
                    {bridgeAnalysis.ranking.length > 0 ? (
                      <div className="space-y-1">
                        {bridgeAnalysis.ranking.slice(0, 5).map((b) => (
                          <button
                            key={b.nodeId}
                            type="button"
                            onClick={() => {
                              setBridgesEnabled(true);
                              focusNodeInCanvas(b.nodeId);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-[#1B1A17] text-left cursor-pointer transition"
                          >
                            <span className="truncate text-[#E6E1D6]">{b.label}</span>
                            <span className="font-mono text-[10.5px] text-[#DFBE82] shrink-0">
                              {b.flowPct}% · {b.degree}v
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#8A857B]">
                        Sin nodos bisagra en este recorte.
                      </div>
                    )}
                  </div>

                  {/* Lente C: Camino más corto (Dijkstra sobre capa activa) */}
                  <div className="rounded-xl bg-[#121413] border border-white/10 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-mono uppercase text-[#CFC9BD]">
                        Camino más corto
                      </span>
                      {(pathNodeAId || pathNodeBId) && (
                        <button
                          type="button"
                          onClick={() => {
                            setPathNodeAId('');
                            setPathNodeBId('');
                          }}
                          className="text-[10px] font-mono text-[#8A857B] hover:text-white cursor-pointer"
                        >
                          Limpiar
                        </button>
                      )}
                    </div>

                    <select
                      value={pathNodeAId}
                      onChange={(e) => setPathNodeAId(e.target.value)}
                      className="w-full rounded-lg bg-[#181715] border border-white/12 px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#DFBE82]/50 focus:outline-none"
                    >
                      <option value="">Nodo A (origen)...</option>
                      {sortedVisibleNodesAlpha.map((n) => (
                        <option key={`a-${n.id}`} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={pathNodeBId}
                      onChange={(e) => setPathNodeBId(e.target.value)}
                      className="w-full rounded-lg bg-[#181715] border border-white/12 px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#DFBE82]/50 focus:outline-none"
                    >
                      <option value="">Nodo B (destino)...</option>
                      {sortedVisibleNodesAlpha.map((n) => (
                        <option key={`b-${n.id}`} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                    </select>

                    {shortestPath && (
                      <div className="pt-1">
                        {shortestPath.found ? (
                          <div className="rounded-lg bg-[#181715] border border-[#DFBE82]/30 p-2.5 space-y-1">
                            <div className="text-[10.5px] font-mono text-[#DFBE82]">
                              Ruta hallada: {shortestPath.hops}{' '}
                              {shortestPath.hops === 1 ? 'salto' : 'saltos'}
                            </div>
                            <div className="text-[11px] text-[#E6E1D6] leading-relaxed">
                              {shortestPath.nodeIds
                                .map((id) => visibleNodeMap.get(id)?.label || id)
                                .join(' → ')}
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-lg bg-[#221715] border border-[#D97757]/40 p-2.5 text-[11px] text-[#F0B8A6]">
                            Sin conexión en esta capa — mundos aislados
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Lente D: Detector de Ausencias (≥2 vecinos en común + ventana ±N años) */}
                  <div className="rounded-xl bg-[#121413] border border-white/10 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={absencesEnabled}
                          onChange={(e) => setAbsencesEnabled(e.target.checked)}
                          className="accent-[#D97757]"
                        />
                        <span className="text-[10.5px] font-mono uppercase text-[#CFC9BD]">
                          Detector de Ausencias
                        </span>
                      </label>
                      <div className="flex items-center gap-1 text-[10.5px] font-mono text-[#ABA69B]">
                        <span>±</span>
                        <input
                          type="number"
                          min={5}
                          max={250}
                          step={5}
                          value={absenceWindowYears}
                          onChange={(e) =>
                            setAbsenceWindowYears(Math.max(0, Number(e.target.value) || 30))
                          }
                          className="w-12 rounded bg-[#181715] border border-white/12 px-1 py-0.5 text-center text-[#F2EDE4]"
                        />
                        <span>a</span>
                      </div>
                    </div>

                    {absencesEnabled && (
                      <div className="space-y-1.5">
                        {absences.length === 0 ? (
                          <div className="text-[11px] text-[#8A857B]">
                            Sin ausencias detectadas con ≥2 vecinos en común dentro de ±
                            {absenceWindowYears} años (nodos sin fecha excluidos).
                          </div>
                        ) : (
                          absences.slice(0, 6).map((ab) => (
                            <div
                              key={ab.id}
                              onClick={() => focusNodeInCanvas(ab.nodeAId)}
                              className="rounded-lg bg-[#1A1614] hover:bg-[#231D1A] border border-[#D97757]/35 p-2 cursor-pointer transition space-y-0.5"
                            >
                              <div className="text-[11px] font-medium text-[#F2DFD7]">
                                {ab.nodeALabel} ({ab.yearA}) ┄ {ab.nodeBLabel} ({ab.yearB})
                              </div>
                              <div className="text-[10px] font-mono text-[#D97757]">
                                {ab.sharedNeighborIds.length} vecinos comunes (
                                {ab.sharedNeighborLabels.slice(0, 2).join(', ')}) · Δ {ab.yearGap}a
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* ── SECCIÓN 3: MAQUETA VISUAL DE EDICIÓN DE ARISTAS (BLOQUEADA HASTA FASE 1D) ── */}
            <section>
              <button
                type="button"
                onClick={() => toggleSection('editor')}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#1C1B18] cursor-pointer transition"
              >
                <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#8A857B] font-semibold">
                  3. Nueva Arista (Fase 1D)
                </span>
                <span className="text-xs text-[#8A857B]">{openSections.editor ? '▾' : '▸'}</span>
              </button>

              {openSections.editor && (
                <div className="px-4 pb-4 space-y-2.5 text-xs opacity-75">
                  <div className="rounded-lg bg-[#1A1815] border border-[#DFBE82]/20 p-2.5 text-[11px] text-[#ABA69B]">
                    Maqueta de solo vista en Fase 1C (sin escritura en D1 hasta aprobar Fase 1D).
                  </div>
                  <div className="space-y-2 pointer-events-none">
                    <input
                      type="text"
                      disabled
                      value={inspectedNode?.label || 'Nodo Origen...'}
                      className="w-full rounded-lg bg-[#121413] border border-white/10 px-2.5 py-1.5 text-xs text-[#8A857B]"
                    />
                    <input
                      type="text"
                      disabled
                      value="Nodo Destino..."
                      className="w-full rounded-lg bg-[#121413] border border-white/10 px-2.5 py-1.5 text-xs text-[#8A857B]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        disabled
                        value="analitica"
                        className="rounded-lg bg-[#121413] border border-white/10 px-2.5 py-1.5 text-xs font-mono text-[#8A857B]"
                      />
                      <input
                        type="text"
                        disabled
                        value="DERIVA_DE"
                        className="rounded-lg bg-[#121413] border border-white/10 px-2.5 py-1.5 text-xs font-mono text-[#8A857B]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled
                      className="w-full py-1.5 rounded-lg bg-[#24221E] border border-white/10 text-[11px] font-mono text-[#8A857B]"
                    >
                      Guardar arista en D1 (Habilitado en 1D)
                    </button>
                  </div>
                </div>
              )}
            </section>
          </aside>
        )}

        {/* LIENZO CYTOSCAPE CRUDO (SIN FOTOS) */}
        <div className="relative flex-1 min-h-0 h-full bg-[#121413]">
          <div ref={containerRef} className="w-full h-full" />

          {/* Contador discreto de Recorte Activo + Estado del subgrafo */}
          <div className="absolute left-3.5 bottom-3.5 z-20 flex flex-wrap items-center gap-2">
            <div className="rounded-xl bg-[#161513]/95 border border-[#DFBE82]/30 px-3 py-1.5 text-xs font-mono text-[#E6E1D6] shadow-xl backdrop-blur-md flex items-center gap-2.5">
              <span>
                Recorte activo:{' '}
                <strong className="text-[#DFBE82]">{cropStats.nodes.length}</strong> nodos ·{' '}
                <strong className="text-[#DFBE82]">{cropStats.edges.length}</strong> aristas
              </span>
              {cropStats.nodes.length > 0 ? (
                <button
                  type="button"
                  onClick={handleClearCrop}
                  className="px-2 py-0.5 rounded bg-[#24221E] hover:bg-[#2F2C26] text-[10.5px] text-[#CFC9BD] hover:text-white border border-white/10 cursor-pointer transition"
                >
                  Limpiar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSelectAllVisible}
                  className="px-2 py-0.5 rounded bg-[#24221E] hover:bg-[#2F2C26] text-[10.5px] text-[#ABA69B] hover:text-[#DFBE82] border border-white/10 cursor-pointer transition"
                >
                  Tomar visibles
                </button>
              )}
            </div>

            <div className="rounded-xl bg-[#161513]/90 border border-white/10 px-3 py-1.5 text-[11px] font-mono text-[#ABA69B] backdrop-blur-md">
              Visibles: {subgraph.visibleNodes.length} nodos · {subgraph.visibleEdges.length} aristas
              {subgraph.wasCapped && (
                <span className="text-[#DFBE82] ml-1.5">
                  (tope aplicado sobre {subgraph.totalBeforeCap})
                </span>
              )}
            </div>
          </div>

          {/* Controles rápidos de encuadre y reseteo */}
          <div className="absolute right-3.5 bottom-3.5 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => cyRef.current?.fit(undefined, 48)}
              className="px-2.5 py-1.5 rounded-xl bg-[#161513]/95 hover:bg-[#22201C] border border-white/12 text-[11px] font-mono text-[#CFC9BD] hover:text-white cursor-pointer transition"
            >
              ⌖ Centrar
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-2.5 py-1.5 rounded-xl bg-[#161513]/95 hover:bg-[#22201C] border border-white/12 text-[11px] font-mono text-[#ABA69B] hover:text-[#DFBE82] cursor-pointer transition"
            >
              Reiniciar filtros
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BentoDissectionView;
