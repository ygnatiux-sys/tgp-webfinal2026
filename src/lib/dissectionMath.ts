/**
 * src/lib/dissectionMath.ts
 * Motor matemático puro y 100 % desacoplado para la "Mesa de Disección" (Six Degrees of Francis Bacon).
 * - Sin dependencias de `grafo` ni de esquemas exclusivos: opera sobre `DissectionNode` y `DissectionEdge`
 *   para poder reutilizarse idéntico en `grafo.thegreatpuzzleproject.com` y `atlas.thegreatpuzzleproject.com`.
 */

export type DissectionLayerFilter = 'all' | 'analitica' | 'analogica';
export type DissectionDegreeLimit = 1 | 2 | 3 | 'all';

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
}

export interface DissectionFilterOptions {
  pivotNodeId: string | null;
  degreeLimit: DissectionDegreeLimit;
  layerFilter: DissectionLayerFilter;
  yearMin: number | null;
  yearMax: number | null;
  includeUndated: boolean;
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
 * Extrae un año numérico únicamente si existe `year_start` válido (o un año explícito inequívoco).
 * Si un nodo conceptual/simbólico no tiene `year_start` numérico, devuelve `null` para que
 * el checkbox "Incluir nodos sin fecha" lo mantenga visible por defecto.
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
 * 2. Si hay Nodo Pivote y `degreeLimit` (1, 2 o 3), ejecuta BFS no dirigido (entrantes + salientes)
 *    sobre esas aristas de la capa activa para capturar tanto precursores como derivados.
 * 3. Aplica el filtro de rango de años (`yearMin` .. `yearMax`), conservando los nodos sin `year_start`
 *    cuando `includeUndated` está activo (por defecto `true`), y siempre conservando el Nodo Pivote.
 * 4. Aplica el tope `maxVisibleNodes` priorizando menor distancia al pivote y mayor grado de conexión.
 * 5. Devuelve las aristas dirigidas originales entre los nodos visibles para dibujar las flechas reales.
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
    maxVisibleNodes
  } = options;

  const nodeMap = new Map<string, N>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
  }

  // 1. Filtrar aristas primero por capa activa y existencia de extremos
  const layerFilteredEdges = edges.filter((e) => {
    if (!nodeMap.has(e.source_id) || !nodeMap.has(e.target_id)) return false;
    if (layerFilter === 'all') return true;
    return resolveDissectionEdgeLayer(e) === layerFilter;
  });

  // Calcular grado sobre la capa activa (entrantes + salientes)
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

  // 2. BFS bidireccional (entrantes y salientes) desde el Nodo Pivote sobre las aristas de la capa activa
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

  // 3. Filtrar candidatos por vecindario BFS (si aplica) y rango temporal
  const candidateNodes = nodes.filter((n) => {
    // Si hay pivote y límite de grados (1, 2, 3), exigir estar dentro del alcance BFS
    if (hasValidPivot && degreeLimit !== 'all' && !hopDistanceByNode.has(n.id)) {
      return false;
    }

    // El nodo pivote nunca se oculta por filtro temporal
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

  // 4. Ordenar por cercanía al pivote (si existe) y luego por grado de conectividad antes de aplicar tope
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

  // 5. Conservar dirección real (source_id -> target_id) en las aristas visibles y grado local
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
