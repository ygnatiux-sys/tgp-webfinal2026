/**
 * src/components/bento-graph/canvas/BentoDissectionView.tsx
 * FASE 1B — Vista "Mesa de Disección" (Modo estudio crudo, inspirada en Six Degrees of Francis Bacon).
 * - Componente 100 % desacoplado: recibe `nodes`, `edges` y callbacks genéricos desde `dissectionMath.ts`,
 *   listo para reutilizarse sin duplicar código tanto en `grafo.thegreatpuzzleproject.com` como en `atlas.thegreatpuzzleproject.com`.
 * - Lienzo oscuro TGP (#121413 / #161513), nodos circulares sin fotos (radio proporcional al grado),
 *   aristas continuas (analítica) vs punteadas (analógica) con flecha direccional real.
 * - Barra superior estilo Six Degrees: Nodo Pivote, Grados BFS (1, 2, 3, Todos), Rango de Años + checkbox "Incluir nodos sin fecha",
 *   Capa de Aristas, Límite visible (tope 100 por defecto) y conmutador táctil `Mover mapa` / `Recortar caja` (box selection).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeDatasetYearBounds,
  computeDissectionSubgraph,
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

export interface BentoDissectionViewProps<
  N extends DissectionNode = DissectionNode,
  E extends DissectionEdge = DissectionEdge
> {
  nodes: N[];
  edges: E[];
  initialPivotNodeId?: string | null;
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

export function BentoDissectionView<
  N extends DissectionNode = DissectionNode,
  E extends DissectionEdge = DissectionEdge
>({
  nodes,
  edges,
  initialPivotNodeId = null,
  onSelectNode,
  onCropSelectionChange
}: BentoDissectionViewProps<N, E>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<any>(null);

  const yearBounds = useMemo(() => computeDatasetYearBounds(nodes), [nodes]);

  // Estado de filtros Six Degrees
  const [pivotNodeId, setPivotNodeId] = useState<string | null>(initialPivotNodeId);
  const [pivotQuery, setPivotQuery] = useState<string>('');
  const [pivotDropdownOpen, setPivotDropdownOpen] = useState<boolean>(false);
  const [degreeLimit, setDegreeLimit] = useState<DissectionDegreeLimit>('all');
  const [layerFilter, setLayerFilter] = useState<DissectionLayerFilter>('all');
  const [yearMinInput, setYearMinInput] = useState<string>('');
  const [yearMaxInput, setYearMaxInput] = useState<string>('');
  const [includeUndated, setIncludeUndated] = useState<boolean>(true);
  const [maxVisibleNodes, setMaxVisibleNodes] = useState<number>(100);

  // Modo de interacción táctil para notebook: 'pan' (Mover mapa) vs 'box' (Recortar caja)
  const [pointerMode, setPointerMode] = useState<'pan' | 'box'>('pan');

  // Recorte manual activo (subgrafo seleccionado con Shift+clic o Recortar caja)
  const [croppedNodeIds, setCroppedNodeIds] = useState<string[]>([]);

  const pivotSearchRef = useRef<HTMLDivElement | null>(null);

  // Cerrar buscador de pivote al hacer clic afuera
  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (pivotSearchRef.current && !pivotSearchRef.current.contains(ev.target as Node)) {
        setPivotDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Si el pivote seleccionado deja de existir al cambiar de constelación/hub, limpiar pivote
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

  // Subgrafo filtrado matemáticamente (capa -> BFS bidireccional -> rango años + sin fecha -> tope 100)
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

  // Candidatos para el selector buscable de Nodo Pivote
  const pivotMatches = useMemo(() => {
    const q = pivotQuery.trim().toLowerCase();
    const sorted = [...nodes].sort((a, b) => a.label.localeCompare(b.label, 'es'));
    if (!q) return sorted.slice(0, 40);
    return sorted.filter((n) => n.label.toLowerCase().includes(q)).slice(0, 30);
  }, [nodes, pivotQuery]);

  const activePivotNode = useMemo(
    () => (pivotNodeId ? nodes.find((n) => n.id === pivotNodeId) || null : null),
    [nodes, pivotNodeId]
  );

  // Cálculo del recorte activo (X nodos · Y aristas internas entre los nodos seleccionados)
  const cropStats = useMemo(() => {
    if (croppedNodeIds.length === 0) {
      return { nodes: [] as N[], edges: [] as E[] };
    }
    const visibleMap = new Map(subgraph.visibleNodes.map((n) => [n.id, n]));
    const selectedNodes = croppedNodeIds
      .map((id) => visibleMap.get(id))
      .filter((n): n is N => Boolean(n));
    const selectedSet = new Set(selectedNodes.map((n) => n.id));
    const inducedEdges = subgraph.visibleEdges.filter(
      (e) => selectedSet.has(e.source_id) && selectedSet.has(e.target_id)
    );
    return { nodes: selectedNodes, edges: inducedEdges };
  }, [croppedNodeIds, subgraph.visibleNodes, subgraph.visibleEdges]);

  useEffect(() => {
    onCropSelectionChange?.(cropStats);
  }, [cropStats, onCropSelectionChange]);

  // Construcción y actualización limpia del lienzo Cytoscape (sin fotos, círculos puros)
  useEffect(() => {
    let destroyed = false;
    const nodeById = new Map<string, N>(subgraph.visibleNodes.map((n) => [n.id, n]));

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
        const size = Math.max(20, Math.min(50, 20 + Math.round(Math.sqrt(deg) * 7)));
        const pal = resolveNodePalette(n);
        const isPivot = pivotNodeId === n.id;

        elements.push({
          data: {
            id: n.id,
            label: n.label,
            size: isPivot ? Math.max(size + 8, 38) : size,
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
            relLabel: e.relation_type || e.relation_label || ''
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
            selector: 'edge:selected',
            style: {
              width: 2.3,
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
        const ids: string[] = cy
          .$('node:selected')
          .map((ele: any) => String(ele.id()));
        setCroppedNodeIds(ids);
      };

      cy.on('select unselect', 'node', syncSelectedNodes);

      cy.on('tap', 'node', (evt: any) => {
        const clickedId = String(evt.target.id());
        const raw = nodeById.get(clickedId);
        const origEvent = evt.originalEvent as MouseEvent | undefined;
        const isAdditiveClick = Boolean(origEvent?.shiftKey || pointerMode === 'box');

        // En modo Mover mapa sin Shift, un clic simple inspecciona el nodo sin destruir un recorte si no había
        if (!isAdditiveClick && cy.$('node:selected').length <= 1) {
          cy.$('node:selected').unselect();
          evt.target.select();
        }
        if (raw && onSelectNode && !isAdditiveClick) {
          onSelectNode(raw);
        }
      });

      // Restaurar selección previa si seguían visibles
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

  // Conmutar en caliente entre Mover mapa (panning) y Recortar caja (box selection directo en touchpad)
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.userPanningEnabled(pointerMode === 'pan');
    cy.boxSelectionEnabled(true);
  }, [pointerMode]);

  const handleClearCrop = () => {
    const cy = cyRef.current;
    if (cy) {
      cy.$('node:selected').unselect();
    }
    setCroppedNodeIds([]);
  };

  const handleSelectAllVisible = () => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.nodes().select();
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
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#121413] text-[#E6E1D6] select-none overflow-hidden">
      {/* BARRA SUPERIOR FIJA DE FILTROS (ESTILO SIX DEGREES OF FRANCIS BACON) */}
      <header className="shrink-0 bg-[#161513] border-b border-[#DFBE82]/15 px-3.5 py-2.5 flex flex-wrap items-center gap-2.5 z-20">
        {/* 1. Buscador / Selector de Nodo Pivote */}
        <div ref={pivotSearchRef} className="relative min-w-[215px] max-w-[260px]">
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
          title={
            activePivotNode
              ? 'Grados de separación desde el Nodo Pivote (entrantes y salientes)'
              : 'Elegí primero un Nodo Pivote para filtrar por grados'
          }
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

        {/* 3. Capa de Aristas (Todas / Solo Analítica / Solo Analógica) */}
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

        {/* 4. Rango de Años + Checkbox "Incluir nodos sin fecha" */}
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
          <label
            className="ml-1 inline-flex items-center gap-1 text-[11px] text-[#CFC9BD] cursor-pointer"
            title="Mantiene visibles conceptos, símbolos o entidades sin año numérico"
          >
            <input
              type="checkbox"
              checked={includeUndated}
              onChange={(e) => setIncludeUndated(e.target.checked)}
              className="accent-[#DFBE82]"
            />
            <span>Incluir nodos sin fecha</span>
          </label>
        </div>

        {/* 5. Límite visible (por defecto 100 nodos) */}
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
        <div
          className="flex items-center rounded-lg bg-[#121413] border border-[#DFBE82]/30 p-0.5 text-[11px] ml-auto"
          title="Alternar entre arrastrar el lienzo o encerrar nodos en una caja con el touchpad"
        >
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

      {/* LIENZO CYTOSCAPE CRUDO (SIN FOTOS) */}
      <div className="relative flex-1 min-h-0 w-full bg-[#121413]">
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

        {/* Controles rápidos de encuadre y reseteo en esquina inferior derecha */}
        <div className="absolute right-3.5 bottom-3.5 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => cyRef.current?.fit(undefined, 48)}
            className="px-2.5 py-1.5 rounded-xl bg-[#161513]/95 hover:bg-[#22201C] border border-white/12 text-[11px] font-mono text-[#CFC9BD] hover:text-white cursor-pointer transition"
            title="Centrar subgrafo en pantalla"
          >
            ⌖ Centrar
          </button>
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-2.5 py-1.5 rounded-xl bg-[#161513]/95 hover:bg-[#22201C] border border-white/12 text-[11px] font-mono text-[#ABA69B] hover:text-[#DFBE82] cursor-pointer transition"
            title="Restablecer todos los filtros de la mesa"
          >
            Reiniciar filtros
          </button>
        </div>
      </div>
    </div>
  );
}

export default BentoDissectionView;
