/**
 * src/lib/graphOntology.ts
 * TGP Graph Engine v4 — Ontología Unificada de 2 Capas Encendibles × 6 Conectores Cerrados + Memoria Sináptica (HeLa-Mem JS)
 */

export type GraphLayer = 'analitica' | 'analogica';

export type ClosedRelationType =
  | 'SITUADO_EN'
  | 'DERIVA_DE'
  | 'DESMONTA_A'
  | 'RESUENA_CON'
  | 'MUTA_EN'
  | 'ENCARNA_HIPOTESIS';

export type EdgeCategory =
  | 'ANALITICA'
  | 'ANALOGICA'
  | 'FILIACION'
  | 'TENSION'
  | 'RED_SOCIAL'
  | 'PRODUCCION'
  | 'CRUCE_IA'
  | 'ESTRUCTURAL';

export type CanonicalRelationType =
  | ClosedRelationType
  | 'Contiene'
  | string;

export interface CategoryMeta {
  id: EdgeCategory;
  layer: GraphLayer;
  label: string;
  shortLabel: string;
  color: string;
  glowColor: string;
  badgeBg: string;
  badgeBorder: string;
  description: string;
  dashArray?: string;
}

export const CLOSED_CONNECTOR_META: Record<
  ClosedRelationType,
  {
    id: ClosedRelationType;
    layer: GraphLayer;
    humanLabel: string;
    color: string;
    dashArray?: string;
  }
> = {
  DERIVA_DE: {
    id: 'DERIVA_DE',
    layer: 'analitica',
    humanLabel: 'Deriva de (Filiación / Transmisión)',
    color: '#E5C158'
  },
  SITUADO_EN: {
    id: 'SITUADO_EN',
    layer: 'analitica',
    humanLabel: 'Situado en (Contexto / Red / Mecenazgo)',
    color: '#60A5FA'
  },
  DESMONTA_A: {
    id: 'DESMONTA_A',
    layer: 'analitica',
    humanLabel: 'Desmonta a (Refutación / Polémica / Cisma)',
    color: '#F87171'
  },
  RESUENA_CON: {
    id: 'RESUENA_CON',
    layer: 'analogica',
    humanLabel: 'Resuena con (Eco estructural / Puente TGP)',
    color: '#2DD4BF',
    dashArray: '6 4'
  },
  MUTA_EN: {
    id: 'MUTA_EN',
    layer: 'analogica',
    humanLabel: 'Muta en (Sincretismo / Metamorfosis)',
    color: '#C084FC',
    dashArray: '6 4'
  },
  ENCARNA_HIPOTESIS: {
    id: 'ENCARNA_HIPOTESIS',
    layer: 'analogica',
    humanLabel: 'Encarna hipótesis (Caso ejemplar TGP)',
    color: '#34D399',
    dashArray: '6 4'
  }
};

