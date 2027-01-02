/**
 * src/lib/greenAtlasLensAdapter.ts
 * Adaptador único entre DB_GREEN (The Green Puzzle Project) y los renderers de lentes
 * reutilizados de atlas. (GalleryNode, FlowsintNode, SchemaTableNode, ImpactNode, TensionNode, BookgramNode).
 * Cero acoplamiento a DB_BENTO_GRAPH y cero cambios en la lógica de Historia.
 */

import type { AtlasEntityEdge, AtlasEntityNode } from './atlasGraphAdapter';

export interface MagazinePoolPhoto {
  r2_key: string;
  source_repo: string;
  author: string;
  license: string;
  source_url: string;
  width: number;
  height: number;
  aspect_ratio: number;
  layout_fit: 'spread_16_9' | 'editorial_3_2' | 'cover_vertical' | string;
}

export interface GreenNodeRow {
  id: string;
  slug: string;
  wikidata_id: string | null;
  unesco_id: string | null;
  title_es: string;
  title_en: string;
  continent: string;
  country_es: string;
  country_en: string;
  category: 'natural' | 'archeo' | 'mixed' | 'hard_geo' | 'marine';
  biome_id: string | null;
  vibe_theme: 'forest' | 'archeo' | 'reef' | 'ice' | 'savanna' | null;
  lat: number;
  lng: number;
  elevation_m: number | null;
  summary_es: string;
  hero_image_url: string | null;
  image_credit?: string | null;
  publish_state: 'verde' | 'amarillo';
  updated_at: string;
  // Columnas 0016 (ontología científica + Doble Capa + magazine-pool)
  entity_kind?: string | null;
  wwf_biome_code?: string | null;
  ecoregion_id?: string | null;
  iucn_category?: string | null;
  scientific_name?: string | null;
  editorial_hook_es?: string | null;
  editorial_hook_en?: string | null;
  magazine_pool?: MagazinePoolPhoto[];
  // Campos enriquecidos desde green_dossiers cuando existe cruce
  hero_r2_key?: string | null;
  source_url?: string | null;
  license?: string | null;
  yellow_reasons?: string[];
  kind?: 'parque' | 'region' | 'bioma' | null;
  dossier_path?: string | null;
}

export interface GreenEdgeRow {
  id: string;
  source_id: string;
  target_id: string;
  relation_type: 'same_biome' | 'geological_twin' | 'cultural_corridor' | 'expedition_next';
  label_es: string | null;
  label_en: string | null;
  weight: number | null;
  publish_state: 'verde' | 'amarillo';
  semantic_relation?: string | null;
  public_hook_es?: string | null;
  public_hook_en?: string | null;
  evidence_source?: string | null;
}

export interface GreenDossierRow {
  slug: string;
  country: string;
  kind: 'parque' | 'region' | 'bioma';
  entity_kind?: string | null;
  wwf_biome_code?: string | null;
  editorial_hook_es?: string | null;
  title_es: string;
  publish_state: 'verde' | 'amarillo';
  yellow_reasons: string[];
  hero_r2_key: string | null;
  magazine_pool?: MagazinePoolPhoto[];
  source_url?: string | null;
  license?: string | null;
  dossier_path?: string | null;
  updated_at: string;
}

export type GreenQuickViewId = 'flujo' | 'territorio' | 'corredores' | 'estatus' | 'red-total';

export type GreenLensId =
  | 'causal'
  | 'flowsint'
  | 'brober'
  | 'epoch-gallery'
  | 'chartdb'
  | 'doubleloop'
  | 'ameliorate'
  | 'bookgram';

export interface GreenAuditSummary {
  isYellow: boolean;
  missingPhoto: boolean;
  missingCoords: boolean;
  isIsolated: boolean;
  yellowReasons: string[];
  issueCount: number;
}

export const GREEN_PUBLIC_SITE = 'https://thegreenpuzzleproject.com';
export const GREEN_PUBLIC_ATLAS = 'https://green.thegreatpuzzleproject.com';

