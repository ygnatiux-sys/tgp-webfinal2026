/**
 * src/components/atlas/lenses/impactLayout.ts
 * Helpers puros y layout Dagre LR para el Lente "Fuerzas e impacto (DoubleLoop)".
 */
import dagre from '@dagrejs/dagre';
import type { AtlasEntityNode, AtlasEntityEdge } from '../../../lib/atlasGraphAdapter';

export type ImpactTier = 'hinge' | 'bridge' | 'satellite';

export interface ImpactMetric {
  inDegree: number;
  outDegree: number;
  totalDegree: number;
  intensity: number; // 0..1 relativo al máximo de la sala
  tier: ImpactTier;
}

export interface CausalChainResult {
  upstreamNodes: Set<string>;
  downstreamNodes: Set<string>;
  upstreamEdgeIndices: Set<number>;
  downstreamEdgeIndices: Set<number>;
}

const RETROSPECTIVE_RE =
  /deriva\s+de|influido\s+por|hereda|proviene\s+de|descendiente\s+de|inspirado\s+en/i;

// Caché de años por nodo para la sala activa (poblada por computeImpactMetrics/computeImpactLayout)
// Permite aplicar el resguardo cronológico en normalizeCausalEdgeDirection sin alterar la firma pública.
const activeRoomYearMap = new Map<string, number>();

function extractNumericYear(card: AtlasEntityNode): number | null {
  if (typeof card.yearStart === 'number' && !Number.isNaN(card.yearStart)) return card.yearStart;
  if (typeof card.year === 'number' && card.year !== 0 && !Number.isNaN(card.year)) return card.year;
  return null;
}

function syncRoomYearMap(cards: AtlasEntityNode[]): Map<string, number> {
  activeRoomYearMap.clear();
  cards.forEach((c) => {
    const y = extractNumericYear(c);
    if (y !== null) activeRoomYearMap.set(c.id, y);
  });
  return activeRoomYearMap;
}

/**
 * Normaliza la dirección causal para flujo cronológico izquierda → derecha:
 * 1. Resguardo cronológico: si ambos nodos tienen año numérico válido y sourceYear > targetYear,
 *    invierte (source, target) para que una figura posterior jamás aparezca como "Antecedente" de una anterior.
 * 2. Si ambos tienen año válido y sourceYear < targetYear, preserva el orden cronológico natural.
 * 3. Si falta año o coinciden, invierte conectores retrospectivos (DERIVA_DE, influido por, hereda, etc.).
 */
export function normalizeCausalEdgeDirection(
  edge: AtlasEntityEdge,
  yearMap: Map<string, number> = activeRoomYearMap
): { source: string; target: string; inverted: boolean } {
  const srcYear = yearMap.get(edge.source);
  const tgtYear = yearMap.get(edge.target);

  if (srcYear !== undefined && tgtYear !== undefined) {
    if (srcYear > tgtYear) {
      return { source: edge.target, target: edge.source, inverted: true };
    }
    if (srcYear < tgtYear) {
      return { source: edge.source, target: edge.target, inverted: false };
    }
  }

  const conector = String(edge.conectorMaestro || '').toUpperCase().trim();
  const text = `${edge.subArista || ''} ${edge.relationLabel || ''} ${edge.label || ''}`;
  if (conector === 'DERIVA_DE' || RETROSPECTIVE_RE.test(text)) {
    return { source: edge.target, target: edge.source, inverted: true };
  }
  return { source: edge.source, target: edge.target, inverted: false };
}

export function computeImpactMetrics(
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[]
): Map<string, ImpactMetric> {
  const yearMap = syncRoomYearMap(cards);
  const counts = new Map<string, { inDegree: number; outDegree: number }>();
  cards.forEach((c) => counts.set(c.id, { inDegree: 0, outDegree: 0 }));

  edges.forEach((e) => {
    const dir = normalizeCausalEdgeDirection(e, yearMap);
    const src = counts.get(dir.source);
    if (src) src.outDegree += 1;
    const tgt = counts.get(dir.target);
    if (tgt) tgt.inDegree += 1;
  });

  const totals = cards.map((c) => {
    const d = counts.get(c.id) || { inDegree: 0, outDegree: 0 };
    return { id: c.id, total: d.inDegree + d.outDegree, ...d };
  });

  const maxTotal = Math.max(1, ...totals.map((t) => t.total));

  // Top ~25% más conectados (con umbral mínimo totalDegree >= 2)
  const eligibleForHinge = totals
    .filter((t) => t.total >= 2)
    .sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));

  const hingeCount = Math.max(1, Math.ceil(cards.length * 0.25));
  const hingeIds = new Set<string>();

  if (eligibleForHinge.length > 0) {
    const cutoffIdx = Math.min(hingeCount - 1, eligibleForHinge.length - 1);
    const cutoffDegree = eligibleForHinge[cutoffIdx].total;
    eligibleForHinge.forEach((item, idx) => {
      if (idx < hingeCount || (item.total === cutoffDegree && hingeIds.size < Math.ceil(cards.length * 0.34))) {
        hingeIds.add(item.id);
      }
    });
  }

  const metrics = new Map<string, ImpactMetric>();
  totals.forEach((t) => {
    let tier: ImpactTier = 'satellite';
    if (hingeIds.has(t.id)) {
      tier = 'hinge';
    } else if (t.total >= 2 || (t.inDegree > 0 && t.outDegree > 0)) {
      tier = 'bridge';
    }
    metrics.set(t.id, {
      inDegree: t.inDegree,
      outDegree: t.outDegree,
      totalDegree: t.total,
      intensity: Math.min(1, t.total / maxTotal),
      tier
    });
  });

  return metrics;
}

