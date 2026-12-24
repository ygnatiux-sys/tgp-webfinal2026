/**
 * src/components/atlas/lenses/schemaLayout.ts
 * Helpers puros y cálculo de layout Dagre para el Lente "Esquema de atributos (ChartDB)".
 */
import dagre from '@dagrejs/dagre';
import type { AtlasEntityNode, AtlasEntityEdge } from '../../../lib/atlasGraphAdapter';

export interface InOutDegree {
  inCount: number;
  outCount: number;
}

export interface KeyFact {
  label: string;
  value: string;
}

export function computeInOutDegrees(
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[]
): Map<string, InOutDegree> {
  const map = new Map<string, InOutDegree>();
  cards.forEach((c) => map.set(c.id, { inCount: 0, outCount: 0 }));
  edges.forEach((e) => {
    const src = map.get(e.source);
    if (src) src.outCount += 1;
    const tgt = map.get(e.target);
    if (tgt) tgt.inCount += 1;
  });
  return map;
}

export function formatSchemaYears(card: AtlasEntityNode): string {
  const ys = typeof card.yearStart === 'number' && !Number.isNaN(card.yearStart)
    ? card.yearStart
    : card.year && card.year !== 0
      ? card.year
      : null;
  const ye = typeof card.yearEnd === 'number' && !Number.isNaN(card.yearEnd) ? card.yearEnd : null;

  const fmt = (y: number) => (y < 0 ? `${Math.abs(y)} a. C.` : String(y));
  if (ys !== null && ye !== null && ye !== ys) {
    return `${fmt(ys)} – ${fmt(ye)}`;
  }
  if (ys !== null) return fmt(ys);
  if (ye !== null) return fmt(ye);
  return '';
}

export function formatSchemaEpoch(card: AtlasEntityNode): string {
  const raw = typeof card.epoch === 'string' ? card.epoch.trim() : '';
  return raw.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

export function formatSchemaTerritory(card: AtlasEntityNode): string {
  const parts: string[] = [];
  const city = (card.city || card.portName || '').trim();
  const region = (card.region || '').trim();
  if (city) parts.push(city);
  if (region && region.toLowerCase() !== city.toLowerCase()) parts.push(region);
  return parts.join(' · ');
}

const KEY_FACT_PRIORITY: Array<{ match: RegExp; label: string }> = [
  { match: /ocupaci[oó]n|profesi[oó]n|rol|oficio/i, label: 'Ocupación' },
  { match: /corriente|movimiento|escuela|doctrina|tradici[oó]n/i, label: 'Corriente' },
  { match: /instrumento/i, label: 'Instrumento' },
  { match: /g[eé]nero|forma|disciplina|campo/i, label: 'Género' },
  { match: /nacionalidad|origen|ciudadan[ií]a/i, label: 'Origen' },
  { match: /sede|ubicaci[oó]n|pa[ií]s/i, label: 'Sede' },
  { match: /autor|creador|fundador/i, label: 'Autoría' },
  { match: /idioma|lengua/i, label: 'Lengua' }
];

function cleanFactValue(raw: string | string[]): string {
  const items: string[] = Array.isArray(raw)
    ? raw.map((x) => String(x || '').trim()).filter(Boolean)
    : String(raw || '')
        .split(/[,;·|/]+/)
        .map((x) => x.trim())
        .filter(Boolean);

  if (items.length === 0) return '';
  // Quedarse solo con los primeros 2 valores limpios para controlar estrictamente la altura
  return items.slice(0, 2).join(', ');
}

export function extractPrimaryKeyFact(card: AtlasEntityNode): KeyFact | null {
  const datos = card.datosDuros;
  if (!datos || typeof datos !== 'object') return null;
  const entries = Object.entries(datos).filter(
    ([k, v]) => k && v !== null && v !== undefined && String(v).trim() !== ''
  );
  if (entries.length === 0) return null;

  for (const rule of KEY_FACT_PRIORITY) {
    const found = entries.find(([k]) => rule.match.test(k));
    if (found) {
      const val = cleanFactValue(found[1]);
      if (val) return { label: rule.label, value: val };
    }
  }

  // Respaldo: primer campo legible no técnico
  const fallback = entries.find(([k]) => !/^id$|^slug$|^url$|^qid$|^wikidata/i.test(k));
  if (fallback) {
    const val = cleanFactValue(fallback[1]);
    if (val) {
      const cleanLabel = fallback[0]
        .replace(/_/g, ' ')
        .replace(/^\w/, (ch) => ch.toUpperCase());
      return { label: cleanLabel, value: val };
    }
  }
  return null;
}

export function computeSchemaLayout(
  cards: AtlasEntityNode[],
  edges: AtlasEntityEdge[],
  isCompact: boolean
): Map<string, { x: number; y: number }> {
  const nodeW = 288;
  const nodeH = isCompact ? 104 : 236;
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    ranksep: 168,
    nodesep: isCompact ? 56 : 78,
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
