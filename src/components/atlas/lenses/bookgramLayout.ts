/**
 * src/components/atlas/lenses/bookgramLayout.ts
 * Helpers puros y layout Dagre LR para el Lente 6 — "Lecturas y fuentes (Bookgram)".
 */
import dagre from '@dagrejs/dagre';
import type { AtlasEntityNode, AtlasEntityEdge } from '../../../lib/atlasGraphAdapter';

export interface BibliographyEntry {
  key: string;
  sourceText: string;
  edgeIndices: number[];
  nodeIds: string[];
}

export interface BookgramNodeMeta {
  isPrimaryWork: boolean;
  citationCount: number;
  topSource: string | null;
}

export interface RoomBibliographyData {
  entries: BibliographyEntry[];
  nodeMeta: Map<string, BookgramNodeMeta>;
  primaryWorkCount: number;
  citedNodeCount: number;
}

const PRIMARY_WORK_RE =
  /obra|texto|libro|tratado|manuscrito|c[oó]dice|composici[oó]n|evangelio|poema|novela|papiro|di[aá]logo|archivo|antolog[ií]a/i;

export function normalizeSourceText(raw: string | null | undefined): string {
  const clean = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\.+$/, '')
    .trim();
  if (!clean || clean.length < 3 || /\[citar fuente\]/i.test(clean)) {
    return '';
  }
  return clean;
}

export function isPrimaryWorkNode(card: AtlasEntityNode): boolean {
  const raw = `${card.entityType || ''} ${card.subtype || ''}`;
  return PRIMARY_WORK_RE.test(raw);
}

export function extractRoomBibliography(
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[]
): RoomBibliographyData {
  const sourceMap = new Map<
    string,
    { sourceText: string; edgeIndices: number[]; nodeSet: Set<string> }
  >();
  const nodeSources = new Map<string, Map<string, number>>();
  cards.forEach((c) => nodeSources.set(c.id, new Map()));

  edges.forEach((e, idx) => {
    const normalized = normalizeSourceText(e.fuente);
    if (!normalized) return;

    const key = normalized.toLowerCase();
    let entry = sourceMap.get(key);
    if (!entry) {
      entry = { sourceText: normalized, edgeIndices: [], nodeSet: new Set() };
      sourceMap.set(key, entry);
    }
    entry.edgeIndices.push(idx);
    entry.nodeSet.add(e.source);
    entry.nodeSet.add(e.target);

    for (const nid of [e.source, e.target]) {
      const m = nodeSources.get(nid);
      if (m) {
        m.set(normalized, (m.get(normalized) || 0) + 1);
      }
    }
  });

  const entries: BibliographyEntry[] = Array.from(sourceMap.entries())
    .map(([key, val]) => ({
      key,
      sourceText: val.sourceText,
      edgeIndices: val.edgeIndices,
      nodeIds: Array.from(val.nodeSet)
    }))
    .sort(
      (a, b) =>
        b.edgeIndices.length - a.edgeIndices.length ||
        a.sourceText.localeCompare(b.sourceText, 'es')
    );

  const nodeMeta = new Map<string, BookgramNodeMeta>();
  let primaryWorkCount = 0;
  let citedNodeCount = 0;

  cards.forEach((c) => {
    const primary = isPrimaryWorkNode(c);
    if (primary) primaryWorkCount += 1;

    const sMap = nodeSources.get(c.id);
    const totalCitations = sMap
      ? Array.from(sMap.values()).reduce((sum, n) => sum + n, 0)
      : 0;
    if (totalCitations > 0) citedNodeCount += 1;

    let topSource: string | null = null;
    if (sMap && sMap.size > 0) {
      const sorted = Array.from(sMap.entries()).sort((a, b) => b[1] - a[1]);
      topSource = sorted[0][0];
    }

    nodeMeta.set(c.id, {
      isPrimaryWork: primary,
      citationCount: totalCitations,
      topSource
    });
  });

  return { entries, nodeMeta, primaryWorkCount, citedNodeCount };
}

export interface PrimaryReadingItem {
  card: AtlasEntityNode;
  yearSort: number;
  yearLabel: string;
  subtitle: string;
  citationCount: number;
}

export function extractPrimaryReadingOrder(
  cards: AtlasEntityNode[],
  nodeMeta: Map<string, BookgramNodeMeta>
): PrimaryReadingItem[] {
  return cards
    .filter((c) => nodeMeta.get(c.id)?.isPrimaryWork || isPrimaryWorkNode(c))
    .map((c) => {
      const y =
        typeof c.yearStart === 'number' && !Number.isNaN(c.yearStart)
          ? c.yearStart
          : c.year && c.year !== 0
            ? c.year
            : null;
      const yearLabel = y === null ? '' : y < 0 ? `${Math.abs(y)} a. C.` : String(y);
      const subtitle = (c.city || c.region || c.epoch || '').trim();
      return {
        card: c,
        yearSort: y === null ? 99999 : y,
        yearLabel,
        subtitle,
        citationCount: nodeMeta.get(c.id)?.citationCount || 0
      };
    })
    .sort((a, b) => a.yearSort - b.yearSort || a.card.title.localeCompare(b.card.title, 'es'));
}

export function computeBookgramLayout(
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[]
): Map<string, { x: number; y: number }> {
  const isDense = cards.length > 30;
  const nodeW = 248;
  const nodeH = 224;
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    ranksep: isDense ? 168 : 156,
    nodesep: isDense ? 78 : 62,
    marginx: 36,
    marginy: 36
  });

  cards.forEach((c) => {
    g.setNode(c.id, { width: nodeW, height: nodeH });
  });
  edges.forEach((e) => {
    if (g.hasNode(e.source) && g.hasNode(e.target)) {
      g.setEdge(e.source, e.target);
    }
  });
  dagre.layout(g);

  const positions = new Map<string, { x: number; y: number }>();
  cards.forEach((c) => {
    const pos = g.node(c.id) || { x: 0, y: 0 };
    positions.set(c.id, {
      x: pos.x - nodeW / 2,
      y: pos.y - nodeH / 2
    });
  });
  return positions;
}
