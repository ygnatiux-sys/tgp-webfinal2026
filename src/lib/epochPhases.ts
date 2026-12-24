/**
 * src/lib/epochPhases.ts
 * Agrupación cronológica compartida para Galería Epocal (tanto en grafo.* como en atlas.*).
 * - Preserva los 5 bloques autorales hermético-atlantes ÚNICAMENTE para la red fundacional
 *   (`puzzleSlug` ausente o `'transmision-y-hermetismo'`).
 * - Para cualquier otra sala (ej. `epistemologia-de-la-clasificacion`, `tango`, `gnosticismo`,
 *   `erotica-oriente-occidente`, `la-expansion-ultramarina`), agrupa dinámicamente por siglos /
 *   eras neutras según las fechas reales de sus nodos.
 */

export interface EpochSortableNode {
  id: string;
  year_start?: number | null;
  year?: number | null;
  epoch?: string | null;
}

export interface EpochPhaseGroup<T extends EpochSortableNode> {
  id: string;
  title: string;
  rangeLabel: string;
  subtitle: string;
  nodes: T[];
}

interface EpochBucketDef {
  id: string;
  title: string;
  subtitle: string;
  test: (y: number) => boolean;
}

/**
 * Bloques editoriales autorales de la red fundacional hermético-atlante.
 * No se aplican a salas temáticas independientes.
 */
export const ROOM_EPOCH_BUCKETS: Record<string, EpochBucketDef[]> = {
  'transmision-y-hermetismo': [
    {
      id: 'fase-antigua',
      title: 'Bloque 1 · Raíces Medievales y Posclásico',
      subtitle: 'Traductores, cortes eruditas y confederaciones territoriales previas a la imprenta',
      test: (y) => y < 1450
    },
    {
      id: 'fase-renacimiento',
      title: 'Bloque 2 · Genealogías Bíblicas, Hermetismo y Diluvio',
      subtitle: 'Síntesis humanistas, polimatía barroca y primeras cartografías comparadas',
      test: (y) => y >= 1450 && y <= 1680
    },
    {
      id: 'fase-ilustracion',
      title: 'Bloque 3 · Etnografía Comparada e Ilustración',
      subtitle: 'Secularización de las cronologías, astronomía histórica y filología temprana',
      test: (y) => y >= 1681 && y <= 1794
    },
    {
      id: 'fase-difusionismo',
      title: 'Bloque 4 · Difusionismo, Filología y Ocultismo',
      subtitle: 'Síntesis decimonónicas entre estratigrafía, mito atlante y teosofía',
      test: (y) => y >= 1795 && y <= 1920
    },
    {
      id: 'fase-siglo-xx',
      title: 'Bloque 5 · Catastrofismo y Arqueología Heterodoxa S. XX',
      subtitle: 'Controversias contemporáneas sobre anomalías cronológicas y memoria geológica',
      test: (y) => y > 1920
    }
  ]
};