export const GREEN_QUICK_VIEWS: Array<{ id: GreenQuickViewId; label: string; desc: string }> = [
  { id: 'flujo', label: 'Flujo regional', desc: 'Acomodado horizontal izquierda → derecha' },
  { id: 'territorio', label: 'Territorio', desc: 'Columnas por país/continente o posición relativa lat/lng' },
  { id: 'corredores', label: 'Corredores', desc: 'Prioriza corredores culturales y próximas paradas' },
  { id: 'estatus', label: 'Estatus', desc: 'Agrupa por naturaleza, semáforo y UNESCO' },
  { id: 'red-total', label: 'Red total', desc: 'Todos los vínculos sin filtro de corredor' }
];

export const GREEN_LENSES: Array<{ id: GreenLensId; label: string; desc: string }> = [
  { id: 'causal', label: 'Mapa de conexiones base', desc: 'Carriles paralelos y zoom semántico' },
  { id: 'flowsint', label: 'Ficha de campo', desc: 'Vecindario a 1 salto y metadatos de altitud' },
  { id: 'brober', label: 'Galería visual', desc: 'Láminas verticales con fotografía real de archivo' },
  { id: 'epoch-gallery', label: 'Galería por bioma', desc: 'Grilla Bento ordenada por bioma o país sin cruces' },
  { id: 'chartdb', label: 'Esquema de atributos', desc: 'Fichas-tabla con bioma, altitud, vibe, coords y QID' },
  { id: 'doubleloop', label: 'Corredores y hubs', desc: 'Árbol horizontal destacando nodos de mayor grado' },
  { id: 'ameliorate', label: 'Auditoría / Zona Amarilla', desc: 'Semáforo, motivos amarillos, sin foto, sin coords y sin conexión' },
  { id: 'bookgram', label: 'Fuentes y Wikidata', desc: 'Atribución, licencia, Wikidata, UNESCO y vínculo al dossier' }
];

export const ENTITY_KIND_LABEL_ES: Record<string, string> = {
  protected_area: 'Santuario natural',
  ecoregion: 'Territorio vivo',
  landform: 'Relieve y geoforma',
  biome: 'Gran bioma',
  biogeographic_realm: 'Reino natural',
  taxon: 'Especie clave',
  cultural_landscape: 'Paisaje ancestral'
};

export const CATEGORY_LABEL_ES: Record<string, string> = {
  natural: 'Natural',
  marine: 'Marino',
  archeo: 'Arqueológico',
  mixed: 'Mixto',
  hard_geo: 'Geología'
};

export const GREEN_CATEGORY_LABELS: Record<string, string> = CATEGORY_LABEL_ES;

export const VIBE_LABEL_ES: Record<string, string> = {
  forest: 'Bosque / Selva',
  archeo: 'Piedra / Ruina',
  reef: 'Arrecife / Costa',
  ice: 'Hielo / Glaciar',
  savanna: 'Sabana / Estepa'
};

export const GREEN_VIBE_LABELS: Record<string, string> = VIBE_LABEL_ES;

export const RELATION_LABEL_ES: Record<string, string> = {
  PERTENECE_A: 'Parte de',
  PROTEGE_ECOREGION: 'Resguarda',
  CONTIENE_RELIEVE: 'Escenario de',
  HABITA_EN: 'Refugio de',
  ECOTONO_CON: 'Frontera viva',
  ANALOGO_BIOCLIMATICO: 'Hermano de clima',
  CORREDOR_NATURAL: 'Corredor natural',
  VINCULO_CULTURAL: 'Huella humana'
};

export interface WwfBiomeHookEntry {
  code: string;
  hub_es: string;
  strict_es: string;
  legacy_biome_id: string;
}

