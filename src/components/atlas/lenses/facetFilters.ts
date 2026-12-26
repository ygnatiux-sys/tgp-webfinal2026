/**
 * src/components/atlas/lenses/facetFilters.ts
 * Helpers puros para filtrado transversal por Facetas Ranganathan y Capa Canon TGP en atlas.*.
 */
import type { AtlasEntityNode } from '../../../lib/atlasGraphAdapter';
import { normalizeFeedEscalon } from './CriticalDispatchCard';

export interface FacetFilterState {
  showCanonTgp: boolean;
  dominio: string;
  estatuto: string;
  soporte: string;
  escalon: string;
}

export const DEFAULT_FACET_FILTER: FacetFilterState = {
  showCanonTgp: true,
  dominio: 'todos',
  estatuto: 'todos',
  soporte: 'todos',
  escalon: 'todos'
};

export const ESCALON_FILTER_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'primaria_academica', label: 'Primaria' },
  { id: 'divulgacion_secundaria', label: 'Divulgación 2ª mano' },
  { id: 'alternativo_o_refrito', label: 'Alternativo / Opinión pública' }
];

export const DOMINIO_LABELS: Record<string, string> = {
  'mundo-antiguo-y-profundo': 'Mundo antiguo y profundo',
  'sistemas-de-sentido-y-creencia': 'Sistemas de sentido y creencia',
  'poder-archivo-y-epistemologia': 'Poder, archivo y epistemología',
  'artes-musica-y-sensibilidad': 'Artes, música y sensibilidad',
  'ciencia-tecnica-y-soportes': 'Ciencia, técnica y soportes',
  'anomalias-y-fronteras': 'Anomalías y fronteras'
};

export const ESTATUTO_LABELS: Record<string, string> = {
  consenso_documentado: 'Consenso documentado',
  hipotesis_en_disputa: 'Hipótesis en disputa',
  refutado_con_archivo: 'Refutado con archivo',
  anomalia_abierta: 'Anomalía abierta'
};

export const SOPORTE_LABELS: Record<string, string> = {
  pieza_de_museo: 'Pieza de museo',
  texto_primario: 'Texto primario',
  registro_sonoro_visual: 'Registro sonoro/visual',
  sitio_arqueologico: 'Sitio arqueológico',
  tradicion_oral: 'Tradición oral'
};

export interface RoomFacetsSummary {
  hasCanonTgp: boolean;
  canonCount: number;
  hasFeedDespacho: boolean;
  feedDespachoCount: number;
  dominios: string[];
  estatutos: string[];
  soportes: string[];
}

export function extractRoomFacets(cards: AtlasEntityNode[]): RoomFacetsSummary {
  const dominios = new Set<string>();
  const estatutos = new Set<string>();
  const soportes = new Set<string>();
  let canonCount = 0;
  let feedDespachoCount = 0;

  for (const c of cards) {
    if (c.capaEditorial === 'canon_tgp') canonCount += 1;
    if (c.feedDespacho) feedDespachoCount += 1;
    if (c.dominio) dominios.add(c.dominio);
    if (c.estatutoEpistemico) estatutos.add(c.estatutoEpistemico);
    if (c.soporteEvidencia) soportes.add(c.soporteEvidencia);
  }

  return {
    hasCanonTgp: canonCount > 0,
    canonCount,
    hasFeedDespacho: feedDespachoCount > 0,
    feedDespachoCount,
    dominios: Array.from(dominios),
    estatutos: Array.from(estatutos),
    soportes: Array.from(soportes)
  };
}

export function isFacetFilterActive(f: FacetFilterState): boolean {
  return (
    !f.showCanonTgp ||
    f.dominio !== 'todos' ||
    f.estatuto !== 'todos' ||
    f.soporte !== 'todos' ||
    f.escalon !== 'todos'
  );
}

export function matchesFacetFilter(card: AtlasEntityNode, f?: FacetFilterState | null): boolean {
  if (!f) return true;
  if (!f.showCanonTgp && card.capaEditorial === 'canon_tgp') return false;
  if (f.dominio !== 'todos' && card.dominio !== f.dominio) return false;
  if (f.estatuto !== 'todos' && card.estatutoEpistemico !== f.estatuto) return false;
  if (f.soporte !== 'todos' && card.soporteEvidencia !== f.soporte) return false;
  if (f.escalon !== 'todos') {
    const nodeEscalon = normalizeFeedEscalon(card.feedDespacho?.escalon);
    if (nodeEscalon !== f.escalon) return false;
  }
  return true;
}
