/**
 * src/lib/graphAnalyzer.ts
 * TGP Graph Engine v2 — Motor Matemático de Redes (Graphology + Louvain + Centralidad + Envolventes Convexas D3)
 */

import Graph from 'graphology';
import louvain from 'graphology-communities-louvain';
import betweennessCentrality from 'graphology-metrics/centrality/betweenness';
import * as d3 from 'd3';
import {
  LOUVAIN_CLUSTER_PALETTE,
  LOUVAIN_HERMETIC_NAMES,
  normalizeConnectorAndCategory,
  type EdgeCategory,
  type CanonicalRelationType
} from './graphOntology';

export interface AnalyzableNode {
  id: string;
  label: string;
  type: string;
  hub_ids?: string[];
  epoch?: string | null;
  year_start?: number | null;
  year_end?: number | null;
  decade?: string | null;
  region?: string | null;
}

export interface AnalyzableEdge {
  id: string;
  source_id: string;
  target_id: string;
  category?: string | null;
  relation_type?: string | null;
  relation_label?: string | null;
  weight?: number | null;
  book_or_source_title?: string | null;
  evidence_book?: string | null;
  edge_image_url?: string | null;
  edge_images_array_json?: string | null;
  evidence_note?: string | null;
  metadata_json?: string | null;
}

export interface NodeNetworkMetrics {
  nodeId: string;
  communityId: number;
  communityName: string;
  communityColor: string;
  degree: number;
  weightedDegree: number;
  betweenness: number;
  isBridgeThinker: boolean;
}

export interface EnrichedEdge extends AnalyzableEdge {
  normalizedCategory: EdgeCategory;
  normalizedRelationType: CanonicalRelationType;
  numericWeight: number;
}

export interface ClusterSummary {
  communityId: number;
  name: string;
  color: string;
  fill: string;
  stroke: string;
  nodeIds: string[];
  nodeLabels: string[];
  dominantLeaderId: string;
  dominantLeaderLabel: string;
}

export interface GraphAnalysisResult {
  nodeMetrics: Record<string, NodeNetworkMetrics>;
  clusters: ClusterSummary[];
  bridgeThinkerIds: string[];
  enrichedEdges: EnrichedEdge[];
}

/**
 * Ejecuta el análisis topológico completo sobre los nodos y aristas de D1 usando `graphology`:
 * 1. Normalización semántica de los 15 conectores canónicos y pesos [1..10].
 * 2. Detección de comunidades mediante el algoritmo de Louvain (`graphology-communities-louvain`).
 * 3. Cálculo de Centralidad de Intermediación (Betweenness) y Grado Ponderado para detectar Pensadores Puente.
 */