// Estándar único de Doble Capa (14 biomas terrestres WWF + agua dulce + criósfera + marino)
export const WWF_BIOME_HOOKS: Record<string, WwfBiomeHookEntry> = {
  '01': {
    code: '01',
    hub_es: 'Selvas de Dosel Vivo',
    strict_es: 'Bosques húmedos latifoliados tropicales y subtropicales',
    legacy_biome_id: 'selva-subtropical'
  },
  '02': {
    code: '02',
    hub_es: 'Bosques Estacionales y Quebrachales',
    strict_es: 'Bosques secos latifoliados tropicales y subtropicales',
    legacy_biome_id: 'bosque-seco-tropical'
  },
  '03': {
    code: '03',
    hub_es: 'Pinares de Niebla y Altura',
    strict_es: 'Bosques de coníferas tropicales y subtropicales',
    legacy_biome_id: 'bosque-coniferas-tropical'
  },
  '04': {
    code: '04',
    hub_es: 'Bosques Australes y Templados',
    strict_es: 'Bosques templados latifoliados y mixtos',
    legacy_biome_id: 'bosque-templado-mixto'
  },
  '05': {
    code: '05',
    hub_es: 'Bosques Milenarios de Coníferas',
    strict_es: 'Bosques templados de coníferas',
    legacy_biome_id: 'bosque-templado-coniferas'
  },
  '06': {
    code: '06',
    hub_es: 'Taiga y Bosques Boreales',
    strict_es: 'Bosques boreales / taiga',
    legacy_biome_id: 'bosque-boreal'
  },
  '07': {
    code: '07',
    hub_es: 'Sabanas y Parques Abiertos',
    strict_es: 'Pastizales, sabanas y matorrales tropicales y subtropicales',
    legacy_biome_id: 'sabana-y-espinal'
  },
  '08': {
    code: '08',
    hub_es: 'Grandes Llanuras Globales',
    strict_es: 'Pastizales, sabanas y matorrales templados',
    legacy_biome_id: 'llanura-templada'
  },
  '09': {
    code: '09',
    hub_es: 'Humedales y Esteros Vivos',
    strict_es: 'Praderas y sabanas inundables',
    legacy_biome_id: 'humedales-y-esteros'
  },
  '10': {
    code: '10',
    hub_es: 'Cumbres y Praderas de Altura',
    strict_es: 'Pastizales y matorrales montanos',
    legacy_biome_id: 'montane-grasslands'
  },
  '11': {
    code: '11',
    hub_es: 'Tundra y Confines Subpolares',
    strict_es: 'Tundra polar y subantártica',
    legacy_biome_id: 'tundra-subpolar'
  },
  '12': {
    code: '12',
    hub_es: 'Matorrales y Costas Mediterráneas',
    strict_es: 'Bosques, florestas y matorrales mediterráneos',
    legacy_biome_id: 'matorral-mediterraneo'
  },
  '13': {
    code: '13',
    hub_es: 'Tierras Áridas y Salares',
    strict_es: 'Desiertos y matorrales xerófilos',
    legacy_biome_id: 'xeric-desert-basin'
  },
  '14': {
    code: '14',
    hub_es: 'Manglares y Estuarios Costeros',
    strict_es: 'Manglares',
    legacy_biome_id: 'manglar-costero'
  },
  freshwater: {
    code: 'freshwater',
    hub_es: 'Cuencas y Ríos Vivos',
    strict_es: 'Ecorregiones de agua dulce',
    legacy_biome_id: 'cuenca-agua-dulce'
  },
  cryosphere: {
    code: 'cryosphere',
    hub_es: 'Hielos y Glaciares Continentales',
    strict_es: 'Criósfera y campos de hielo',
    legacy_biome_id: 'andes-patagonicos'
  },
  marine: {
    code: 'marine',
    hub_es: 'Costas y Mares Australes',
    strict_es: 'Plataformas marinas y ecosistemas oceánicos',
    legacy_biome_id: 'mar-austral'
  }
};