const NEUTRAL_CHRONO_BUCKETS: EpochBucketDef[] = [
  {
    id: 'era-antiguedad-ac',
    title: 'Antigüedad (a. C.)',
    subtitle: 'Raíces clásicas y tradiciones anteriores a la era común',
    test: (y) => y < 0
  },
  {
    id: 'era-antiguedad-tardia',
    title: 'Antigüedad Tardía · Siglos I–V',
    subtitle: 'Primeros siglos de la era común y transición tardoantigua',
    test: (y) => y >= 0 && y <= 499
  },
  {
    id: 'era-edad-media',
    title: 'Edad Media · Siglos VI–XIV',
    subtitle: 'Transmisión manuscrita, escuelas y circuitos medievales',
    test: (y) => y >= 500 && y <= 1399
  },
  {
    id: 'era-siglo-xv',
    title: 'Siglo XV (1400–1499)',
    subtitle: 'Renacimiento temprano y expansión de horizontes',
    test: (y) => y >= 1400 && y <= 1499
  },
  {
    id: 'era-siglo-xvi',
    title: 'Siglo XVI (1500–1599)',
    subtitle: 'Primera modernidad, imprenta y cartografía global',
    test: (y) => y >= 1500 && y <= 1599
  },
  {
    id: 'era-siglo-xvii',
    title: 'Siglo XVII (1600–1699)',
    subtitle: 'Barroco, sistematización científica y debates modernos',
    test: (y) => y >= 1600 && y <= 1699
  },
  {
    id: 'era-siglo-xviii',
    title: 'Siglo XVIII (1700–1799)',
    subtitle: 'Ilustración, archivo crítico y enciclopedismo',
    test: (y) => y >= 1700 && y <= 1799
  },
  {
    id: 'era-siglo-xix',
    title: 'Siglo XIX (1800–1899)',
    subtitle: 'Siglo XIX · Consolidación disciplinar y modernidad',
    test: (y) => y >= 1800 && y <= 1899
  },
  {
    id: 'era-siglo-xx',
    title: 'Siglo XX (1900–1999)',
    subtitle: 'Vanguardias, sistemas contemporáneos y rupturas del siglo XX',
    test: (y) => y >= 1900 && y <= 1999
  },
  {
    id: 'era-siglo-xxi',
    title: 'Siglo XXI (2000–presente)',
    subtitle: 'Desarrollos contemporáneos y arquitectura digital',
    test: (y) => y >= 2000
  }
];

export function formatEpochYear(y: number): string {
  if (y < 0) return `${Math.abs(y)} a. C.`;
  return `${y}`;
}

export function extractNodeSortYear(n: EpochSortableNode): number | null {
  if (typeof n.year_start === 'number' && Number.isFinite(n.year_start)) return n.year_start;
  if (typeof n.year === 'number' && Number.isFinite(n.year)) return n.year;
  const raw = String(n.epoch || '').trim();
  const m = raw.match(/-?\d{1,4}/);
  if (m) {
    const val = Number(m[0]);
    if (Number.isFinite(val)) {
      if (/a\.?\s*c\.?/i.test(raw) && val > 0) return -val;
      return val;
    }
  }
  return null;
}

export function isHermeticFoundationalScope(puzzleSlug?: string | null): boolean {
  if (!puzzleSlug) return true;
  return puzzleSlug === 'transmision-y-hermetismo';
}

export function buildEpochPhases<T extends EpochSortableNode>(
  nodes: T[],
  puzzleSlug?: string | null
): EpochPhaseGroup<T>[] {
  const dated: Array<{ node: T; year: number }> = [];
  const undated: T[] = [];

  for (const node of nodes) {
    const y = extractNodeSortYear(node);
    if (y === null) {
      undated.push(node);
    } else {
      dated.push({ node, year: y });
    }
  }

  dated.sort((a, b) => a.year - b.year);

  const customBuckets = isHermeticFoundationalScope(puzzleSlug)
    ? ROOM_EPOCH_BUCKETS['transmision-y-hermetismo']
    : ROOM_EPOCH_BUCKETS[puzzleSlug || ''];

  const buckets = customBuckets || NEUTRAL_CHRONO_BUCKETS;
  const groups: EpochPhaseGroup<T>[] = [];

  for (const b of buckets) {
    const matched = dated.filter((item) => b.test(item.year));
    if (!matched.length) continue;
    const minY = matched[0].year;
    const maxY = matched[matched.length - 1].year;
    groups.push({
      id: b.id,
      title: b.title,
      rangeLabel: minY === maxY ? formatEpochYear(minY) : `${formatEpochYear(minY)}–${formatEpochYear(maxY)}`,
      subtitle: b.subtitle,
      nodes: matched.map((m) => m.node)
    });
  }

  if (undated.length > 0) {
    groups.push({
      id: 'era-sin-fecha',
      title: 'Marco transversal / sin fecha puntual',
      rangeLabel: 'Transversal',
      subtitle: 'Conceptos, soportes o entidades sin año de inicio acotado',
      nodes: undated
    });
  }

  return groups;
}