/**
 * Doble BFS dirigido protegido contra ciclos:
 * - upstream: todos los antecedentes (hacia atrás por source <- target)
 * - downstream: todas las consecuencias (hacia adelante por source -> target)
 */
export function computeCausalChain(
  selectedId: string,
  edges: AtlasEntityEdge[]
): CausalChainResult {
  const incoming = new Map<string, Array<{ nodeId: string; edgeIdx: number }>>();
  const outgoing = new Map<string, Array<{ nodeId: string; edgeIdx: number }>>();

  edges.forEach((e, idx) => {
    const dir = normalizeCausalEdgeDirection(e);
    if (!outgoing.has(dir.source)) outgoing.set(dir.source, []);
    outgoing.get(dir.source)!.push({ nodeId: dir.target, edgeIdx: idx });

    if (!incoming.has(dir.target)) incoming.set(dir.target, []);
    incoming.get(dir.target)!.push({ nodeId: dir.source, edgeIdx: idx });
  });

  const upstreamNodes = new Set<string>();
  const upstreamEdgeIndices = new Set<number>();
  const upVisited = new Set<string>([selectedId]);
  const upQueue: string[] = [selectedId];

  while (upQueue.length > 0) {
    const curr = upQueue.shift()!;
    const preds = incoming.get(curr) || [];
    for (const { nodeId, edgeIdx } of preds) {
      upstreamEdgeIndices.add(edgeIdx);
      if (!upVisited.has(nodeId)) {
        upVisited.add(nodeId);
        upstreamNodes.add(nodeId);
        upQueue.push(nodeId);
      }
    }
  }

  const downstreamNodes = new Set<string>();
  const downstreamEdgeIndices = new Set<number>();
  const downVisited = new Set<string>([selectedId]);
  const downQueue: string[] = [selectedId];

  while (downQueue.length > 0) {
    const curr = downQueue.shift()!;
    const succs = outgoing.get(curr) || [];
    for (const { nodeId, edgeIdx } of succs) {
      downstreamEdgeIndices.add(edgeIdx);
      if (!downVisited.has(nodeId)) {
        downVisited.add(nodeId);
        downstreamNodes.add(nodeId);
        downQueue.push(nodeId);
      }
    }
  }

  return {
    upstreamNodes,
    downstreamNodes,
    upstreamEdgeIndices,
    downstreamEdgeIndices
  };
}

export function computeImpactLayout(
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[],
  metrics: Map<string, ImpactMetric>
): Map<string, { x: number; y: number }> {
  const yearMap = syncRoomYearMap(cards);
  const isDense = cards.length > 30;
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    ranksep: isDense ? 168 : 152,
    nodesep: isDense ? 72 : 58,
    marginx: 36,
    marginy: 36
  });

  const dims = new Map<string, { w: number; h: number }>();
  cards.forEach((c) => {
    const tier = metrics.get(c.id)?.tier || 'satellite';
    const w = tier === 'hinge' ? 296 : 228;
    const h = tier === 'hinge' ? 148 : tier === 'bridge' ? 98 : 88;
    dims.set(c.id, { w, h });
    g.setNode(c.id, { width: w, height: h });
  });

  edges.forEach((e) => {
    const dir = normalizeCausalEdgeDirection(e, yearMap);
    if (g.hasNode(dir.source) && g.hasNode(dir.target)) {
      g.setEdge(dir.source, dir.target);
    }
  });

  dagre.layout(g);

  const positions = new Map<string, { x: number; y: number }>();
  cards.forEach((c) => {
    const pos = g.node(c.id) || { x: 0, y: 0 };
    const d = dims.get(c.id) || { w: 228, h: 90 };
    positions.set(c.id, {
      x: pos.x - d.w / 2,
      y: pos.y - d.h / 2
    });
  });

  return positions;
}
