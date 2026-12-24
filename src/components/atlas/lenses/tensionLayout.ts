/**
 * src/components/atlas/lenses/tensionLayout.ts
 * Helpers puros y layout Dagre LR para el Lente 5 — "Tensiones y tesis (Ameliorate)".
 */
import dagre from '@dagrejs/dagre';
import type { AtlasEntityNode, AtlasEntityEdge } from '../../../lib/atlasGraphAdapter';

export type TensionFamily = 'rupture' | 'continuity' | 'resonance';
export type TensionFilterMode = 'all' | TensionFamily;

export interface TensionNodeMetric {
  ruptures: number;
  continuities: number;
  resonances: number;
  sourceCount: number;
  dominant: TensionFamily | 'neutral';
}

const RUPTURE_RE =
  /desmonta|refuta|rompe|polemiz|censur|excluy|oposici[oó]n|contra|critica|cr[ií]tica|conden|prohib|combate|niega|impugn|fractura|choca/i;

const RESONANCE_RE =
  /resuena|encarna|hip[oó]tesis|paralelo|anal[oó]g|s[ií]ntoma|eco|converg|arquetip|espejo|afinidad|simb[oó]lic/i;

export function classifyEdgeTension(edge: AtlasEntityEdge): TensionFamily {
  const conector = String(edge.conectorMaestro || '').toUpperCase().trim();
  const text = `${edge.conectorMaestro || ''} ${edge.subArista || ''} ${edge.relationLabel || ''} ${edge.label || ''}`;

  if (conector === 'DESMONTA_A' || RUPTURE_RE.test(text)) {
    return 'rupture';
  }
  if (
    conector === 'RESUENA_CON' ||
    conector === 'ENCARNA_HIPOTESIS' ||
    RESONANCE_RE.test(text)
  ) {
    return 'resonance';
  }
  return 'continuity';
}

function hasVerifiedSource(edge: AtlasEntityEdge): boolean {
  const f = String(edge.fuente || '').trim();
  return Boolean(f && f.length >= 3 && !/\[citar fuente\]/i.test(f));
}

export function computeTensionMetrics(
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[]
): {
  nodeMetrics: Map<string, TensionNodeMetric>;
  edgeFamilies: TensionFamily[];
  familyCounts: Record<TensionFamily, number>;
} {
  const acc = new Map<
    string,
    { ruptures: number; continuities: number; resonances: number; sources: Set<string> }
  >();
  cards.forEach((c) =>
    acc.set(c.id, { ruptures: 0, continuities: 0, resonances: 0, sources: new Set() })
  );

  const familyCounts: Record<TensionFamily, number> = {
    rupture: 0,
    continuity: 0,
    resonance: 0
  };

  const edgeFamilies: TensionFamily[] = edges.map((e) => {
    const fam = classifyEdgeTension(e);
    familyCounts[fam] += 1;
    const verified = hasVerifiedSource(e);
    const fuenteClean = verified ? String(e.fuente || '').trim() : '';

    for (const id of [e.source, e.target]) {
      const entry = acc.get(id);
      if (!entry) continue;
      if (fam === 'rupture') entry.ruptures += 1;
      else if (fam === 'resonance') entry.resonances += 1;
      else entry.continuities += 1;
      if (fuenteClean) entry.sources.add(fuenteClean);
    }
    return fam;
  });

  const nodeMetrics = new Map<string, TensionNodeMetric>();
  cards.forEach((c) => {
    const d = acc.get(c.id) || {
      ruptures: 0,
      continuities: 0,
      resonances: 0,
      sources: new Set<string>()
    };
    let dominant: TensionFamily | 'neutral' = 'neutral';
    if (d.ruptures > 0 && d.ruptures >= d.continuities && d.ruptures >= d.resonances) {
      dominant = 'rupture';
    } else if (d.resonances > 0 && d.resonances > d.continuities) {
      dominant = 'resonance';
    } else if (d.continuities > 0) {
      dominant = 'continuity';
    }
    nodeMetrics.set(c.id, {
      ruptures: d.ruptures,
      continuities: d.continuities,
      resonances: d.resonances,
      sourceCount: d.sources.size,
      dominant
    });
  });

  return { nodeMetrics, edgeFamilies, familyCounts };
}

export interface ContrastItem {
  edgeId: string;
  family: TensionFamily;
  direction: 'incoming' | 'outgoing';
  relationLabel: string;
  fuente: string | null;
  nota: string | null;
  otherNode: AtlasEntityNode;
}

export interface NodeContrastResult {
  ruptures: ContrastItem[];
  supports: ContrastItem[];
}

export function buildNodeContrast(
  selectedId: string,
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[]
): NodeContrastResult {
  const cardById = new Map<string, AtlasEntityNode>();
  cards.forEach((c) => cardById.set(c.id, c));

  const ruptures: ContrastItem[] = [];
  const supports: ContrastItem[] = [];

  edges.forEach((e, idx) => {
    const isOut = e.source === selectedId;
    const isIn = e.target === selectedId;
    if (!isOut && !isIn) return;

    const otherId = isOut ? e.target : e.source;
    const otherNode = cardById.get(otherId);
    if (!otherNode) return;

    const family = classifyEdgeTension(e);
    const fuenteRaw = String(e.fuente || '').trim();
    const fuente = fuenteRaw && !/\[citar fuente\]/i.test(fuenteRaw) ? fuenteRaw : null;
    const relationLabel = (e.relationLabel || e.label || e.conectorMaestro || '').trim();
    const nota = (e.notaBreve || '').trim() || null;

    const item: ContrastItem = {
      edgeId: e.id || `e-${idx}-${e.source}-${e.target}`,
      family,
      direction: isOut ? 'outgoing' : 'incoming',
      relationLabel: relationLabel || (family === 'rupture' ? 'Desmonta / tensiona' : 'Continúa / resuena'),
      fuente,
      nota,
      otherNode
    };

    if (family === 'rupture') {
      ruptures.push(item);
    } else {
      supports.push(item);
    }
  });

  return { ruptures, supports };
}

export function computeTensionLayout(
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[]
): Map<string, { x: number; y: number }> {
  const isDense = cards.length > 30;
  const nodeW = 286;
  const nodeH = 162;
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    ranksep: isDense ? 168 : 154,
    nodesep: isDense ? 76 : 60,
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