const WWF_SEMANTIC_ALIASES: Record<string, string> = {
  tropical_moist_broadleaf: '01',
  tropical_dry_broadleaf: '02',
  tropical_conifer: '03',
  temperate_broadleaf_mixed: '04',
  temperate_conifer: '05',
  boreal_taiga: '06',
  tropical_grasslands: '07',
  temperate_grasslands: '08',
  flooded_grasslands: '09',
  montane_grasslands: '10',
  tundra: '11',
  mediterranean: '12',
  deserts_xeric: '13',
  mangroves: '14',
  marine_shelf: 'marine',
  marino: 'marine',
  agua_dulce: 'freshwater',
  glaciares: 'cryosphere'
};

const LEGACY_BIOME_FRIENDLY_MAP: Record<string, string> = {
  'andes-patagonicos': 'Bosques Australes y Hielos',
  'xeric-desert-basin': 'Tierras Áridas y Salares',
  'selva-subtropical': 'Selvas de Dosel Vivo',
  'selva-paranaense': 'Selvas de Dosel Vivo',
  yungas: 'Selvas de Montaña y Yungas',
  'chaco-seco': 'Bosques Estacionales y Quebrachales',
  'llanura-templada': 'Grandes Llanuras Globales',
  pampa: 'Grandes Llanuras Globales',
  espinal: 'Sabanas y Parques Abiertos',
  'humedales-y-esteros': 'Humedales y Esteros Vivos',
  'esteros-del-ibera': 'Humedales y Esteros Vivos',
  'montane-grasslands': 'Cumbres y Praderas de Altura',
  'temperate-montane-forest': 'Cumbres y Bosques de Altura',
  'pastizales-de-altura': 'Cumbres y Praderas de Altura',
  puna: 'Altiplano y Salares de Altura',
  'estepa-patagonica': 'Estepas y Mesetas Australes',
  'bosques-patagonicos': 'Bosques Australes y Templados',
  'mar-austral': 'Costas y Mares Australes',
  'ecosistema-general': 'Territorio Natural'
};

export const WWF_BIOME_LABEL_ES: Record<string, string> = Object.fromEntries(
  Object.entries(WWF_BIOME_HOOKS).map(([k, v]) => [k, v.strict_es])
);

export const GREEN_RELATION_SHORT: Record<string, string> = {
  same_biome: 'Bioma igual',
  geological_twin: 'Gemelo geol.',
  cultural_corridor: 'Corredor',
  expedition_next: 'Próx. parada'
};

export function resolveWwfBiomeHook(code?: string | null): WwfBiomeHookEntry | null {
  const raw = String(code || '').trim();
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (WWF_SEMANTIC_ALIASES[low]) {
    return WWF_BIOME_HOOKS[WWF_SEMANTIC_ALIASES[low]] || null;
  }
  if (low.includes('marine') || low.includes('marino')) return WWF_BIOME_HOOKS.marine;
  if (low.includes('freshwater') || low.includes('agua')) return WWF_BIOME_HOOKS.freshwater;
  if (low.includes('cryo') || low.includes('glaciar') || low.includes('ice')) return WWF_BIOME_HOOKS.cryosphere;
  const m = raw.match(/(?:WWF[-_]?)?(?:[A-Z]{2})?(\d{2})/i);
  if (m && WWF_BIOME_HOOKS[m[1]]) {
    return WWF_BIOME_HOOKS[m[1]];
  }
  return null;
}

export function getWwfBiomeLabelEs(code?: string | null): string | null {
  return resolveWwfBiomeHook(code)?.strict_es || null;
}

export interface GreenBiomePresentation {
  publicHubLabel: string;
  strictWwfEs: string | null;
  taxonomyMetaLine: string;
}

