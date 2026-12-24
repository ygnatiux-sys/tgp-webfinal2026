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

function escapeMdCell(text: string): string {
  return String(text || '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSchemaMarkdownTable(
  cards: AtlasEntityNode[],
  degrees: Map<string, InOutDegree>,
  salaTitle?: string
): string {
  const sorted = [...cards].sort((a, b) => {
    const ya =
      typeof a.yearStart === 'number' && !Number.isNaN(a.yearStart)
        ? a.yearStart
        : a.year && a.year !== 0
          ? a.year
          : 99999;
    const yb =
      typeof b.yearStart === 'number' && !Number.isNaN(b.yearStart)
        ? b.yearStart
        : b.year && b.year !== 0
          ? b.year
          : 99999;
    if (ya !== yb) return ya - yb;
    return a.title.localeCompare(b.title, 'es');
  });

  const heading = `# ${escapeMdCell(salaTitle || 'Atlas TGP — Esquema de atributos')}`;
  const header = '| Entidad | Tipo | Cronología | Época | Territorio | Vínculos | Wikidata |';
  const sep = '| --- | --- | --- | --- | --- | --- | --- |';

  const rows = sorted.map((c) => {
    const deg = degrees.get(c.id) || { inCount: 0, outCount: 0 };
    const title = escapeMdCell(c.title);
    const tipo = escapeMdCell(c.entityType || 'Entidad');
    const cron = escapeMdCell(formatSchemaYears(c) || '—');
    const epoca = escapeMdCell(formatSchemaEpoch(c) || '—');
    const terr = escapeMdCell(formatSchemaTerritory(c) || '—');
    const vinc = `← ${deg.inCount} · ${deg.outCount} →`;
    const qid = escapeMdCell(c.wikidataQid || '—');
    return `| ${title} | ${tipo} | ${cron} | ${epoca} | ${terr} | ${vinc} | ${qid} |`;
  });

  return [heading, '', header, sep, ...rows].join('\n');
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