export const EDGE_CATEGORY_META: Record<EdgeCategory, CategoryMeta> = {
  ANALITICA: {
    id: 'ANALITICA',
    layer: 'analitica',
    label: 'Capa Analítica (Hecho, Cronología y Archivo)',
    shortLabel: '━━ Capa Analítica',
    color: '#E5C158',
    glowColor: 'rgba(229, 193, 88, 0.35)',
    badgeBg: 'rgba(229, 193, 88, 0.14)',
    badgeBorder: 'rgba(229, 193, 88, 0.45)',
    description: 'Evidencia documental, transmisión histórica, redes epistolares y polémicas verificadas (SITUADO_EN · DERIVA_DE · DESMONTA_A).'
  },
  ANALOGICA: {
    id: 'ANALOGICA',
    layer: 'analogica',
    label: 'Capa Analógica (Puentes de Sentido TGP)',
    shortLabel: '╌╌ Capa Analógica',
    color: '#2DD4BF',
    glowColor: 'rgba(45, 212, 191, 0.45)',
    badgeBg: 'rgba(45, 212, 191, 0.16)',
    badgeBorder: 'rgba(45, 212, 191, 0.55)',
    description: 'Resonancias estructurales, metamorfosis culturales e hipótesis comparadas TGP (RESUENA_CON · MUTA_EN · ENCARNA_HIPOTESIS).',
    dashArray: '6 4'
  },
  // Alias heredados retrocompatibles para vistas D3 existentes
  FILIACION: {
    id: 'FILIACION',
    layer: 'analitica',
    label: 'DERIVA_DE · Filiación y Linaje',
    shortLabel: 'DERIVA_DE',
    color: '#E5C158',
    glowColor: 'rgba(229, 193, 88, 0.35)',
    badgeBg: 'rgba(229, 193, 88, 0.14)',
    badgeBorder: 'rgba(229, 193, 88, 0.45)',
    description: 'Transmisión documental, magisterio o sistematización conceptual.'
  },
  RED_SOCIAL: {
    id: 'RED_SOCIAL',
    layer: 'analitica',
    label: 'SITUADO_EN · Contexto y Red',
    shortLabel: 'SITUADO_EN',
    color: '#60A5FA',
    glowColor: 'rgba(96, 165, 250, 0.35)',
    badgeBg: 'rgba(96, 165, 250, 0.14)',
    badgeBorder: 'rgba(96, 165, 250, 0.45)',
    description: 'Contexto geohistórico, correspondencia, colaboración o mecenazgo.'
  },
  TENSION: {
    id: 'TENSION',
    layer: 'analitica',
    label: 'DESMONTA_A · Refutación y Tensión',
    shortLabel: 'DESMONTA_A',
    color: '#F87171',
    glowColor: 'rgba(248, 113, 113, 0.35)',
    badgeBg: 'rgba(248, 113, 113, 0.14)',
    badgeBorder: 'rgba(248, 113, 113, 0.45)',
    description: 'Conflicto doctrinal, refutación experimental, polémica o cisma.'
  },
  CRUCE_IA: {
    id: 'CRUCE_IA',
    layer: 'analogica',
    label: 'RESUENA_CON · Puente Analógico TGP',
    shortLabel: '╌ RESUENA_CON',
    color: '#2DD4BF',
    glowColor: 'rgba(45, 212, 191, 0.45)',
    badgeBg: 'rgba(45, 212, 191, 0.16)',
    badgeBorder: 'rgba(45, 212, 191, 0.55)',
    description: 'Resonancia transversal o puente entre tesinas.',
    dashArray: '6 4'
  },
  PRODUCCION: {
    id: 'PRODUCCION',
    layer: 'analogica',
    label: 'MUTA_EN / ENCARNA_HIPOTESIS',
    shortLabel: '╌ MUTA_EN',
    color: '#C084FC',
    glowColor: 'rgba(192, 132, 252, 0.35)',
    badgeBg: 'rgba(192, 132, 252, 0.14)',
    badgeBorder: 'rgba(192, 132, 252, 0.45)',
    description: 'Sincretismo, trasbordo cultural o encarnación de hipótesis TGP.',
    dashArray: '6 4'
  },
  ESTRUCTURAL: {
    id: 'ESTRUCTURAL',
    layer: 'analitica',
    label: 'Contención Estructural',
    shortLabel: 'Estructural',
    color: '#8E939B',
    glowColor: 'rgba(142, 147, 155, 0.25)',
    badgeBg: 'rgba(142, 147, 155, 0.12)',
    badgeBorder: 'rgba(142, 147, 155, 0.35)',
    description: 'Pertenencia jerárquica a un Hipernodo o corriente.',
    dashArray: '4 4'
  }
};

export function normalizeConnectorAndCategory(
  rawRelationType?: string | null,
  rawCategoryOrLayer?: string | null,
  rawRelationLabel?: string | null
): { layer: GraphLayer; category: EdgeCategory; relationType: ClosedRelationType | 'Contiene' } {
  const cleanType = (rawRelationType || '').trim();
  const upper = cleanType.toUpperCase().replace(/\s+/g, '_');

  if (upper === 'CONTIENE') {
    return { layer: 'analitica', category: 'ESTRUCTURAL', relationType: 'Contiene' };
  }
  if (upper === 'DERIVA_DE') {
    return { layer: 'analitica', category: 'FILIACION', relationType: 'DERIVA_DE' };
  }
  if (upper === 'SITUADO_EN') {
    return { layer: 'analitica', category: 'RED_SOCIAL', relationType: 'SITUADO_EN' };
  }
  if (upper === 'DESMONTA_A') {
    return { layer: 'analitica', category: 'TENSION', relationType: 'DESMONTA_A' };
  }
  if (upper === 'RESUENA_CON') {
    return { layer: 'analogica', category: 'CRUCE_IA', relationType: 'RESUENA_CON' };
  }
  if (upper === 'MUTA_EN') {
    return { layer: 'analogica', category: 'PRODUCCION', relationType: 'MUTA_EN' };
  }
  if (upper === 'ENCARNA_HIPOTESIS') {
    return { layer: 'analogica', category: 'PRODUCCION', relationType: 'ENCARNA_HIPOTESIS' };
  }

  const combined = `${cleanType} ${rawRelationLabel || ''}`.toLowerCase();
  const hint = (rawCategoryOrLayer || '').toLowerCase();

  if (/encarna|hip[oó]tesis|arquetipo/.test(combined)) {
    return { layer: 'analogica', category: 'PRODUCCION', relationType: 'ENCARNA_HIPOTESIS' };
  }
  if (/muta|sincretiz|sintetiz|trasbordo/.test(combined)) {
    return { layer: 'analogica', category: 'PRODUCCION', relationType: 'MUTA_EN' };
  }
  if (hint === 'analogica' || hint === 'cruce_ia' || /resuena|se cruza con|conecta entre tesis|puente ia/.test(combined)) {
    return { layer: 'analogica', category: 'CRUCE_IA', relationType: 'RESUENA_CON' };
  }
  if (/desmonta|polemiz|refut|opuso|censur|cisma|rompi/.test(combined)) {
    return { layer: 'analitica', category: 'TENSION', relationType: 'DESMONTA_A' };
  }
  if (/situado|colabor|mecen|financi|correspondencia|perteneci/.test(combined)) {
    return { layer: 'analitica', category: 'RED_SOCIAL', relationType: 'SITUADO_EN' };
  }

  return { layer: 'analitica', category: 'FILIACION', relationType: 'DERIVA_DE' };
}