export function getGreenBiomePresentation(node: {
  editorial_hook_es?: string | null;
  wwf_biome_code?: string | null;
  ecoregion_id?: string | null;
  iucn_category?: string | null;
  biome_id?: string | null;
  category?: string | null;
}): GreenBiomePresentation {
  const hookEntry = resolveWwfBiomeHook(node.wwf_biome_code);
  const rawHook = String(node.editorial_hook_es || '').trim();
  const isRawSlug = /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(rawHook);
  const biomeSlug = String(node.biome_id || '').trim().toLowerCase();
  const friendlyLegacy = LEGACY_BIOME_FRIENDLY_MAP[biomeSlug] || null;

  const publicHubLabel =
    (rawHook && !isRawSlug ? rawHook : null) ||
    hookEntry?.hub_es ||
    friendlyLegacy ||
    (node.category === 'marine'
      ? WWF_BIOME_HOOKS.marine.hub_es
      : node.category === 'archeo'
        ? 'Paisaje Ancestral y Relieve'
        : 'Territorio Natural');

  const strictWwfEs = hookEntry?.strict_es || null;
  const wwfText = strictWwfEs
    ? `WWF · ${strictWwfEs}`
    : node.wwf_biome_code
      ? `WWF · ${String(node.wwf_biome_code).trim()}`
      : '';

  const taxonomyMetaLine = [
    wwfText,
    node.ecoregion_id ? String(node.ecoregion_id).trim() : '',
    node.iucn_category ? `IUCN ${String(node.iucn_category).trim()}` : ''
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    publicHubLabel,
    strictWwfEs,
    taxonomyMetaLine
  };
}

export interface GreenNodeDisplayLabels {
  hookLabel: string;
  kindLabel: string;
  categoryLabel: string;
  wwfLabel: string | null;
  taxonomySubtitle: string;
  technicalMeta: string;
}

export function getGreenNodeDisplayLabels(node: {
  editorial_hook_es?: string | null;
  entity_kind?: string | null;
  category?: string | null;
  wwf_biome_code?: string | null;
  ecoregion_id?: string | null;
  iucn_category?: string | null;
  country_es?: string | null;
  biome_id?: string | null;
}): GreenNodeDisplayLabels {
  const cat = String(node.category || 'natural').trim().toLowerCase();
  const categoryLabel = CATEGORY_LABEL_ES[cat] || 'Natural';
  const rawKind = String(node.entity_kind || '').trim().toLowerCase();
  const hasEditorialHook = Boolean(node.editorial_hook_es && String(node.editorial_hook_es).trim());

  let kindLabel = ENTITY_KIND_LABEL_ES[rawKind] || categoryLabel;
  if (!hasEditorialHook && (!rawKind || rawKind === 'protected_area')) {
    if (cat === 'marine') kindLabel = 'Marino';
    else if (cat === 'archeo') kindLabel = 'Paisaje ancestral';
  }

  const presentation = getGreenBiomePresentation(node);
  const wwfLabel = presentation.strictWwfEs;
  const hookLabel = presentation.publicHubLabel;

  const secondary = wwfLabel || node.country_es || '';
  const taxonomySubtitle = [kindLabel, secondary].filter(Boolean).join(' · ');

  const technicalMeta = [
    presentation.taxonomyMetaLine,
    rawKind ? `entity_kind: ${rawKind}` : ''
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    hookLabel,
    kindLabel,
    categoryLabel,
    wwfLabel,
    taxonomySubtitle,
    technicalMeta
  };
}

export function getGreenEdgeDisplayLabel(edge: {
  semantic_relation?: string | null;
  public_hook_es?: string | null;
  relation_type?: string | null;
  label_es?: string | null;
}): string {
  const hook = String(edge.public_hook_es || '').trim();
  if (hook) return hook;
  const sem = String(edge.semantic_relation || '').trim().toUpperCase();
  if (sem && RELATION_LABEL_ES[sem]) return RELATION_LABEL_ES[sem];
  const shortRel = GREEN_RELATION_SHORT[String(edge.relation_type || '')] || String(edge.relation_type || '');
  const label = String(edge.label_es || '').trim();
  return label ? `${shortRel} · ${label}` : shortRel;
}

