/**
 * src/lib/dissectionMath.ts
 * Motor matemático puro y 100 % desacoplado para la "Mesa de Disección" (Six Degrees of Francis Bacon).
 * - Sin dependencias de `grafo` ni de esquemas exclusivos: opera sobre `DissectionNode` y `DissectionEdge`
 *   para poder reutilizarse idéntico en `grafo.thegreatpuzzleproject.com` y `atlas.thegreatpuzzleproject.com`.
 * - Incluye:
 *   1) Filtrado capa -> BFS bidireccional (1°/2°/3°/Todos) -> Rango de años + sin fecha -> Tope priorizado.
 *   2) Puentes de Intermediación (algoritmo exacto de Brandes en % 0..100).
 *   3) Camino más corto (BFS / Dijkstra no ponderado sobre la capa activa).
 *   4) Detector de Islas (componentes conexos ordenados de mayor a menor).
 *   5) Detector de Ausencias (≥2 vecinos en común + ventana temporal ±N años, excluyendo nodos sin `year_start`).
 */

export type DissectionLayerFilter = 'all' | 'analitica' | 'analogica';
export type DissectionDegreeLimit = 1 | 2 | 3 | 'all';

export interface DissectionRagBookItem {
  titulo: string;
  autor?: string;
  tipo: 'obra_propia' | 'mencion';
}

export interface DissectionNode {
  id: string;
  label: string;
  type?: string;
  subtipo_entidad?: string | null;
  epoch?: string | null;
  year_start?: number | null;
  year_end?: number | null;
  summary?: string | null;
  wikidata_qid?: string | null;
  primary_image_url?: string | null;
  ecosystem_links?: Array<{ tipo?: string; titulo: string; url: string }>;
  rag_books_count?: number | null;
  rag_books_preview_json?: string | null;
  rag_books_preview?: DissectionRagBookItem[];
}

export interface DissectionEdge {
  id: string;
  source_id: string;
  target_id: string;
  layer?: string | null;
  category?: string | null;
  relation_type?: string | null;
  relation_label?: string | null;
  weight?: number | null;
  evidence_note?: string | null;
  book_or_source_title?: string | null;
  evidence_book?: string | null;
}

export interface DissectionFilterOptions {
  pivotNodeId: string | null;
  degreeLimit: DissectionDegreeLimit;
  layerFilter: DissectionLayerFilter;
  yearMin: number | null;
  yearMax: number | null;
  includeUndated: boolean;
  hideIsolated?: boolean;
  maxVisibleNodes: number;
}

export interface DissectionSubgraphResult<
  N extends DissectionNode = DissectionNode,
  E extends DissectionEdge = DissectionEdge
> {
  visibleNodes: N[];
  visibleEdges: E[];
  degreeByNode: Map<string, number>;
  hopDistanceByNode: Map<string, number>;
  totalBeforeCap: number;
  wasCapped: boolean;
}

export interface DissectionBridgeRankItem {
  nodeId: string;
  label: string;
  flowPct: number;
  degree: number;
}

export interface DissectionShortestPathResult {
  found: boolean;
  nodeIds: string[];
  edgeIds: string[];
  hops: number;
}

export interface DissectionIsland {
  index: number;
  nodeIds: string[];
  size: number;
  leadLabel: string;
}

export interface DissectionAbsenceCandidate {
  id: string;
  nodeAId: string;
  nodeALabel: string;
  yearA: number;
  nodeBId: string;
  nodeBLabel: string;
  yearB: number;
  yearGap: number;
  sharedNeighborIds: string[];
  sharedNeighborLabels: string[];
}

/**
 * Normaliza la capa de una arista a 'analitica' o 'analogica' sin depender de módulos externos.
 */
export function resolveDissectionEdgeLayer(edge: DissectionEdge): 'analitica' | 'analogica' {
  const rawLayer = String(edge.layer || '').trim().toLowerCase();
  if (rawLayer === 'analogica') return 'analogica';
  if (rawLayer === 'analitica') return 'analitica';

  const rawCat = String(edge.category || '').trim().toUpperCase();
  if (rawCat === 'ANALOGICA') return 'analogica';

  const rel = String(edge.relation_type || '').trim().toUpperCase();
  if (rel === 'RESUENA_CON' || rel === 'MUTA_EN' || rel === 'ENCARNA_HIPOTESIS') {
    return 'analogica';
  }
  return 'analitica';
}

/**
 * Extrae un año numérico únicamente si existe `year_start` válido.
 * Si un nodo conceptual/simbólico no tiene `year_start` numérico, devuelve `null`.
 */