export function analyzeIntellectualNetwork(
  nodes: AnalyzableNode[],
  edges: AnalyzableEdge[],
  options?: { useHermeticLabels?: boolean }
): GraphAnalysisResult {
  const graph = new Graph({ multi: false, type: 'undirected', allowSelfLoops: false });

  const nodeMap = new Map<string, AnalyzableNode>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
    if (!graph.hasNode(n.id)) {
      graph.addNode(n.id, { label: n.label, hub_ids: n.hub_ids || [] });
    }
  }

  // 1. Normalizar aristas historiográficas y poblar el grafo con sus pesos (1-10)
  const enrichedEdges: EnrichedEdge[] = [];
  for (const e of edges) {
    const { category, relationType } = normalizeConnectorAndCategory(
      e.relation_type,
      e.category,
      e.relation_label
    );
    const numericWeight = Math.max(1, Math.min(10, Number(e.weight) || 5));

    enrichedEdges.push({
      ...e,
      normalizedCategory: category,
      normalizedRelationType: relationType,
      numericWeight
    });

    if (
      graph.hasNode(e.source_id) &&
      graph.hasNode(e.target_id) &&
      e.source_id !== e.target_id
    ) {
      if (graph.hasEdge(e.source_id, e.target_id)) {
        const curW = Number(graph.getEdgeAttribute(e.source_id, e.target_id, 'weight') || 1);
        graph.setEdgeAttribute(e.source_id, e.target_id, 'weight', curW + numericWeight);
      } else {
        graph.addEdge(e.source_id, e.target_id, {
          weight: numericWeight,
          category,
          relationType
        });
      }
    }
  }

  // Añadir afinidad estructural suave (peso 1.5) entre nodos que comparten el mismo Hipernodo
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const shared = (a.hub_ids || []).some((h) => (b.hub_ids || []).includes(h));
      if (shared && !graph.hasEdge(a.id, b.id)) {
        graph.addEdge(a.id, b.id, {
          weight: 1.5,
          category: 'ESTRUCTURAL',
          relationType: 'Contiene'
        });
      }
    }
  }

  // 2. Detección de Comunidades con Louvain
  let communitiesMap: Record<string, number> = {};
  try {
    if (graph.order > 0 && graph.size > 0) {
      const runLouvain =
        typeof louvain === 'function' ? louvain : (louvain as any)?.default;
      if (typeof runLouvain === 'function') {
        communitiesMap = runLouvain(graph, {
          getEdgeWeight: 'weight',
          resolution: 1.05
        });
      }
    }
  } catch {
    communitiesMap = {};
  }

  // Fallback determinista si el grafo no tiene aristas suficientes
  nodes.forEach((n, idx) => {
    if (communitiesMap[n.id] === undefined) {
      communitiesMap[n.id] = idx % LOUVAIN_CLUSTER_PALETTE.length;
    }
  });

  // 3. Centralidad de Intermediación (Betweenness Centrality)
  let betweennessMap: Record<string, number> = {};
  try {
    if (graph.order > 2 && graph.size > 0) {
      const runBetweenness =
        typeof betweennessCentrality === 'function'
          ? betweennessCentrality
          : (betweennessCentrality as any)?.default;
      if (typeof runBetweenness === 'function') {
        betweennessMap = runBetweenness(graph, { normalized: true });
      }
    }
  } catch {
    betweennessMap = {};
  }

  // 4. Calcular grado ponderado y detectar Pensadores Puente (Bridge Thinkers)
  const rawMetrics: Record<
    string,
    { degree: number; weightedDegree: number; betweenness: number; communityId: number }
  > = {};

  for (const n of nodes) {
    let degree = 0;
    let weightedDegree = 0;
    for (const e of enrichedEdges) {
      if (e.source_id === n.id || e.target_id === n.id) {
        degree += 1;
        weightedDegree += e.numericWeight;
      }
    }
    rawMetrics[n.id] = {
      degree,
      weightedDegree,
      betweenness: Number((betweennessMap[n.id] || 0).toFixed(3)),
      communityId: communitiesMap[n.id] ?? 0
    };
  }

  // Agrupar comunidades y nombrar cada Movimiento Consolidado según su nodo de mayor peso
  const commGroups = new Map<number, string[]>();
  for (const n of nodes) {
    const cId = rawMetrics[n.id].communityId;
    const list = commGroups.get(cId) || [];
    list.push(n.id);
    commGroups.set(cId, list);
  }

  const clusters: ClusterSummary[] = [];
  const commIndexMap = new Map<number, ClusterSummary>();
  let paletteIdx = 0;

  for (const [cId, memberIds] of commGroups.entries()) {
    const pal = LOUVAIN_CLUSTER_PALETTE[paletteIdx % LOUVAIN_CLUSTER_PALETTE.length];
    const palLabel = options?.useHermeticLabels
      ? LOUVAIN_HERMETIC_NAMES[paletteIdx % LOUVAIN_HERMETIC_NAMES.length]
      : pal.name;
    paletteIdx++;

    // Líder del clúster por grado ponderado
    const sortedMembers = [...memberIds].sort(
      (a, b) => (rawMetrics[b]?.weightedDegree || 0) - (rawMetrics[a]?.weightedDegree || 0)
    );
    const leaderId = sortedMembers[0] || memberIds[0];
    const leaderNode = nodeMap.get(leaderId);
    const clusterName = leaderNode
      ? `Núcleo ${leaderNode.label.split(' ').slice(-1)[0]} (${palLabel})`
      : palLabel;

    const summary: ClusterSummary = {
      communityId: cId,
      name: clusterName,
      color: pal.accent,
      fill: pal.fill,
      stroke: pal.stroke,
      nodeIds: memberIds,
      nodeLabels: memberIds.map((id) => nodeMap.get(id)?.label || id),
      dominantLeaderId: leaderId,
      dominantLeaderLabel: leaderNode?.label || leaderId
    };
    clusters.push(summary);
    commIndexMap.set(cId, summary);
  }

  // Identificar Pensadores Puente (alta intermediación, conectan >1 comunidad o pertenecen a >=2 Hubs con grado >=2)
  const bridgeThinkerIds: string[] = [];
  const nodeMetrics: Record<string, NodeNetworkMetrics> = {};

  for (const n of nodes) {
    const m = rawMetrics[n.id];
    const cSummary = commIndexMap.get(m.communityId) || clusters[0];

    // Verificar si tiene aristas hacia otra comunidad de Louvain
    const connectsCommunities = enrichedEdges.some((e) => {
      if (e.source_id === n.id && rawMetrics[e.target_id]) {
        return rawMetrics[e.target_id].communityId !== m.communityId;
      }
      if (e.target_id === n.id && rawMetrics[e.source_id]) {
        return rawMetrics[e.source_id].communityId !== m.communityId;
      }
      return false;
    });

    const multiHub = (n.hub_ids?.length || 0) >= 2 && m.degree >= 2;
    const isBridgeThinker = m.betweenness > 0.12 || (connectsCommunities && m.degree >= 2) || multiHub;

    if (isBridgeThinker) {
      bridgeThinkerIds.push(n.id);
    }

    nodeMetrics[n.id] = {
      nodeId: n.id,
      communityId: m.communityId,
      communityName: cSummary?.name || 'Círculo Intelectual',
      communityColor: cSummary?.color || '#E5C158',
      degree: m.degree,
      weightedDegree: m.weightedDegree,
      betweenness: m.betweenness,
      isBridgeThinker
    };
  }

  return {
    nodeMetrics,
    clusters,
    bridgeThinkerIds,
    enrichedEdges
  };
}