export function slugifyGreen(str: string): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Resuelve la URL pública de imagen de un nodo/dossier de The Green Puzzle:
 * - Si hero_image_url empieza con `/api/green/` -> antepone `https://thegreenpuzzleproject.com`.
 * - Si hero_image_url ya es `http(s)://` -> se conserva.
 * - Si solo existe `hero_r2_key` (`parks/...` o `nodes/...`) -> resuelve a `/api/green/parks-media/...` o `/api/green/media/...`.
 */
export function resolveGreenMediaUrl(heroImageUrl?: string | null, heroR2Key?: string | null): string | null {
  const rawUrl = String(heroImageUrl || '').trim();
  if (rawUrl) {
    if (rawUrl.startsWith('/api/green/')) {
      return `${GREEN_PUBLIC_SITE}${rawUrl}`;
    }
    if (/^https?:\/\//i.test(rawUrl)) {
      return rawUrl;
    }
  }

  const rawKey = String(heroR2Key || '').trim().replace(/^\/+/, '');
  if (rawKey) {
    return `${GREEN_PUBLIC_SITE}/api/green/asset/${rawKey}`;
  }

  return null;
}

export function buildGreenPublicUrl(params: {
  slug: string;
  country?: string | null;
  kind?: string | null;
  entity_kind?: string | null;
  dossier_path?: string | null;
}): string {
  const dp = String(params.dossier_path || '').trim();
  if (dp.startsWith('/es/')) {
    return `${GREEN_PUBLIC_SITE}${dp}`;
  }
  const countrySlug = slugifyGreen(params.country || 'argentina') || 'argentina';
  const slugClean = encodeURIComponent(String(params.slug || '').trim());
  const ek = String(params.entity_kind || '').trim().toLowerCase();
  const kd = String(params.kind || '').trim().toLowerCase();

  let section = 'regiones';
  if (ek === 'protected_area' || (!ek && kd === 'parque')) {
    section = 'parques';
  } else if (ek === 'biome' || (!ek && kd === 'bioma')) {
    section = 'biomas';
  } else if (
    ek === 'landform' ||
    ek === 'ecoregion' ||
    ek === 'cultural_landscape' ||
    kd === 'region'
  ) {
    section = 'regiones';
  } else if (kd === 'parque') {
    section = 'parques';
  } else if (kd === 'bioma') {
    section = 'biomas';
  }

  return `${GREEN_PUBLIC_SITE}/es/${section}/${encodeURIComponent(countrySlug)}/${slugClean}`;
}

export function buildGreenDossierPublicUrl(
  node: GreenNodeRow,
  dossier?: GreenDossierRow,
  forcePreview = false
): string {
  const baseUrl = buildGreenPublicUrl({
    slug: node.slug,
    country: dossier?.country || node.country_es || node.country_en || 'argentina',
    kind: dossier?.kind || node.kind || null,
    entity_kind: dossier?.entity_kind || node.entity_kind || null,
    dossier_path: dossier?.dossier_path || node.dossier_path || null
  });
  return `${baseUrl}${forcePreview ? '?preview=amarillo' : ''}`;
}

function mapCategoryToAtlasEntityType(cat: GreenNodeRow['category']): string {
  switch (cat) {
    case 'archeo':
      return 'Obra';
    case 'mixed':
      return 'Hito';
    case 'hard_geo':
      return 'Concepto';
    case 'marine':
    case 'natural':
    default:
      return 'Lugar';
  }
}

function mapRelationToConectorMaestro(rel: GreenEdgeRow['relation_type'], isYellowEdge: boolean): string {
  if (isYellowEdge) return 'DESMONTA_A';
  switch (rel) {
    case 'expedition_next':
      return 'DERIVA_DE';
    case 'cultural_corridor':
      return 'RESUENA_CON';
    case 'geological_twin':
      return 'MUTA_EN';
    case 'same_biome':
    default:
      return 'SITUADO_EN';
  }
}

