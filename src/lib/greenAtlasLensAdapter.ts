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

// 14 biomas terrestres WWF + marino / agua dulce (alineado a lectura editorial en español)
export const WWF_BIOME_LABEL_ES: Record<string, string> = {
  '01': 'Selva tropical húmeda',
  '02': 'Bosque tropical seco',
  '03': 'Bosque tropical de coníferas',
  '04': 'Bosque templado mixto',
  '05': 'Bosque templado de coníferas',
  '06': 'Bosque boreal / taiga',
  '07': 'Sabana y pastizal tropical',
  '08': 'Pradera y estepa templada',
  '09': 'Humedal y pradera inundable',
  '10': 'Pradera y matorral de montaña',
  '11': 'Tundra polar y subantártica',
  '12': 'Bosque y matorral mediterráneo',
  '13': 'Desierto y monte xerófilo',
  '14': 'Manglar costero',
  marine: 'Ecosistema marino',
  freshwater: 'Cuenca de agua dulce'
};

export const GREEN_RELATION_SHORT: Record<string, string> = {
  same_biome: 'Bioma igual',
  geological_twin: 'Gemelo geol.',
  cultural_corridor: 'Corredor',
  expedition_next: 'Próx. parada'
};

export function getWwfBiomeLabelEs(code?: string | null): string | null {
  const raw = String(code || '').trim();
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (low.includes('marine') || low.includes('marino')) return WWF_BIOME_LABEL_ES.marine;
  if (low.includes('freshwater') || low.includes('agua')) return WWF_BIOME_LABEL_ES.freshwater;
  // Detecta códigos tipo WWF-NT0803, NT1008, WWF-08, 08
  const m = raw.match(/(?:WWF[-_]?)?(?:[A-Z]{2})?(\d{2})/i);
  if (m && WWF_BIOME_LABEL_ES[m[1]]) {
    return WWF_BIOME_LABEL_ES[m[1]];
  }
  return null;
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
  iucn_category?: string | null;
  country_es?: string | null;
  biome_id?: string | null;
}): GreenNodeDisplayLabels {
  const cat = String(node.category || 'natural').trim().toLowerCase();
  const categoryLabel = CATEGORY_LABEL_ES[cat] || 'Natural';
  const rawKind = String(node.entity_kind || '').trim().toLowerCase();
  const hasEditorialHook = Boolean(node.editorial_hook_es && String(node.editorial_hook_es).trim());

  // Si es un nodo viejo con DEFAULT 'protected_area' sin editorial_hook_es, distinguir marino/arqueo en tarjeta
  let kindLabel = ENTITY_KIND_LABEL_ES[rawKind] || categoryLabel;
  if (!hasEditorialHook && (!rawKind || rawKind === 'protected_area')) {
    if (cat === 'marine') kindLabel = 'Marino';
    else if (cat === 'archeo') kindLabel = 'Paisaje ancestral';
  }

  const wwfLabel = getWwfBiomeLabelEs(node.wwf_biome_code);
  const hookLabel = hasEditorialHook
    ? String(node.editorial_hook_es).trim()
    : wwfLabel || kindLabel;

  const secondary = wwfLabel && wwfLabel !== hookLabel ? wwfLabel : node.country_es || '';
  const taxonomySubtitle = [kindLabel, secondary].filter(Boolean).join(' · ');

  const technicalMeta = [
    rawKind ? `entity_kind: ${rawKind}` : '',
    node.wwf_biome_code ? String(node.wwf_biome_code).trim() : '',
    node.iucn_category ? `IUCN ${String(node.iucn_category).trim()}` : ''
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

export function buildGreenDossierPublicUrl(
  node: GreenNodeRow,
  dossier?: GreenDossierRow,
  forcePreview = false
): string {
  if (dossier?.dossier_path) {
    return `${GREEN_PUBLIC_ATLAS}${dossier.dossier_path}${forcePreview ? '?preview=amarillo' : ''}`;
  }
  const countrySlug = dossier?.country || slugifyGreen(node.country_es || node.country_en || 'argentina');
  const kind = dossier?.kind || node.kind || 'parque';
  const basePath =
    kind === 'parque'
      ? `/es/parques/${encodeURIComponent(countrySlug)}/${encodeURIComponent(node.slug)}`
      : `/es/regiones/${encodeURIComponent(countrySlug)}/${encodeURIComponent(node.slug)}`;
  return `${GREEN_PUBLIC_ATLAS}${basePath}${forcePreview ? '?preview=amarillo' : ''}`;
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
