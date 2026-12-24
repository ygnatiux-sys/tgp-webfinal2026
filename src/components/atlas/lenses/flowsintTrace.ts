/**
 * src/components/atlas/lenses/flowsintTrace.ts
 * Helper puro para el panel "Síntesis del rastro" en el Lente 1 (Expediente forense / Flowsint).
 */
import type { AtlasEntityNode, AtlasEntityEdge } from '../../../lib/atlasGraphAdapter';

export type TraceDepthMode = 1 | 2 | 'all';

export interface TraceLinkItem {
  edgeId: string;
  sourceNode: AtlasEntityNode;
  targetNode: AtlasEntityNode;
  jumpTarget: AtlasEntityNode;
  relationLabel: string;
  fuente: string | null;
}

export interface TraceSynthesisResult {
  depthLabel: string;
  focusNode: AtlasEntityNode;
  reachedNodes: AtlasEntityNode[];
  totalNodes: number;
  timeSpan: string | null;
  activeLinks: TraceLinkItem[];
}

function getCardYear(card: AtlasEntityNode): number | null {
  if (typeof card.yearStart === 'number' && !Number.isNaN(card.yearStart)) return card.yearStart;
  if (typeof card.year === 'number' && card.year !== 0) return card.year;
  return null;
}

function formatYear(y: number): string {
  return y < 0 ? `${Math.abs(y)} a. C.` : String(y);
}

export function buildTraceSynthesis(
  selectedId: string,
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[],
  depth: TraceDepthMode
): TraceSynthesisResult | null {
  const cardById = new Map<string, AtlasEntityNode>();
  cards.forEach((c) => cardById.set(c.id, c));

  const focusNode = cardById.get(selectedId);
  if (!focusNode) return null;

  const adj = new Map<string, Set<string>>();
  cards.forEach((c) => adj.set(c.id, new Set()));
  edges.forEach((e) => {
    adj.get(e.source)?.add(e.target);
    adj.get(e.target)?.add(e.source);
  });

  const focusedIds = new Set<string>();
  if (depth === 'all') {
    cards.forEach((c) => focusedIds.add(c.id));
  } else {
    focusedIds.add(selectedId);
    const direct = adj.get(selectedId) || new Set<string>();
    direct.forEach((n1) => focusedIds.add(n1));
    if (depth === 2) {
      direct.forEach((n1) => {
        (adj.get(n1) || new Set<string>()).forEach((n2) => focusedIds.add(n2));
      });
    }
  }

  const reachedNodes: AtlasEntityNode[] = [];
  const years: number[] = [];

  focusedIds.forEach((id) => {
    const node = cardById.get(id);
    if (!node) return;
    const y = getCardYear(node);
    if (y !== null) years.push(y);
    if (id !== selectedId) reachedNodes.push(node);
  });

  reachedNodes.sort((a, b) => {
    const ya = getCardYear(a) ?? 99999;
    const yb = getCardYear(b) ?? 99999;
    if (ya !== yb) return ya - yb;
    return a.title.localeCompare(b.title, 'es');
  });

  let timeSpan: string | null = null;
  if (years.length > 0) {
    const minY = Math.min(...years);
    const maxY = Math.max(...years);
    timeSpan = minY === maxY ? formatYear(minY) : `${formatYear(minY)} – ${formatYear(maxY)}`;
  }

  const activeLinks: TraceLinkItem[] = [];
  edges.forEach((e, idx) => {
    const inScope =
      depth === 'all'
        ? true
        : focusedIds.has(e.source) &&
          focusedIds.has(e.target) &&
          (depth === 2 || e.source === selectedId || e.target === selectedId);

    if (!inScope) return;
    const sourceNode = cardById.get(e.source);
    const targetNode = cardById.get(e.target);
    if (!sourceNode || !targetNode) return;

    const fuenteRaw = String(e.fuente || '').trim();
    const fuente = fuenteRaw && !/\[citar fuente\]/i.test(fuenteRaw) ? fuenteRaw : null;
    const relationLabel = (e.relationLabel || e.label || e.conectorMaestro || 'Vinculado con').trim();
    const jumpTarget = sourceNode.id === selectedId ? targetNode : sourceNode;

    activeLinks.push({
      edgeId: e.id || `trace-e-${idx}-${e.source}-${e.target}`,
      sourceNode,
      targetNode,
      jumpTarget,
      relationLabel,
      fuente
    });
  });

  const depthLabel =
    depth === 1 ? 'Recorte a 1 grado' : depth === 2 ? 'Recorte a 2 grados' : 'Sala completa';

  return {
    depthLabel,
    focusNode,
    reachedNodes,
    totalNodes: focusedIds.size,
    timeSpan,
    activeLinks
  };
}