export function extractNumericNodeYear(node: DissectionNode): number | null {
  if (typeof node.year_start === 'number' && Number.isFinite(node.year_start)) {
    return node.year_start;
  }
  return null;
}

/**
 * Calcula el rango global [minYear, maxYear] disponible en el dataset actual.
 */
export function computeDatasetYearBounds(nodes: DissectionNode[]): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const n of nodes) {
    const y = extractNumericNodeYear(n);
    if (y !== null) {
      if (y < min) min = y;
      if (y > max) max = y;
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: -500, max: 2026 };
  }
  return { min, max };
}

/**
 * Filtra y recorta el grafo para la Mesa de Disección cumpliendo el orden estricto:
 * 1. Filtra primero las aristas según la capa activa (`all` | `analitica` | `analogica`).
 * 2. Si hay Nodo Pivote y `degreeLimit` (1, 2 o 3), ejecuta BFS no dirigido (entrantes + salientes).
 * 3. Aplica el filtro de rango de años (`yearMin` .. `yearMax`), conservando los nodos sin `year_start`
 *    cuando `includeUndated` está activo.
 * 4. Aplica el tope `maxVisibleNodes` priorizando menor distancia al pivote y mayor grado de conexión.
 * 5. Devuelve las aristas dirigidas originales entre los nodos visibles.
 */
export function computeDissectionSubgraph<
  N extends DissectionNode,
  E extends DissectionEdge
>(
  nodes: N[],
  edges: E[],
  options: DissectionFilterOptions
): DissectionSubgraphResult<N, E> {
  const {
    pivotNodeId,
    degreeLimit,
    layerFilter,
    yearMin,
    yearMax,
    includeUndated,
    hideIsolated = false,
    maxVisibleNodes
  } = options;

  const nodeMap = new Map<string, N>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
  }

  const layerFilteredEdges = edges.filter((e) => {
    if (!nodeMap.has(e.source_id) || !nodeMap.has(e.target_id)) return false;
    if (layerFilter === 'all') return true;
    return resolveDissectionEdgeLayer(e) === layerFilter;
  });

  const fullDegreeMap = new Map<string, number>();
  const undirectedAdj = new Map<string, Set<string>>();
  for (const n of nodes) {
    fullDegreeMap.set(n.id, 0);
    undirectedAdj.set(n.id, new Set());
  }
  for (const e of layerFilteredEdges) {
    fullDegreeMap.set(e.source_id, (fullDegreeMap.get(e.source_id) || 0) + 1);
    fullDegreeMap.set(e.target_id, (fullDegreeMap.get(e.target_id) || 0) + 1);
    if (e.source_id !== e.target_id) {
      undirectedAdj.get(e.source_id)?.add(e.target_id);
      undirectedAdj.get(e.target_id)?.add(e.source_id);
    }
  }

  const hopDistanceByNode = new Map<string, number>();
  const hasValidPivot = Boolean(pivotNodeId && nodeMap.has(pivotNodeId));

  if (hasValidPivot && pivotNodeId) {
    const maxHops = degreeLimit === 'all' ? Infinity : degreeLimit;
    const queue: Array<{ id: string; dist: number }> = [{ id: pivotNodeId, dist: 0 }];
    hopDistanceByNode.set(pivotNodeId, 0);

    let head = 0;
    while (head < queue.length) {
      const current = queue[head++];
      if (current.dist >= maxHops) continue;
      const neighbors = undirectedAdj.get(current.id);
      if (!neighbors) continue;
      for (const nextId of neighbors) {
        if (!hopDistanceByNode.has(nextId)) {
          hopDistanceByNode.set(nextId, current.dist + 1);
          queue.push({ id: nextId, dist: current.dist + 1 });
        }
      }
    }
  }

  const candidateNodes = nodes.filter((n) => {
    if (hideIsolated && (fullDegreeMap.get(n.id) || 0) === 0) {
      return false;
    }
    if (hasValidPivot && degreeLimit !== 'all' && !hopDistanceByNode.has(n.id)) {
      return false;
    }
    if (hasValidPivot && n.id === pivotNodeId) {
      return true;
    }
    const y = extractNumericNodeYear(n);
    if (y === null) {
      return includeUndated;
    }
    if (yearMin !== null && y < yearMin) return false;
    if (yearMax !== null && y > yearMax) return false;
    return true;
  });

  const totalBeforeCap = candidateNodes.length;
  const safeCap = Math.max(5, maxVisibleNodes || 100);

  const sortedCandidates = [...candidateNodes].sort((a, b) => {
    if (hasValidPivot && pivotNodeId) {
      if (a.id === pivotNodeId) return -1;
      if (b.id === pivotNodeId) return 1;
      const da = hopDistanceByNode.get(a.id) ?? 999;
      const db = hopDistanceByNode.get(b.id) ?? 999;
      if (da !== db) return da - db;
    }
    const degA = fullDegreeMap.get(a.id) || 0;
    const degB = fullDegreeMap.get(b.id) || 0;
    if (degB !== degA) return degB - degA;
    return a.label.localeCompare(b.label, 'es');
  });

  const visibleNodes = sortedCandidates.slice(0, safeCap);
  const wasCapped = totalBeforeCap > visibleNodes.length;
  const visibleIdSet = new Set<string>(visibleNodes.map((n) => n.id));

  const visibleEdges = layerFilteredEdges.filter(
    (e) => visibleIdSet.has(e.source_id) && visibleIdSet.has(e.target_id)
  );

  const degreeByNode = new Map<string, number>();
  for (const n of visibleNodes) {
    degreeByNode.set(n.id, 0);
  }
  for (const e of visibleEdges) {
    degreeByNode.set(e.source_id, (degreeByNode.get(e.source_id) || 0) + 1);
    degreeByNode.set(e.target_id, (degreeByNode.get(e.target_id) || 0) + 1);
  }

  return {
    visibleNodes,
    visibleEdges,
    degreeByNode,
    hopDistanceByNode,
    totalBeforeCap,
    wasCapped
  };
}