export interface HullPolygonRender {
  communityId: number;
  name: string;
  color: string;
  fill: string;
  stroke: string;
  pathD: string;
  labelX: number;
  labelY: number;
  memberCount: number;
}

/**
 * Genera envolventes convexas suaves (`d3.polygonHull` + curva cerrada Catmull-Rom)
 * alrededor de las coordenadas de cada comunidad de Louvain para el lienzo D3.
 */
export function computeClusterHulls(
  clusters: ClusterSummary[],
  coordsById: Map<string, { x: number; y: number }>,
  padRadius = 68
): HullPolygonRender[] {
  const result: HullPolygonRender[] = [];
  const lineGen = d3.line<[number, number]>().curve(d3.curveCatmullRomClosed.alpha(0.65));

  for (const cluster of clusters) {
    const pts: [number, number][] = [];
    for (const nodeId of cluster.nodeIds) {
      const pos = coordsById.get(nodeId);
      if (!pos) continue;
      // Expandimos 8 puntos octogonales alrededor de cada nodo para que el hull envuelva también a comunidades de 1 o 2 miembros
      const angles = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, (5 * Math.PI) / 4, (3 * Math.PI) / 2, (7 * Math.PI) / 4];
      for (const a of angles) {
        pts.push([pos.x + Math.cos(a) * padRadius, pos.y + Math.sin(a) * padRadius]);
      }
    }

    if (pts.length < 3) continue;
    const hull = d3.polygonHull(pts);
    if (!hull || hull.length < 3) continue;

    const pathD = lineGen(hull) || '';
    const centroid = d3.polygonCentroid(hull);
    const minY = Math.min(...hull.map((p) => p[1]));

    result.push({
      communityId: cluster.communityId,
      name: cluster.name,
      color: cluster.color,
      fill: cluster.fill,
      stroke: cluster.stroke,
      pathD,
      labelX: centroid[0],
      labelY: minY - 10,
      memberCount: cluster.nodeIds.length
    });
  }

  return result;
}