/**
 * Extrae `legacy_relation_type` desde la columna directa o desde `metadata_json.legacy_relation_type`.
 */
export function extractLegacyRelationType(edge?: {
  legacy_relation_type?: string | null;
  metadata_json?: string | null;
} | null): string | null {
  if (!edge) return null;
  if (edge.legacy_relation_type && edge.legacy_relation_type.trim()) {
    return edge.legacy_relation_type.trim();
  }
  if (edge.metadata_json) {
    try {
      const parsed = JSON.parse(edge.metadata_json);
      if (typeof parsed?.legacy_relation_type === 'string' && parsed.legacy_relation_type.trim()) {
        return parsed.legacy_relation_type.trim();
      }
    } catch {}
  }
  return null;
}

/**
 * Extrae la lista limpia de referencias acumuladas en `evidence_refs_json`.
 */
export function extractEvidenceRefs(edge?: {
  evidence_refs_json?: string | null;
  evidence_book?: string | null;
  book_or_source_title?: string | null;
} | null): string[] {
  if (!edge) return [];
  if (edge.evidence_refs_json) {
    try {
      const parsed = JSON.parse(edge.evidence_refs_json);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((x) => String(x).trim()).filter(Boolean);
      }
    } catch {}
  }
  const fallback = (edge.evidence_book || edge.book_or_source_title || '').trim();
  return fallback ? [fallback] : [];
}

/**
 * Grosor visual dinámico con tope razonable (1.6px a 6.2px) atado a `weight` sináptico (1.0 .. 5.0+)
 * para mostrar engrosamiento sin tapar nodos.
 */
export function getEdgeStrokeWidth(weight?: number | null): number {
  const raw = Number(weight) || 1.0;
  // Compatibilidad si entra un peso viejo > 5
  const synaptic = raw > 5.5 ? raw / 5 : raw;
  const clamped = Math.max(1.0, Math.min(5.0, synaptic));
  return Number((1.6 + ((clamped - 1.0) / 4.0) * 4.6).toFixed(2));
}

export function getEdgeCategoryMeta(category?: string | null): CategoryMeta {
  const key = (category || 'ANALITICA').toUpperCase() as EdgeCategory;
  return EDGE_CATEGORY_META[key] || EDGE_CATEGORY_META.ANALITICA;
}

export const LOUVAIN_HERMETIC_NAMES = [
  'Círculo Hermético-Solar',
  'Filosofía Natural & Óptica',
  'República Combinatoria',
  'Tradición Enciclopédica',
  'Foco Dialéctico'
] as const;

export const LOUVAIN_CLUSTER_PALETTE = [
  { fill: 'rgba(229, 193, 88, 0.08)', stroke: 'rgba(229, 193, 88, 0.38)', accent: '#E5C158', name: 'Núcleo principal' },
  { fill: 'rgba(96, 165, 250, 0.08)', stroke: 'rgba(96, 165, 250, 0.38)', accent: '#60A5FA', name: 'Constelación secundaria' },
  { fill: 'rgba(192, 132, 252, 0.08)', stroke: 'rgba(192, 132, 252, 0.38)', accent: '#C084FC', name: 'Eje transversal' },
  { fill: 'rgba(52, 211, 153, 0.08)', stroke: 'rgba(52, 211, 153, 0.38)', accent: '#34D399', name: 'Rama complementaria' },
  { fill: 'rgba(248, 113, 113, 0.08)', stroke: 'rgba(248, 113, 113, 0.38)', accent: '#F87171', name: 'Foco periférico' }
];