/**
 * LENTE 1 — Algoritmo exacto de Centralidad de Intermediación (Brandes no ponderado, normalizado 0..100 %).
 * Puro y autónomo (sin modificar `BentoSigmaMetricsView.tsx`).
 */
export function computeBetweennessMap(
  nodeIds: string[],
  edges: DissectionEdge[]
): Map<string, number> {
  const validSet = new Set(nodeIds);
  const adj = new Map<string, string[]>();
  nodeIds.forEach((id) => adj.set(id, []));

  const seenPairs = new Set<string>();
  for (const e of edges) {
    const s = e.source_id;
    const t = e.target_id;
    if (s === t || !validSet.has(s) || !validSet.has(t)) continue;
    const pairKey = s < t ? `${s}|${t}` : `${t}|${s}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    adj.get(s)?.push(t);
    adj.get(t)?.push(s);
  }

  const cb = new Map<string, number>();
  nodeIds.forEach((id) => cb.set(id, 0));

  for (const s of nodeIds) {
    const stack: string[] = [];
    const pred = new Map<string, string[]>();
    const sigma = new Map<string, number>();
    const dist = new Map<string, number>();

    nodeIds.forEach((v) => {
      pred.set(v, []);
      sigma.set(v, 0);
      dist.set(v, -1);
    });
    sigma.set(s, 1);
    dist.set(s, 0);

    const queue: string[] = [s];
    let head = 0;
    while (head < queue.length) {
      const v = queue[head++];
      stack.push(v);
      const dv = dist.get(v)!;
      for (const w of adj.get(v) || []) {
        if (dist.get(w)! < 0) {
          queue.push(w);
          dist.set(w, dv + 1);
        }
        if (dist.get(w)! === dv + 1) {
          sigma.set(w, sigma.get(w)! + sigma.get(v)!);
          pred.get(w)!.push(v);
        }
      }
    }

    const delta = new Map<string, number>();
    nodeIds.forEach((v) => delta.set(v, 0));
    while (stack.length > 0) {
      const w = stack.pop()!;
      for (const v of pred.get(w) || []) {
        const contrib = (sigma.get(v)! / Math.max(1, sigma.get(w)!)) * (1 + delta.get(w)!);
        delta.set(v, delta.get(v)! + contrib);
      }
      if (w !== s) {
        cb.set(w, cb.get(w)! + delta.get(w)!);
      }
    }
  }

  let maxVal = 0;
  cb.forEach((v) => {
    if (v > maxVal) maxVal = v;
  });
  const pct = new Map<string, number>();
  cb.forEach((v, k) => pct.set(k, maxVal > 0 ? Math.round((v / maxVal) * 100) : 0));
  return pct;
}

export function rankBridgeNodes(
  nodes: DissectionNode[],
  edges: DissectionEdge[],
  degreeByNode: Map<string, number>,
  limit = 8
): { flowByNode: Map<string, number>; ranking: DissectionBridgeRankItem[] } {
  const ids = nodes.map((n) => n.id);
  const flowByNode = computeBetweennessMap(ids, edges);
  const ranking = nodes
    .map((n) => ({
      nodeId: n.id,
      label: n.label,
      flowPct: flowByNode.get(n.id) || 0,
      degree: degreeByNode.get(n.id) || 0
    }))
    .filter((item) => item.flowPct > 0)
    .sort((a, b) => b.flowPct - a.flowPct || b.degree - a.degree)
    .slice(0, limit);
  return { flowByNode, ranking };
}

/**
 * LENTE 2 — Camino más corto (ruta mínima / Dijkstra uniforme) entre Nodo A y Nodo B
 * sobre las aristas visibles de la capa activa (recorrido no dirigido para hallar cadena histórica,
 * devolviendo los IDs exactos de nodos y aristas que conectan A con B).
 */
export function computeShortestPath(
  nodes: DissectionNode[],
  edges: DissectionEdge[],
  startNodeId: string,
  endNodeId: string
): DissectionShortestPathResult {
  if (!startNodeId || !endNodeId) {
    return { found: false, nodeIds: [], edgeIds: [], hops: 0 };
  }
  if (startNodeId === endNodeId) {
    return { found: true, nodeIds: [startNodeId], edgeIds: [], hops: 0 };
  }

  const validIds = new Set(nodes.map((n) => n.id));
  if (!validIds.has(startNodeId) || !validIds.has(endNodeId)) {
    return { found: false, nodeIds: [], edgeIds: [], hops: 0 };
  }

  // Adyacencia con referencia a la arista real (menor peso inverso si hubiera varias aristas entre el mismo par)
  const adj = new Map<string, Array<{ neighborId: string; edgeId: string; cost: number }>>();
  validIds.forEach((id) => adj.set(id, []));

  for (const e of edges) {
    if (!validIds.has(e.source_id) || !validIds.has(e.target_id) || e.source_id === e.target_id) {
      continue;
    }
    // Todas las aristas valen 1 salto (desempate suave a favor de aristas con mayor evidencia/weight)
    const w = Math.max(1, Number(e.weight) || 1);
    const cost = 1 - Math.min(0.05, w * 0.004);
    adj.get(e.source_id)?.push({ neighborId: e.target_id, edgeId: e.id, cost });
    adj.get(e.target_id)?.push({ neighborId: e.source_id, edgeId: e.id, cost });
  }

  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, string>();
  const visited = new Set<string>();

  validIds.forEach((id) => dist.set(id, Infinity));
  dist.set(startNodeId, 0);

  while (visited.size < validIds.size) {
    let u: string | null = null;
    let best = Infinity;
    for (const id of validIds) {
      if (!visited.has(id)) {
        const d = dist.get(id) ?? Infinity;
        if (d < best) {
          best = d;
          u = id;
        }
      }
    }
    if (!u || best === Infinity) break;
    if (u === endNodeId) break;
    visited.add(u);

    for (const step of adj.get(u) || []) {
      if (visited.has(step.neighborId)) continue;
      const alt = best + step.cost;
      if (alt < (dist.get(step.neighborId) ?? Infinity)) {
        dist.set(step.neighborId, alt);
        prevNode.set(step.neighborId, u);
        prevEdge.set(step.neighborId, step.edgeId);
      }
    }
  }

  if (!prevNode.has(endNodeId)) {
    return { found: false, nodeIds: [], edgeIds: [], hops: 0 };
  }

  const pathNodes: string[] = [];
  const pathEdges: string[] = [];
  let cur: string | undefined = endNodeId;
  while (cur) {
    pathNodes.unshift(cur);
    const pe = prevEdge.get(cur);
    if (pe) pathEdges.unshift(pe);
    cur = prevNode.get(cur);
  }

  return {
    found: true,
    nodeIds: pathNodes,
    edgeIds: pathEdges,
    hops: Math.max(0, pathNodes.length - 1)
  };
}

/**
 * LENTE 3 — Detector de Islas (componentes conexos sobre el subgrafo visible).
 */
export function computeConnectedIslands(
  nodes: DissectionNode[],
  edges: DissectionEdge[],
  degreeByNode?: Map<string, number>
): DissectionIsland[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map<string, Set<string>>();
  for (const n of nodes) adj.set(n.id, new Set());

  for (const e of edges) {
    if (nodeMap.has(e.source_id) && nodeMap.has(e.target_id) && e.source_id !== e.target_id) {
      adj.get(e.source_id)?.add(e.target_id);
      adj.get(e.target_id)?.add(e.source_id);
    }
  }

  const visited = new Set<string>();
  const rawComponents: string[][] = [];

  for (const n of nodes) {
    if (visited.has(n.id)) continue;
    const comp: string[] = [];
    const queue: string[] = [n.id];
    visited.add(n.id);
    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      comp.push(curr);
      for (const nxt of adj.get(curr) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    rawComponents.push(comp);
  }

  rawComponents.sort((a, b) => b.length - a.length);

  return rawComponents.map((comp, idx) => {
    const sortedByDeg = [...comp].sort((idA, idB) => {
      const dA = degreeByNode?.get(idA) ?? (adj.get(idA)?.size || 0);
      const dB = degreeByNode?.get(idB) ?? (adj.get(idB)?.size || 0);
      if (dB !== dA) return dB - dA;
      return (nodeMap.get(idA)?.label || '').localeCompare(nodeMap.get(idB)?.label || '', 'es');
    });
    const leadLabel = nodeMap.get(sortedByDeg[0])?.label || `Isla ${idx + 1}`;
    return {
      index: idx + 1,
      nodeIds: comp,
      size: comp.length,
      leadLabel
    };
  });
}

/**
 * LENTE 4 — Detector de Ausencias (Huecos estructurales / Triádicas abiertas contemporáneas).
 * Busca pares de nodos visibles que:
 * - NO tienen arista directa entre sí en ninguna dirección,
 * - Comparten al menos `minSharedNeighbors` vecinos en común (por defecto 2),
 * - Ambos tienen `year_start` numérico (excluye nodos sin fecha por defecto para evitar falsas alarmas)
 *   y su diferencia absoluta `|yearA - yearB| <= yearWindow` (por defecto ±30 años).
 */
export function computeStructuralAbsences(
  nodes: DissectionNode[],
  edges: DissectionEdge[],
  options?: { yearWindow?: number; minSharedNeighbors?: number; maxResults?: number }
): DissectionAbsenceCandidate[] {
  const yearWindow = Math.max(0, options?.yearWindow ?? 30);
  const minShared = Math.max(2, options?.minSharedNeighbors ?? 2);
  const maxResults = Math.max(5, options?.maxResults ?? 25);

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const neighbors = new Map<string, Set<string>>();
  for (const n of nodes) neighbors.set(n.id, new Set());

  for (const e of edges) {
    if (!nodeMap.has(e.source_id) || !nodeMap.has(e.target_id) || e.source_id === e.target_id) {
      continue;
    }
    neighbors.get(e.source_id)?.add(e.target_id);
    neighbors.get(e.target_id)?.add(e.source_id);
  }

  // Solo evaluar nodos que posean year_start numérico real
  const datedNodes = nodes.filter((n) => extractNumericNodeYear(n) !== null);
  const candidates: DissectionAbsenceCandidate[] = [];

  for (let i = 0; i < datedNodes.length; i++) {
    const a = datedNodes[i];
    const yA = extractNumericNodeYear(a)!;
    const neighA = neighbors.get(a.id)!;
    if (neighA.size < minShared) continue;

    for (let j = i + 1; j < datedNodes.length; j++) {
      const b = datedNodes[j];
      if (neighA.has(b.id)) continue; // Ya tienen arista directa

      const yB = extractNumericNodeYear(b)!;
      const gap = Math.abs(yA - yB);
      if (gap > yearWindow) continue;

      const neighB = neighbors.get(b.id)!;
      if (neighB.size < minShared) continue;

      const sharedIds: string[] = [];
      for (const cand of neighA) {
        if (neighB.has(cand)) sharedIds.push(cand);
      }

      if (sharedIds.length >= minShared) {
        candidates.push({
          id: `absence-${a.id}__${b.id}`,
          nodeAId: a.id,
          nodeALabel: a.label,
          yearA: yA,
          nodeBId: b.id,
          nodeBLabel: b.label,
          yearB: yB,
          yearGap: gap,
          sharedNeighborIds: sharedIds,
          sharedNeighborLabels: sharedIds.map((id) => nodeMap.get(id)?.label || id)
        });
      }
    }
  }

  candidates.sort(
    (x, y) =>
      y.sharedNeighborIds.length - x.sharedNeighborIds.length ||
      x.yearGap - y.yearGap ||
      x.nodeALabel.localeCompare(y.nodeALabel, 'es')
  );

  return candidates.slice(0, maxResults);
}