export interface AdaptedGreenAtlasBundle {
  cards: AtlasEntityNode[];
  edges: AtlasEntityEdge[];
  nodeById: Map<string, GreenNodeRow>;
  dossierBySlug: Map<string, GreenDossierRow>;
  degreeMap: Map<string, number>;
  auditByNodeId: Map<string, GreenAuditSummary>;
}

/**
 * Convierte `(greenNodes, greenEdges, greenDossiers)` al formato `AtlasEntityNode[]` + `AtlasEntityEdge[]`
 * esperado por las 8 lentes de `atlas.` sin modificar ningún componente de Historia.
 */
export function adaptGreenToAtlasGraph(
  nodes: GreenNodeRow[],
  edges: GreenEdgeRow[],
  dossiers: GreenDossierRow[],
  fullDegreeMap?: Map<string, number>
): AdaptedGreenAtlasBundle {
  const dossierBySlug = new Map<string, GreenDossierRow>();
  for (const d of dossiers) dossierBySlug.set(d.slug, d);

  const nodeById = new Map<string, GreenNodeRow>();
  for (const n of nodes) nodeById.set(n.id, n);

  const degreeMap = new Map<string, number>();
  for (const n of nodes) degreeMap.set(n.id, fullDegreeMap?.get(n.id) ?? 0);
  if (!fullDegreeMap) {
    for (const e of edges) {
      if (nodeById.has(e.source_id)) degreeMap.set(e.source_id, (degreeMap.get(e.source_id) || 0) + 1);
      if (nodeById.has(e.target_id)) degreeMap.set(e.target_id, (degreeMap.get(e.target_id) || 0) + 1);
    }
  }

  const auditByNodeId = new Map<string, GreenAuditSummary>();

  const cards: AtlasEntityNode[] = nodes.map((n) => {
    const dossier = dossierBySlug.get(n.slug);
    const thumbnail = resolveGreenMediaUrl(n.hero_image_url, n.hero_r2_key || dossier?.hero_r2_key);
    const hasCoords =
      Number.isFinite(Number(n.lat)) &&
      Number.isFinite(Number(n.lng)) &&
      !(Number(n.lat) === 0 && Number(n.lng) === 0);
    const deg = degreeMap.get(n.id) || 0;
    const isYellow = n.publish_state === 'amarillo' || dossier?.publish_state === 'amarillo';
    const yellowReasons = dossier?.yellow_reasons?.length
      ? dossier.yellow_reasons
      : Array.isArray(n.yellow_reasons)
        ? n.yellow_reasons
        : [];
    const missingPhoto = !thumbnail;
    const missingCoords = !hasCoords;
    const isIsolated = deg === 0;
    const issueCount =
      (isYellow ? 1 : 0) + (missingPhoto ? 1 : 0) + (missingCoords ? 1 : 0) + (isIsolated ? 1 : 0);

    auditByNodeId.set(n.id, {
      isYellow,
      missingPhoto,
      missingCoords,
      isIsolated,
      yellowReasons,
      issueCount
    });

    const sourceUrl = n.source_url || dossier?.source_url || null;
    const license = n.image_credit || n.license || dossier?.license || 'CC BY-SA 4.0';
    const publicUrl = buildGreenDossierPublicUrl(n, dossier, false);
    const elevText =
      n.elevation_m !== null && n.elevation_m !== undefined ? `${Math.round(n.elevation_m)} m` : 'Sin cota';
    const coordText = hasCoords ? `${Number(n.lat).toFixed(2)}, ${Number(n.lng).toFixed(2)}` : 'Sin coords';

    const display = getGreenNodeDisplayLabels(n);
    const datosDuros: Record<string, string> = {
      Clasificación: display.kindLabel,
      Bioma: display.wwfLabel || n.biome_id || 'Sin bioma',
      Altitud: elevText,
      Naturaleza: display.categoryLabel,
      Vibe: VIBE_LABEL_ES[n.vibe_theme || ''] || n.vibe_theme || '—',
      Coordenadas: coordText,
      Estado: isYellow ? 'Zona Amarilla' : 'Verde (Oficial)'
    };
    if (display.technicalMeta) datosDuros['Código técnico'] = display.technicalMeta;
    if (n.wikidata_id) datosDuros.Wikidata = n.wikidata_id;
    if (n.unesco_id) datosDuros.UNESCO = n.unesco_id;

    const auditSummaryBits: string[] = [];
    if (isYellow) auditSummaryBits.push('Zona Amarilla');
    if (missingPhoto) auditSummaryBits.push('Sin foto');
    if (missingCoords) auditSummaryBits.push('Sin coords');
    if (isIsolated) auditSummaryBits.push('Sin conexión');

    const textosPrimarios = [
      sourceUrl ? { titulo: `Fuente (${license})`, url: sourceUrl } : null,
      n.wikidata_id ? { titulo: `Wikidata ${n.wikidata_id}`, url: `https://www.wikidata.org/wiki/${n.wikidata_id}` } : null,
      n.unesco_id ? { titulo: `UNESCO ${n.unesco_id}` } : null
    ].filter(Boolean);

    return {
      id: n.id,
      slug: n.slug,
      title: n.title_es,
      summary: n.summary_es || '',
      thumbnail,
      wikiUrl: sourceUrl || publicUrl,
      year: n.elevation_m !== null && n.elevation_m !== undefined ? Math.round(n.elevation_m) : 0,
      yearStart: null,
      yearEnd: null,
      epoch: n.biome_id || 'sin-bioma',
      track: n.continent === 'South America' ? 'america' : n.continent === 'Europe' ? 'europa' : 'atlantico',
      phase: isYellow ? 'hito' : deg >= 3 ? 'consecuencia' : 'causa',
      block: n.biome_id || n.country_es || n.continent,
      perspectives: [n.continent, n.country_es, n.biome_id || ''].filter(Boolean),
      coords: [hasCoords ? Number(n.lng) : 0, hasCoords ? Number(n.lat) : 0],
      portName: n.country_es,
      city: n.country_es,
      region: n.continent,
      entityType: mapCategoryToAtlasEntityType(n.category),
      subtype: display.kindLabel,
      wikidataQid: n.wikidata_id,
      imageLicense: license,
      entityHref: publicUrl,
      degree: deg,
      datosDuros,
      textosPrimarios,
      metadata: {
        greenNode: n,
        greenDossier: dossier || null,
        auditFlags: auditSummaryBits,
        sourceUrl,
        license
      }
    };
  });

  const visibleIds = new Set(nodes.map((n) => n.id));
  const adaptedEdges: AtlasEntityEdge[] = edges
    .filter((e) => visibleIds.has(e.source_id) && visibleIds.has(e.target_id))
    .map((e) => {
      const srcNode = nodeById.get(e.source_id);
      const isYellowEdge = e.publish_state === 'amarillo';
      const displayLabel = getGreenEdgeDisplayLabel(e);
      return {
        id: e.id,
        source: e.source_id,
        target: e.target_id,
        label: displayLabel,
        relationLabel: displayLabel,
        conectorMaestro: mapRelationToConectorMaestro(e.relation_type, isYellowEdge),
        subArista: e.relation_type,
        nivelCerteza: isYellowEdge ? 'hipotesis_alternativa' : 'verificado',
        fuente: srcNode?.source_url || (srcNode?.wikidata_id ? `Wikidata ${srcNode.wikidata_id}` : 'Atlas Verde'),
        perspectives: [e.relation_type]
      };
    });

  return {
    cards,
    edges: adaptedEdges,
    nodeById,
    dossierBySlug,
    degreeMap,
    auditByNodeId
  };
}
