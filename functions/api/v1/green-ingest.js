/**
 * functions/api/v1/green-ingest.js
 * Destino secundario aislado: The Green Puzzle Project (tgreenp-db + tgreenp-assets).
 * Fase 5C: Ontología científica 7 entidades x 8 aristas + Doble Capa (WWF estricto + hook público),
 * redactor SMART -> FAST anti-cliché, cascada de medios (hero 16:9 síncrono + magazine-pool 5 fotos en waitUntil).
 * CERO llamadas a DB_BENTO_GRAPH, VECTORIZE_GRAFO, R2_PRIVATE_VAULT o Turso.
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';
import { fetchGeminiWithFallback } from '../../_shared/geminiModels.js';
import { detectStandaloneOrPrimaryUrl, fetchAndExtractArticleFromUrl } from '../../_shared/urlExtractor.js';
import {
  collectGreenMediaCandidates,
  saveHeroToR2,
  saveMagazinePoolToR2
} from '../../_shared/greenMediaCascade.js';
import { persistAndIndexGreenMedia } from '../../_shared/greenMediaRag.js';

const GREEN_PUBLIC_BASE = 'https://green.thegreatpuzzleproject.com';
const VALID_DOSSIER_KINDS = new Set(['parque', 'region', 'bioma']);
const VALID_ENTITY_KINDS = new Set([
  'biogeographic_realm',
  'biome',
  'ecoregion',
  'landform',
  'protected_area',
  'taxon',
  'cultural_landscape'
]);
const VALID_SEMANTIC_RELATIONS = new Set([
  'PERTENECE_A',
  'PROTEGE_ECOREGION',
  'CONTIENE_RELIEVE',
  'HABITA_EN',
  'ECOTONO_CON',
  'ANALOGO_BIOCLIMATICO',
  'CORREDOR_NATURAL',
  'VINCULO_CULTURAL'
]);
const VALID_CATEGORIES = new Set(['natural', 'archeo', 'mixed', 'hard_geo', 'marine']);
const VALID_VIBES = new Set(['forest', 'archeo', 'reef', 'ice', 'savanna']);
const VALID_RELATIONS = new Set(['same_biome', 'geological_twin', 'cultural_corridor', 'expedition_next']);

const WWF_BIOME_DICTIONARY = {
  '01': { biome_id: 'selva-subtropical', hub_es: 'Selvas de Dosel Vivo' },
  '02': { biome_id: 'bosque-seco-tropical', hub_es: 'Bosques Estacionales y Quebrachales' },
  '03': { biome_id: 'bosque-coniferas-tropical', hub_es: 'Pinares de Niebla y Altura' },
  '04': { biome_id: 'bosque-templado-mixto', hub_es: 'Bosques Australes y Templados' },
  '05': { biome_id: 'bosque-templado-coniferas', hub_es: 'Bosques Milenarios de Coníferas' },
  '06': { biome_id: 'bosque-boreal', hub_es: 'Taiga y Bosques Boreales' },
  '07': { biome_id: 'sabana-y-espinal', hub_es: 'Sabanas y Parques Abiertos' },
  '08': { biome_id: 'llanura-templada', hub_es: 'Grandes Llanuras Globales' },
  '09': { biome_id: 'humedales-y-esteros', hub_es: 'Humedales y Esteros Vivos' },
  '10': { biome_id: 'montane-grasslands', hub_es: 'Cumbres y Praderas de Altura' },
  '11': { biome_id: 'tundra-subpolar', hub_es: 'Tundra y Confines Subpolares' },
  '12': { biome_id: 'matorral-mediterraneo', hub_es: 'Matorrales y Costas Mediterráneas' },
  '13': { biome_id: 'xeric-desert-basin', hub_es: 'Tierras Áridas y Salares' },
  '14': { biome_id: 'manglar-costero', hub_es: 'Manglares y Estuarios Costeros' },
  freshwater: { biome_id: 'cuenca-agua-dulce', hub_es: 'Cuencas y Ríos Vivos' },
  cryosphere: { biome_id: 'andes-patagonicos', hub_es: 'Hielos y Glaciares Continentales' },
  marine: { biome_id: 'mar-austral', hub_es: 'Costas y Mares Australes' }
};

const WWF_SEMANTIC_ALIASES = {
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

function resolveWwfBiomeKey(wwfCode) {
  const raw = String(wwfCode || '').trim();
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (WWF_SEMANTIC_ALIASES[low]) return WWF_SEMANTIC_ALIASES[low];
  if (low.includes('marine') || low.includes('marino')) return 'marine';
  if (low.includes('freshwater') || low.includes('agua')) return 'freshwater';
  if (low.includes('cryo') || low.includes('glaciar') || low.includes('ice')) return 'cryosphere';
  const m = raw.match(/(?:WWF[-_]?)?(?:[A-Z]{2})?(\d{2})/i);
  if (m && WWF_BIOME_DICTIONARY[m[1]]) return m[1];
  return null;
}

function resolveWwfBiomeMapping(wwfCode) {
  const key = resolveWwfBiomeKey(wwfCode);
  return key ? { key, ...WWF_BIOME_DICTIONARY[key] } : null;
}

const DRY_ACADEMIC_HOOK_RE =
  /^(pastizal|matorral|desierto|bosque|pradera|estepa)\s+(montano|xer[oó]filo|templado|latifoliado|subtropical)\b/i;

function sanitizeFriendlyHookEs(rawHook, wwfCode) {
  const clean = String(rawHook || '').trim().slice(0, 80);
  const wwfMap = resolveWwfBiomeMapping(wwfCode);
  if (!clean || DRY_ACADEMIC_HOOK_RE.test(clean) || /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(clean)) {
    return wwfMap?.hub_es || clean || null;
  }
  return clean;
}

function applyLatitudeBiomeGuardrail({ country = '', lat = null, biomeId = '', ecoregionId = null, wwfBiomeCode = null }) {
  const cNorm = String(country || '').trim().toLowerCase();
  const isSouthAmerica =
    /argentina|chile|uruguay|paraguay|bolivia|peru|brasil|brazil|ecuador|colombia|venezuela|south america|sudamerica|^ar$/i.test(
      cNorm
    );
  const latNum = lat !== null && lat !== undefined && Number.isFinite(Number(lat)) ? Number(lat) : null;
  if (!isSouthAmerica || latNum === null || latNum <= -36) {
    return { biomeId, ecoregionId, corrected: false, note: null };
  }

  const hasPatagonicBiome = /andes-patagonicos|patagoni/i.test(String(biomeId || ''));
  const hasPatagonicEco = /andes-patagonicos|patagoni/i.test(String(ecoregionId || ''));
  if (!hasPatagonicBiome && !hasPatagonicEco) {
    return { biomeId, ecoregionId, corrected: false, note: null };
  }

  const wwfKey = resolveWwfBiomeKey(wwfBiomeCode);
  let safeBiomeId = biomeId;
  if (hasPatagonicBiome) {
    if (wwfKey === '13') safeBiomeId = 'xeric-desert-basin';
    else if (wwfKey === '10') safeBiomeId = 'montane-grasslands';
    else if (wwfKey === '08') safeBiomeId = 'llanura-templada';
    else if (wwfKey === '02' || wwfKey === '07') safeBiomeId = 'chaco-seco';
    else if (wwfKey && WWF_BIOME_DICTIONARY[wwfKey] && wwfKey !== 'cryosphere') {
      safeBiomeId = WWF_BIOME_DICTIONARY[wwfKey].biome_id;
    } else {
      safeBiomeId = 'montane-grasslands';
    }
  }

  let safeEcoregionId = ecoregionId;
  if (hasPatagonicEco) {
    if (wwfKey === '13') safeEcoregionId = 'monte-llanuras-mesetas';
    else if (wwfKey === '10') safeEcoregionId = 'pastizales-de-altura-chaco-serrano';
    else safeEcoregionId = null;
  }

  const note = `Guardarraíl lat>${-36} (${latNum.toFixed(2)}): corregido "${biomeId}"/"${ecoregionId || 'null'}" -> "${safeBiomeId}"/"${safeEcoregionId || 'null'}" (WWF=${wwfBiomeCode || 'N/D'}).`;
  return { biomeId: safeBiomeId, ecoregionId: safeEcoregionId, corrected: true, note };
}

const CLICHE_PATTERNS = [
  /para[ií]so\s+escondid[oa]/i,
  /joya\s+oculta/i,
  /en\s+el\s+coraz[oó]n\s+de/i,
  /\bm[aá]gic[oa]s?\b/i,
  /\bimperdibles?\b/i,
  /experiencia\s+inolvidable/i,
  /sumerg[ií]te\s+en/i,
  /sin\s+lugar\s+a\s+dudas/i,
  /destino\s+[uú]nico/i
];

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function randomShortId() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function base64ToUint8Array(b64) {
  const clean = String(b64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function extractJsonFromText(raw) {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  try {
    return JSON.parse(trimmed);
  } catch {}
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {}
  }
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first >= 0 && last > first) {
    try {
      return JSON.parse(trimmed.slice(first, last + 1));
    } catch {}
  }
  return null;
}

function countWords(text) {
  const clean = String(text || '').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function capWords(text, maxWords = 3, fallback = '') {
  const parts = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return fallback;
  return parts.slice(0, maxWords).join(' ');
}

function detectCliches(texts) {
  const found = [];
  const joined = texts.filter(Boolean).join('\n');
  for (const rx of CLICHE_PATTERNS) {
    const m = joined.match(rx);
    if (m && m[0]) found.push(m[0]);
  }
  return Array.from(new Set(found));
}

function normalizeRequestedEntityKind(rawKind) {
  const k = String(rawKind || '').trim().toLowerCase();
  if (!k || k === 'auto') return 'auto';
  if (VALID_ENTITY_KINDS.has(k)) return k;
  if (k === 'parque') return 'protected_area';
  if (k === 'bioma') return 'biome';
  if (k === 'region') return 'landform';
  return 'auto';
}

function inferEntityKindFromTitle(title) {
  const t = String(title || '').toLowerCase();
  if (/(parque\s+nacional|reserva\s+natural|monumento\s+natural|santuario|parque\s+provincial)/i.test(t)) {
    return 'protected_area';
  }
  if (/(ecorregi[oó]n|pampa|chaco|monte|espinal|yungas|patagonia|puna|selva\s+paranaense)/i.test(t)) {
    return 'ecoregion';
  }
  if (/(bioma|bosque\s+andino|arrecife|estepa|humedal)/i.test(t)) {
    return 'biome';
  }
  if (/(sierra|sierras|cordillera|meseta|cerro|volc[aá]n|cuenca|valle|glaciar|cataratas|salinas|salar)/i.test(t)) {
    return 'landform';
  }
  if (/(quebrada|ruinas|sitio\s+arqueol|paisaje\s+cultural|petroglifo|estancia)/i.test(t)) {
    return 'cultural_landscape';
  }
  return 'protected_area';
}

function mapEntityKindToDossierKind(entityKind) {
  if (entityKind === 'protected_area') return 'parque';
  if (entityKind === 'biome' || entityKind === 'ecoregion' || entityKind === 'biogeographic_realm') return 'bioma';
  return 'region';
}

function mapEntityKindToCategory(entityKind, rawCat) {
  const c = String(rawCat || '').trim().toLowerCase();
  if (VALID_CATEGORIES.has(c)) return c;
  if (entityKind === 'cultural_landscape') return 'archeo';
  if (entityKind === 'landform') return 'hard_geo';
  return 'natural';
}

function mapSemanticRelationToLegacy(semRel, rawLegacy) {
  const l = String(rawLegacy || '').trim().toLowerCase();
  if (VALID_RELATIONS.has(l)) return l;
  if (semRel === 'ANALOGO_BIOCLIMATICO' || semRel === 'CONTIENE_RELIEVE') return 'geological_twin';
  if (semRel === 'VINCULO_CULTURAL' || semRel === 'CORREDOR_NATURAL') return 'cultural_corridor';
  return 'same_biome';
}

function buildGreenPrompt(cleanText, hints = {}) {
  const allowedBiomes = Array.isArray(hints.allowedBiomes) ? hints.allowedBiomes.filter(Boolean) : [];
  const isAutoKind = !hints.entityKind || hints.entityKind === 'auto';
  const hintLines = [
    hints.country ? `- País sugerido: ${hints.country}` : '',
    isAutoKind
      ? '- Clasificación entity_kind: AUTO — elegí la categoría científica exacta entre: biogeographic_realm | biome | ecoregion | landform | protected_area | taxon | cultural_landscape (JAMÁS etiquetar una sierra/cordillera/ecorregión como protected_area).'
      : `- entity_kind sugerido por el usuario: ${hints.entityKind}`,
    hints.regionHint ? `- Región / contexto: ${hints.regionHint}` : '',
    hints.wikidata_id ? `- Wikidata REAL verificado: ${hints.wikidata_id} (úsalo en dossier y nodo principal)` : '',
    hints.lat !== null && hints.lng !== null
      ? `- Coordenadas REALES verificadas: lat=${hints.lat}, lng=${hints.lng} (úsalas en el nodo principal)`
      : '',
    hints.elevation_m !== null && hints.elevation_m !== undefined
      ? `- Altitud REAL verificada: ${hints.elevation_m} m`
      : '',
    allowedBiomes.length > 0
      ? `- LISTA CERRADA DE biome_id EXISTENTES EN DB_GREEN: ${allowedBiomes.join(', ')}. Regla estricta: elegí el biome_id más fiel según la ecorregión real; PROHIBIDO asignar "andes-patagonicos" a regiones no patagónicas como Sierras Pampeanas, Chaco, Monte, Espinal, Pampa o Cuyo.`
      : ''
  ]
    .filter(Boolean)
    .join('\n');

  return [
    'Eres el editor científico y cartográfico de The Green Puzzle Project (atlas documental con Doble Capa: taxonomía WWF/IUCN estricta + lectura pública clara).',
    'TONO EDITORIAL: documental, sereno, preciso y sobrio, al estilo de una guía de campo naturalista en español rioplatense/neutro limpio. PROHIBIDO copiar párrafos literales del texto fuente.',
    'CLICHÉS ESTRICTAMENTE PROHIBIDOS: jamás uses "paraíso escondido", "joya oculta", "en el corazón de", "mágico", "imperdible", "experiencia inolvidable", "sumergite en", "sin lugar a dudas" ni "destino único".',
    'RIGOR FACTUAL ABSOLUTO: NO inventes superficies (area_km2), años de creación, altitudes, coordenadas, códigos wikidata_id ni especies ausentes del insumo. Si falta un dato, devolvé null.',
    'DOBLE CAPA OBLIGATORIA:',
    '  1) Taxonomía estricta: entity_kind (una de las 7), wwf_biome_code de la lista cerrada oficial WWF (WWF-NT01..14 / WWF-PA.. / marine / freshwater / cryosphere; ej. "WWF-NT0803", "WWF-NT1008", "WWF-NT1311"), ecoregion_id real (en Argentina usar APN/WWF reales: chaco-seco, monte-llanuras-mesetas, pastizales-de-altura-chaco-serrano, yungas, selva-paranaense, esteros-del-ibera, puna, pampa, espinal, estepa-patagonica, bosques-patagonicos), iucn_category (solo para protected_area si consta, sino null), scientific_name (solo para taxon, sino null).',
    '  2) Hook público llano: editorial_hook_es y editorial_hook_en (3 a 5 palabras evocadoras sin clichés ni jerga académica cruda como "Pastizal montano"; usar nombres de hub amigables como "Cumbres y Praderas de Altura", "Grandes Llanuras Globales", "Tierras Áridas y Salares", "Selvas de Dosel Vivo", "Bosques Australes y Templados", "Humedales y Esteros Vivos", "Costas y Mares Australes").',
    'ARISTAS SERIAS (8 MAESTRAS): cada arista DEBE llevar semantic_relation en {PERTENECE_A, PROTEGE_ECOREGION, CONTIENE_RELIEVE, HABITA_EN, ECOTONO_CON, ANALOGO_BIOCLIMATICO, CORREDOR_NATURAL, VINCULO_CULTURAL}, public_hook_es (MÁX. 3 palabras llanas), public_hook_en (MÁX. 3 palabras), evidence_source (fuente breve) y relation_type retrocompatible.',
    '5 CAPAS SUSTANTIVAS: cada una de las 5 claves de dossier.layers debe tener prosa concreta (45-90 palabras basadas en el insumo).',
    '',
    hintLines ? `DATOS VERIFICADOS DEL ORIGEN:\n${hintLines}\n` : '',
    'DEVOLVÉ ÚNICAMENTE UN OBJETO JSON RFC 8259 VÁLIDO CON ESTA ESTRUCTURA EXACTA:',
    '{',
    '  "dossier": {',
    '    "slug": "slug-corto-sin-tildes",',
    '    "country": "argentina | chile | brasil | peru | ...",',
    '    "entity_kind": "biogeographic_realm | biome | ecoregion | landform | protected_area | taxon | cultural_landscape",',
    '    "wwf_biome_code": "WWF-...",',
    '    "editorial_hook_es": "Hook público sobrio de 3-5 palabras",',
    '    "editorial_hook_en": "Plain public hook in English",',
    '    "title_es": "Título editorial en español",',
    '    "title_en": "Editorial title in English",',
    '    "wikidata_id": "Q... o null",',
    '    "biome_id": "slug exacto de la lista cerrada de biome_id según ecorregión real",',
    '    "vibe_theme": "forest | archeo | reef | ice | savanna",',
    '    "summary_md": "Síntesis editorial original de 2-3 párrafos en Markdown sobrio.",',
    '    "facts": { "area_km2": null, "elevation_range_m": null, "established_year": null, "unesco": false },',
    '    "hero": { "eyebrow": "PAÍS · HOOK EDITORIAL", "caption_es": "Bajada breve documental" },',
    '    "layers": {',
    '      "geologia": "Síntesis geológica / relieve (45-90 palabras)",',
    '      "clima_hidrologia": "Clima y cuencas (45-90 palabras)",',
    '      "biodiversidad": "Especies y ecosistemas clave (45-90 palabras)",',
    '      "presencia_humana": "Pueblos, historia o conservación (45-90 palabras)",',
    '      "amenazas_y_futuro": "Presiones ambientales y estado (45-90 palabras)"',
    '    },',
    '    "crossLinks": []',
    '  },',
    '  "nodes": [',
    '    {',
    '      "slug": "slug-del-nodo-principal-igual-al-dossier",',
    '      "entity_kind": "biogeographic_realm | biome | ecoregion | landform | protected_area | taxon | cultural_landscape",',
    '      "wwf_biome_code": "WWF-...",',
    '      "ecoregion_id": "slug-ecorregion o null",',
    '      "iucn_category": "II o null",',
    '      "scientific_name": "Solo si taxon, sino null",',
    '      "editorial_hook_es": "Hook editorial sobrio",',
    '      "editorial_hook_en": "English hook",',
    '      "wikidata_id": "Q... o null",',
    '      "title_es": "Nombre en español",',
    '      "title_en": "Name in English",',
    '      "continent": "South America | North America | Europe | Asia | Africa | Oceania | Antarctica",',
    '      "country_es": "Argentina",',
    '      "country_en": "Argentina",',
    '      "category": "natural | archeo | mixed | hard_geo | marine",',
    '      "biome_id": "slug-bioma",',
    '      "vibe_theme": "forest | archeo | reef | ice | savanna",',
    '      "lat": -31.4 o null,',
    '      "lng": -64.8 o null,',
    '      "elevation_m": 1200 o null,',
    '      "summary_es": "Resumen objetivo en español (<=260 chars)",',
    '      "summary_en": "Objective summary in English (<=260 chars)",',
    '      "flora_fauna_json": ["Especie 1", "Especie 2"]',
    '    }',
    '  ],',
    '  "edges": [',
    '    {',
    '      "source_slug": "slug-origen",',
    '      "target_slug": "slug-destino",',
    '      "semantic_relation": "PERTENECE_A | PROTEGE_ECOREGION | CONTIENE_RELIEVE | HABITA_EN | ECOTONO_CON | ANALOGO_BIOCLIMATICO | CORREDOR_NATURAL | VINCULO_CULTURAL",',
    '      "relation_type": "same_biome | geological_twin | cultural_corridor | expedition_next",',
    '      "public_hook_es": "Máx. 3 palabras",',
    '      "public_hook_en": "Max 3 words",',
    '      "evidence_source": "Fuente breve",',
    '      "weight": 1.0',
    '    }',
    '  ]',
    '}',
    '',
    'Generá entre 2 y 5 nodos clave (el primero siempre el sujeto principal del dossier) y entre 1 y 4 aristas reales entre ellos (sin auto-bucles).',
    '',
    `INSUMO:\n${cleanText}`
  ].join('\n');
}

function parseJsonArraySafe(raw) {
  try {
    const parsed = JSON.parse(String(raw || '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function refreshSingleNodeMedia({ env, db, bucket, slug, force = false }) {
  const [dRow, nRow, existingAssetsRes] = await Promise.all([
    db
      .prepare(
        `SELECT slug, country, kind, entity_kind, wwf_biome_code, biome_id, editorial_hook_es, title_es, wikidata_id, hero_r2_key, magazine_pool_json
         FROM green_dossiers WHERE slug = ?1 LIMIT 1`
      )
      .bind(slug)
      .first(),
    db
      .prepare(
        `SELECT slug, title_es, country_es, entity_kind, wwf_biome_code, biome_id, editorial_hook_es, wikidata_id, lat, lng, hero_image_url, magazine_pool_json
         FROM nodes WHERE slug = ?1 LIMIT 1`
      )
      .bind(slug)
      .first(),
    db
      .prepare(
        `SELECT id, slot, r2_key, source_repo, source_url, author, license, title_or_caption, width, height, aspect_ratio, layout_fit, mime_type, byte_size, vectorized_at
         FROM green_media_assets WHERE slug = ?1`
      )
      .bind(slug)
      .all()
  ]);

  if (!dRow && !nRow) {
    return { ok: false, status: 404, error: 'Nodo/dossier no encontrado en DB_GREEN.' };
  }

  const titleEs = dRow?.title_es || nRow?.title_es || slug;
  const country = slugify(dRow?.country || nRow?.country_es || 'global').slice(0, 16) || 'global';
  const eKind = dRow?.entity_kind || nRow?.entity_kind || 'protected_area';
  const nodeContext = {
    title_es: titleEs,
    editorial_hook_es: dRow?.editorial_hook_es || nRow?.editorial_hook_es || null,
    country,
    entity_kind: eKind,
    wwf_biome_code: dRow?.wwf_biome_code || nRow?.wwf_biome_code || null,
    biome_id: dRow?.biome_id || nRow?.biome_id || null
  };

  const existingRows = existingAssetsRes?.results || [];
  const poolRows = existingRows.filter((r) => r.slot !== 'hero');
  const vectorizedPoolRows = poolRows.filter((r) => Boolean(r.vectorized_at));

  // Candado 1: ya tiene >= 5 fotos de revista respaldadas e indexadas y force !== true
  if (!force && vectorizedPoolRows.length >= 5) {
    const existingPool = parseJsonArraySafe(dRow?.magazine_pool_json || nRow?.magazine_pool_json);
    return {
      ok: true,
      slug,
      skipped: true,
      reason: 'already_backed_up_and_indexed',
      magazine_pool: existingPool.length > 0 ? existingPool : poolRows,
      rag_summary: {
        slug,
        evaluated: poolRows.length,
        skipped_already_indexed: vectorizedPoolRows.length,
        r2_verified_or_saved: 0,
        d1_upserted: 0,
        vector_upserted: 0,
        vector_pending: 0
      }
    };
  }

  // Candado 2: ya hay >= 5 fotos en R2/D1 pero falta indexar en Vectorize (cero re-descarga)
  if (!force && poolRows.length >= 5 && vectorizedPoolRows.length < 5) {
    const ragSummary = await persistAndIndexGreenMedia({
      env,
      slug,
      country,
      nodeContext,
      assets: poolRows,
      force: false
    });
    const existingPool = parseJsonArraySafe(dRow?.magazine_pool_json || nRow?.magazine_pool_json);
    return {
      ok: true,
      slug,
      reindexed_only: true,
      magazine_pool: existingPool.length > 0 ? existingPool : poolRows,
      rag_summary: ragSummary
    };
  }

  // Faltan fotos o force === true: correr cascada multi-repo filtrada por entity_kind
  const qid = dRow?.wikidata_id || nRow?.wikidata_id || null;
  const lat = nRow && (Number(nRow.lat) !== 0 || Number(nRow.lng) !== 0) ? Number(nRow.lat) : null;
  const lng = nRow && (Number(nRow.lat) !== 0 || Number(nRow.lng) !== 0) ? Number(nRow.lng) : null;
  const mediaQuery = `${titleEs} ${nRow?.country_es || country}`.trim();

  const { scored } = await collectGreenMediaCandidates({
    env,
    title: titleEs,
    query: mediaQuery,
    entityKind: eKind,
    wikidataId: qid,
    lat,
    lng
  });

  let updatedHeroKey = dRow?.hero_r2_key || null;
  let updatedHeroUrl = nRow?.hero_image_url || null;
  let updatedHeroCredit = null;
  const assetsToIndex = [];

  if ((!updatedHeroKey || force) && scored.hero) {
    const savedHero = await saveHeroToR2(bucket, scored.hero, { country, slug, kind: eKind });
    if (savedHero?.r2_key) {
      updatedHeroKey = savedHero.r2_key;
      updatedHeroUrl = `/api/green/asset/${savedHero.r2_key}`;
      updatedHeroCredit = [savedHero.author, savedHero.license, savedHero.source_repo].filter(Boolean).join(' · ');
      assetsToIndex.push({
        slot: 'hero',
        r2_key: savedHero.r2_key,
        source_repo: savedHero.source_repo,
        source_url: savedHero.source_url,
        author: savedHero.author,
        license: savedHero.license,
        title_or_caption: scored.hero.title || titleEs,
        width: scored.hero.width,
        height: scored.hero.height,
        aspect_ratio: scored.hero.aspect_ratio,
        layout_fit: 'spread_16_9',
        mime_type: savedHero.content_type,
        byte_size: savedHero.bytes
      });
    }
  }

  // Si force === true, limpiar slots antiguos sobrantes en R2, D1 y Vectorize antes de guardar el nuevo lote
  if (force) {
    const oldVectorIds = poolRows.map((r) => r.vector_id).filter(Boolean);
    if (oldVectorIds.length > 0 && env.VECTORIZE_GREEN_MEDIA?.deleteByIds) {
      try {
        await env.VECTORIZE_GREEN_MEDIA.deleteByIds(oldVectorIds);
      } catch {
        // continuar limpieza aunque Vectorize falle
      }
    }
    if (bucket) {
      try {
        const poolPrefix = `magazine-pool/${country}/${slug}/`;
        const listed = await bucket.list({ prefix: poolPrefix });
        const keysToDelete = (listed?.objects || [])
          .map((o) => String(o.key || ''))
          .filter((k) => /\/0\d\.[^/]+$/.test(k));
        if (keysToDelete.length > 0) {
          await bucket.delete(keysToDelete);
        }
      } catch {
        // no abortar si el listado/borrado R2 falla
      }
    }
    await db.prepare(`DELETE FROM green_media_assets WHERE slug = ?1 AND slot != 'hero'`).bind(slug).run();
  }

  const savedPool =
    scored.magazinePool.length > 0
      ? await saveMagazinePoolToR2(bucket, scored.magazinePool, { country, slug })
      : { saved: [], manifest_key: null };

  savedPool.saved.forEach((ph, idx) => {
    const slotMatch = String(ph.r2_key || '').match(/\/(\d{2})\.[^.]+$/);
    const slot = slotMatch ? slotMatch[1] : String(idx + 1).padStart(2, '0');
    assetsToIndex.push({
      slot,
      r2_key: ph.r2_key,
      source_repo: ph.source_repo,
      source_url: ph.source_url,
      author: ph.author,
      license: ph.license,
      title_or_caption: scored.magazinePool[idx]?.title || titleEs,
      width: ph.width,
      height: ph.height,
      aspect_ratio: ph.aspect_ratio,
      layout_fit: ph.layout_fit,
      mime_type: ph.content_type,
      byte_size: ph.bytes
    });
  });

  const poolJson = JSON.stringify(savedPool.saved);
  await Promise.all([
    db
      .prepare(
        `UPDATE nodes
         SET magazine_pool_json = ?2,
             hero_image_url = COALESCE(?3, hero_image_url),
             image_credit = COALESCE(?4, image_credit),
             updated_at = datetime('now')
         WHERE slug = ?1`
      )
      .bind(slug, poolJson, updatedHeroUrl, updatedHeroCredit)
      .run(),
    db
      .prepare(
        `UPDATE green_dossiers
         SET magazine_pool_json = ?2,
             hero_r2_key = COALESCE(?3, hero_r2_key),
             updated_at = datetime('now')
         WHERE slug = ?1`
      )
      .bind(slug, poolJson, updatedHeroKey)
      .run()
  ]);

  const ragSummary = await persistAndIndexGreenMedia({
    env,
    slug,
    country,
    nodeContext,
    assets: assetsToIndex,
    force
  });

  const statsRes = await db
    .prepare(`SELECT slot, r2_key, vectorized_at FROM green_media_assets WHERE slug = ?1`)
    .bind(slug)
    .all();
  const POOL_SLOTS = new Set(['01', '02', '03', '04', '05']);
  const statRows = statsRes?.results || [];
  const poolStatRows = statRows.filter((r) => POOL_SLOTS.has(String(r.slot || '')));
  const heroStatRow = statRows.find((r) => String(r.slot || '') === 'hero');

  return {
    ok: true,
    slug,
    skipped: false,
    magazine_pool: savedPool.saved,
    manifest_key: savedPool.manifest_key,
    hero_r2_key: updatedHeroKey,
    hero_image_url: updatedHeroUrl,
    total_evaluated: scored.totalEvaluated,
    rag_summary: ragSummary,
    media_rag_stats: {
      r2_count: poolStatRows.length > 0 ? poolStatRows.filter((r) => Boolean(r.r2_key)).length : savedPool.saved.length,
      d1_count: poolStatRows.length,
      rag_count: poolStatRows.filter((r) => Boolean(r.vectorized_at)).length,
      hero_vectorized: Boolean(heroStatRow?.vectorized_at)
    }
  };
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse({ ok: false, error: 'Sesión no autorizada.' }, 401, true);
  }

  const db = env.DB_GREEN;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Binding DB_GREEN no configurado en Cloudflare Pages.' }, 500, true);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Body JSON inválido.' }, 400, true);
  }

  const action = String(body?.action || '').trim().toLowerCase();

  // Acción auxiliar 1: Promover una foto de magazine-pool/ como Hero oficial en R2 y D1
  if (action === 'promote_magazine_hero') {
    const slug = slugify(body?.slug || '');
    const r2Key = String(body?.r2_key || '').trim().replace(/^\/+/, '');
    if (!slug || !r2Key || !r2Key.startsWith('magazine-pool/') || r2Key.includes('..') || r2Key.includes('\\')) {
      return jsonResponse({ ok: false, error: 'Parámetros inválidos (slug y r2_key con prefijo magazine-pool/).' }, 400, true);
    }
    const bucket = env.R2_GREEN_ASSETS;
    if (!bucket) return jsonResponse({ ok: false, error: 'Binding R2_GREEN_ASSETS no configurado.' }, 500, true);

    const srcObj = await bucket.get(r2Key);
    if (!srcObj) return jsonResponse({ ok: false, error: 'Foto no encontrada en magazine-pool.' }, 404, true);

    const [dRow, nRow] = await Promise.all([
      db
        .prepare(
          `SELECT country, kind, entity_kind, wwf_biome_code, biome_id, editorial_hook_es, title_es
           FROM green_dossiers WHERE slug = ?1 LIMIT 1`
        )
        .bind(slug)
        .first(),
      db
        .prepare(
          `SELECT country_es, entity_kind, wwf_biome_code, biome_id, editorial_hook_es, title_es
           FROM nodes WHERE slug = ?1 LIMIT 1`
        )
        .bind(slug)
        .first()
    ]);

    const country = slugify(dRow?.country || nRow?.country_es || 'global').slice(0, 16) || 'global';
    const eKind = dRow?.entity_kind || nRow?.entity_kind || 'protected_area';
    const prefixDir = eKind === 'protected_area' || dRow?.kind === 'parque' ? 'parks' : 'regions';
    const ext = (r2Key.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const newHeroKey = `${prefixDir}/${country}/${slug}/hero.${ext}`;

    const buf = await srcObj.arrayBuffer();
    const contentType = srcObj.httpMetadata?.contentType || 'image/jpeg';
    const meta = srcObj.customMetadata || {};
    const imageCredit = [meta.author, meta.license, meta.source_repo].filter(Boolean).join(' · ') || 'Archivo editorial TGP';

    await bucket.put(newHeroKey, buf, {
      httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' },
      customMetadata: { ...meta, promoted_from: r2Key }
    });

    const heroImageUrl = `/api/green/asset/${newHeroKey}`;
    await Promise.all([
      db
        .prepare(`UPDATE green_dossiers SET hero_r2_key = ?2, updated_at = datetime('now') WHERE slug = ?1`)
        .bind(slug, newHeroKey)
        .run(),
      db
        .prepare(`UPDATE nodes SET hero_image_url = ?2, image_credit = ?3, updated_at = datetime('now') WHERE slug = ?1`)
        .bind(slug, heroImageUrl, imageCredit)
        .run()
    ]);

    const heroRag = await persistAndIndexGreenMedia({
      env,
      slug,
      country,
      nodeContext: {
        title_es: dRow?.title_es || nRow?.title_es || slug,
        editorial_hook_es: dRow?.editorial_hook_es || nRow?.editorial_hook_es || null,
        country,
        entity_kind: eKind,
        wwf_biome_code: dRow?.wwf_biome_code || nRow?.wwf_biome_code || null,
        biome_id: dRow?.biome_id || nRow?.biome_id || null
      },
      assets: [
        {
          slot: 'hero',
          r2_key: newHeroKey,
          source_repo: meta.source_repo || null,
          source_url: meta.source_url || null,
          author: meta.author || null,
          license: meta.license || null,
          title_or_caption: dRow?.title_es || nRow?.title_es || slug,
          width: meta.width ? Number(meta.width) : null,
          height: meta.height ? Number(meta.height) : null,
          aspect_ratio: meta.aspect_ratio ? Number(meta.aspect_ratio) : null,
          layout_fit: meta.layout_fit || 'spread_16_9',
          mime_type: contentType,
          byte_size: buf.byteLength
        }
      ],
      force: false
    });

    return jsonResponse(
      { ok: true, slug, hero_r2_key: newHeroKey, hero_image_url: heroImageUrl, image_credit: imageCredit, rag_summary: heroRag },
      200,
      true
    );
  }

  // Acción auxiliar 1B: Descartar una foto puntual del banco de revista (solo slots '01'..'05', nunca 'hero')
  if (action === 'discard_magazine_slot') {
    const slug = slugify(body?.slug || '');
    const slot = String(body?.slot || '').trim();
    if (!slug || !/^0[1-5]$/.test(slot)) {
      return jsonResponse({ ok: false, error: 'Parámetros inválidos (slug y slot entre 01 y 05).' }, 400, true);
    }

    const bucket = env.R2_GREEN_ASSETS || null;
    const [dRow, nRow, assetRow] = await Promise.all([
      db.prepare(`SELECT country, magazine_pool_json FROM green_dossiers WHERE slug = ?1 LIMIT 1`).bind(slug).first(),
      db.prepare(`SELECT country_es, magazine_pool_json FROM nodes WHERE slug = ?1 LIMIT 1`).bind(slug).first(),
      db
        .prepare(`SELECT r2_key, vector_id FROM green_media_assets WHERE slug = ?1 AND slot = ?2 LIMIT 1`)
        .bind(slug, slot)
        .first()
    ]);

    if (!dRow && !nRow) {
      return jsonResponse({ ok: false, error: 'Nodo/dossier no encontrado en DB_GREEN.' }, 404, true);
    }

    const country = slugify(dRow?.country || nRow?.country_es || 'global').slice(0, 16) || 'global';
    const currentPool = parseJsonArraySafe(dRow?.magazine_pool_json || nRow?.magazine_pool_json);
    const slotRe = new RegExp(`/${slot}\\.[^.]+$`);
    const matchedItem = currentPool.find((item) => slotRe.test(String(item?.r2_key || '')));
    const targetR2Key = String(assetRow?.r2_key || matchedItem?.r2_key || '').trim();

    if (bucket && targetR2Key && targetR2Key.startsWith('magazine-pool/') && !targetR2Key.includes('..')) {
      try {
        await bucket.delete(targetR2Key);
      } catch {
        // continuar limpieza en D1 aunque R2 ya no tenga el objeto
      }
    }

    await db.prepare(`DELETE FROM green_media_assets WHERE slug = ?1 AND slot = ?2`).bind(slug, slot).run();

    if (assetRow?.vector_id && env.VECTORIZE_GREEN_MEDIA?.deleteByIds) {
      try {
        await env.VECTORIZE_GREEN_MEDIA.deleteByIds([String(assetRow.vector_id)]);
      } catch {
        // no bloquear si Vectorize falla
      }
    }

    const nextPool = currentPool.filter((item) => {
      const k = String(item?.r2_key || '');
      if (targetR2Key && k === targetR2Key) return false;
      if (slotRe.test(k)) return false;
      return true;
    });
    const nextPoolJson = JSON.stringify(nextPool);

    await Promise.all([
      db
        .prepare(`UPDATE nodes SET magazine_pool_json = ?2, updated_at = datetime('now') WHERE slug = ?1`)
        .bind(slug, nextPoolJson)
        .run(),
      db
        .prepare(`UPDATE green_dossiers SET magazine_pool_json = ?2, updated_at = datetime('now') WHERE slug = ?1`)
        .bind(slug, nextPoolJson)
        .run()
    ]);

    if (bucket) {
      const manifestKey = `magazine-pool/${country}/${slug}/manifest.json`;
      await bucket.put(
        manifestKey,
        JSON.stringify(
          {
            country,
            slug,
            generated_at: new Date().toISOString(),
            count: nextPool.length,
            items: nextPool
          },
          null,
          2
        ),
        {
          httpMetadata: {
            contentType: 'application/json; charset=utf-8',
            cacheControl: 'public, max-age=3600'
          }
        }
      );
    }

    const statsRes = await db
      .prepare(`SELECT slot, r2_key, vectorized_at FROM green_media_assets WHERE slug = ?1`)
      .bind(slug)
      .all();
    const POOL_SLOTS = new Set(['01', '02', '03', '04', '05']);
    const statRows = statsRes?.results || [];
    const poolStatRows = statRows.filter((r) => POOL_SLOTS.has(String(r.slot || '')));
    const heroStatRow = statRows.find((r) => String(r.slot || '') === 'hero');

    return jsonResponse(
      {
        ok: true,
        slug,
        discarded_slot: slot,
        magazine_pool: nextPool,
        media_rag_stats: {
          r2_count: poolStatRows.length > 0 ? poolStatRows.filter((r) => Boolean(r.r2_key)).length : nextPool.length,
          d1_count: poolStatRows.length,
          rag_count: poolStatRows.filter((r) => Boolean(r.vectorized_at)).length,
          hero_vectorized: Boolean(heroStatRow?.vectorized_at)
        }
      },
      200,
      true
    );
  }

  // Acción auxiliar 2: Re-correr solo la cascada de fotos de revista (refresh_media) con candado idempotente
  if (action === 'refresh_media') {
    const slug = slugify(body?.slug || '');
    if (!slug) return jsonResponse({ ok: false, error: 'Falta slug para refresh_media.' }, 400, true);
    const bucket = env.R2_GREEN_ASSETS;
    if (!bucket) return jsonResponse({ ok: false, error: 'Binding R2_GREEN_ASSETS no configurado.' }, 500, true);

    const force = Boolean(body?.force);
    const result = await refreshSingleNodeMedia({ env, db, bucket, slug, force });
    return jsonResponse(result, result.status || 200, true);
  }

  // Acción auxiliar 3: Pasada por región en lotes chicos (refresh_region_media)
  if (action === 'refresh_region_media') {
    const bucket = env.R2_GREEN_ASSETS;
    if (!bucket) return jsonResponse({ ok: false, error: 'Binding R2_GREEN_ASSETS no configurado.' }, 500, true);

    const country = String(body?.country || '').trim();
    const biomeId = String(body?.biome_id || '').trim();
    const wwfCode = String(body?.wwf_biome_code || '').trim();
    const rawSlugs = Array.isArray(body?.slugs) ? body.slugs.map((s) => slugify(s)).filter(Boolean) : [];
    const limit = Math.min(8, Math.max(1, Number(body?.limit || 5) || 5));
    const force = Boolean(body?.force);

    const where = [];
    const binds = [];
    if (country) {
      binds.push(country.toLowerCase());
      where.push(`(LOWER(n.country_es) = ?${binds.length} OR LOWER(n.country_en) = ?${binds.length})`);
    }
    if (biomeId) {
      binds.push(biomeId);
      where.push(`n.biome_id = ?${binds.length}`);
    }
    if (wwfCode) {
      binds.push(wwfCode);
      where.push(`n.wwf_biome_code = ?${binds.length}`);
    }
    if (rawSlugs.length > 0) {
      const ph = rawSlugs.map((s) => {
        binds.push(s);
        return `?${binds.length}`;
      });
      where.push(`n.slug IN (${ph.join(',')})`);
    }
    if (!force) {
      where.push(
        `(SELECT COUNT(*) FROM green_media_assets gma WHERE gma.slug = n.slug AND gma.slot != 'hero' AND gma.vectorized_at IS NOT NULL) < 5`
      );
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [countRes, batchRes] = await Promise.all([
      db.prepare(`SELECT COUNT(*) AS total FROM nodes n ${whereSql}`).bind(...binds).first(),
      db
        .prepare(`SELECT n.slug FROM nodes n ${whereSql} ORDER BY n.updated_at ASC LIMIT ?${binds.length + 1}`)
        .bind(...binds, limit)
        .all()
    ]);

    const totalPendingBefore = Number(countRes?.total || 0);
    const targetSlugs = (batchRes?.results || []).map((r) => String(r.slug)).filter(Boolean);

    const stats = {
      ok: true,
      processed: 0,
      skipped_already_indexed: 0,
      r2_saved: 0,
      d1_upserted: 0,
      vector_upserted: 0,
      vector_pending: 0,
      remaining_in_filter: Math.max(0, totalPendingBefore - targetSlugs.length),
      items: []
    };

    // Concurrencia 2 para cuidar tiempo de Worker
    for (let i = 0; i < targetSlugs.length; i += 2) {
      const slice = targetSlugs.slice(i, i + 2);
      const settled = await Promise.allSettled(
        slice.map((sl) => refreshSingleNodeMedia({ env, db, bucket, slug: sl, force }))
      );
      for (const r of settled) {
        if (r.status === 'fulfilled' && r.value?.ok) {
          const v = r.value;
          const rag = v.rag_summary || {};
          stats.processed++;
          if (v.skipped) stats.skipped_already_indexed++;
          stats.r2_saved += Number(rag.r2_verified_or_saved || 0);
          stats.d1_upserted += Number(rag.d1_upserted || 0);
          stats.vector_upserted += Number(rag.vector_upserted || 0);
          stats.vector_pending += Number(rag.vector_pending || 0);
          stats.items.push({ slug: v.slug, skipped: Boolean(v.skipped), rag_summary: rag });
        }
      }
    }

    return jsonResponse(stats, 200, true);
  }

  const rawInput = String(body?.rawText || '').trim();
  const captures = Array.isArray(body?.captures) ? body.captures.slice(0, 10) : [];
  if (!rawInput && captures.length === 0) {
    return jsonResponse({ ok: false, semaforo: 'rojo', error: 'Pegá una URL, texto o adjuntá imágenes.' }, 400, true);
  }

  // Paso 1: Si contiene URL, extraer contenido real (MediaWiki fast-path + Wikidata + Wikipedia fallback)
  let effectiveText = rawInput;
  let sourceUrl = null;
  let license = 'CC BY-SA 4.0';
  let mwWikidataId = null;
  let mwLat = null;
  let mwLng = null;
  let mwElevationM = null;
  let isStub = false;
  let readSummary = null;

  const detectedUrlObj = captures.length === 0 ? detectStandaloneOrPrimaryUrl(rawInput) : null;
  if (detectedUrlObj) {
    const fetched = await fetchAndExtractArticleFromUrl(detectedUrlObj.url);
    if (!fetched.ok) {
      return jsonResponse(
        {
          ok: false,
          semaforo: 'rojo',
          error: `No pude leer el contenido de ${fetched.domain} (${fetched.reason}). No se guardó nada. Copiá y pegá el texto.`
        },
        422,
        true
      );
    }
    sourceUrl = fetched.source_url || detectedUrlObj.url;
    license = fetched.license || 'Editorial / Referencia';
    mwWikidataId = fetched.wikidata_id || null;
    mwLat = fetched.lat ?? null;
    mwLng = fetched.lng ?? null;
    mwElevationM = fetched.elevation_m ?? null;
    isStub = Boolean(fetched.isStub);
    effectiveText = detectedUrlObj.userNote
      ? `${detectedUrlObj.userNote}\n\n${fetched.extractedText}`
      : fetched.extractedText;
    readSummary = `Leídos ${Number(fetched.charsRead || 0).toLocaleString('es-AR')} caracteres de ${fetched.domain}`;
  }

  // Paso 2: Lista cerrada de biome_id en DB_GREEN + Llamada a Gemini SMART (fallback automático a FAST)
  let allowedBiomes = [];
  try {
    const bRes = await db
      .prepare(`SELECT DISTINCT biome_id FROM nodes WHERE biome_id IS NOT NULL AND trim(biome_id) != '' ORDER BY biome_id ASC`)
      .all();
    allowedBiomes = (bRes?.results || []).map((r) => String(r.biome_id || '').trim()).filter(Boolean);
  } catch {
    allowedBiomes = [];
  }

  const requestedEntityKind = normalizeRequestedEntityKind(body?.entity_kind || body?.kind);
  const prompt = buildGreenPrompt(effectiveText, {
    country: body?.country ? String(body.country).trim().toLowerCase() : '',
    entityKind: requestedEntityKind,
    regionHint: body?.regionHint ? String(body.regionHint).trim() : '',
    wikidata_id: mwWikidataId,
    lat: mwLat,
    lng: mwLng,
    elevation_m: mwElevationM,
    allowedBiomes
  });

  const parts = [{ text: prompt }];
  for (const cap of captures) {
    const cleanB64 = String(cap?.dataBase64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
    if (cleanB64) {
      parts.push({ inlineData: { mimeType: cap?.mimeType || 'image/webp', data: cleanB64 } });
    }
  }

  let parsed = null;
  let modelUsed = '';
  try {
    const out = await fetchGeminiWithFallback(
      env,
      'SMART',
      { contents: [{ role: 'user', parts }] },
      { maxOutputTokens: 8192, responseMimeType: 'application/json' }
    );
    modelUsed = out.modelUsed;
    const textOut = out.data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    parsed = extractJsonFromText(textOut);
  } catch (err) {
    return jsonResponse(
      { ok: false, semaforo: 'rojo', error: `Error al procesar el contenido: ${err?.message || 'fallo IA'}` },
      502,
      true
    );
  }

  if (!parsed || typeof parsed !== 'object') {
    return jsonResponse({ ok: false, semaforo: 'rojo', error: 'No se pudo estructurar el dossier en JSON válido.' }, 502, true);
  }

  // Paso 3: Normalización determinista 7x8 + anti-alucinación QID
  const literalQids = new Set(
    (String(effectiveText || '').match(/\bQ[0-9]+\b/gi) || []).map((q) => q.toUpperCase())
  );
  if (mwWikidataId) literalQids.add(mwWikidataId.toUpperCase());

  const cleanQid = (val) => {
    const q = String(val || '').trim().toUpperCase();
    return q && /^Q[0-9]+$/.test(q) && literalQids.has(q) ? q : null;
  };

  const rawDossier = parsed.dossier && typeof parsed.dossier === 'object' ? parsed.dossier : {};
  const rawNodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
  const rawEdges = Array.isArray(parsed.edges) ? parsed.edges : [];

  const titleEs = String(rawDossier.title_es || rawNodes[0]?.title_es || 'Dossier sin título').trim();
  const titleEn = String(rawDossier.title_en || rawNodes[0]?.title_en || titleEs).trim();
  const dossierSlug = slugify(rawDossier.slug || rawNodes[0]?.slug || titleEs) || `green-${randomShortId()}`;
  const country = slugify(body?.country || rawDossier.country || rawNodes[0]?.country_es || 'global').slice(0, 16) || 'global';

  const aiEntityKindRaw = String(rawDossier.entity_kind || rawNodes[0]?.entity_kind || '').trim().toLowerCase();
  const primaryEntityKind =
    requestedEntityKind !== 'auto'
      ? requestedEntityKind
      : VALID_ENTITY_KINDS.has(aiEntityKindRaw)
        ? aiEntityKindRaw
        : inferEntityKindFromTitle(titleEs);

  const legacyKindRaw = String(rawDossier.kind || '').trim().toLowerCase();
  const dossierKind = VALID_DOSSIER_KINDS.has(legacyKindRaw)
    ? legacyKindRaw
    : mapEntityKindToDossierKind(primaryEntityKind);

  const wwfBiomeCode = String(rawDossier.wwf_biome_code || rawNodes[0]?.wwf_biome_code || '').trim().slice(0, 48) || null;
  const deterministicBiome = resolveWwfBiomeMapping(wwfBiomeCode);
  const rawBiomeId = deterministicBiome?.biome_id || slugify(rawDossier.biome_id || rawNodes[0]?.biome_id || 'ecosistema-general') || 'ecosistema-general';
  const primaryLat =
    rawNodes[0]?.lat !== null && rawNodes[0]?.lat !== undefined && Number.isFinite(Number(rawNodes[0]?.lat))
      ? Number(rawNodes[0].lat)
      : mwLat;
  const primaryGuard = applyLatitudeBiomeGuardrail({
    country,
    lat: primaryLat,
    biomeId: rawBiomeId,
    ecoregionId: slugify(rawNodes[0]?.ecoregion_id || '') || null,
    wwfBiomeCode
  });
  const biomeId = primaryGuard.biomeId;
  const guardrailNotes = primaryGuard.corrected && primaryGuard.note ? [primaryGuard.note] : [];
  if (primaryGuard.corrected) {
    console.log('[green-ingest guardrail]', primaryGuard.note);
  }
  const editorialHookEs = sanitizeFriendlyHookEs(rawDossier.editorial_hook_es || rawNodes[0]?.editorial_hook_es, wwfBiomeCode);
  const editorialHookEn = String(rawDossier.editorial_hook_en || rawNodes[0]?.editorial_hook_en || editorialHookEs || '').trim().slice(0, 80) || null;
  const vibeRaw = String(rawDossier.vibe_theme || rawNodes[0]?.vibe_theme || 'forest').trim().toLowerCase();
  const vibeTheme = VALID_VIBES.has(vibeRaw) ? vibeRaw : 'forest';
  const dossierQid = cleanQid(rawDossier.wikidata_id) || mwWikidataId || null;
  const summaryMd = String(rawDossier.summary_md || rawNodes[0]?.summary_es || titleEs).trim();

  // Normalizar nodos con columnas 0016
  const normNodes = [];
  const seenSlugs = new Set();
  const baseNodesInput =
    rawNodes.length > 0
      ? rawNodes
      : [
          {
            slug: dossierSlug,
            entity_kind: primaryEntityKind,
            wwf_biome_code: wwfBiomeCode,
            editorial_hook_es: editorialHookEs,
            editorial_hook_en: editorialHookEn,
            wikidata_id: dossierQid,
            title_es: titleEs,
            title_en: titleEn,
            continent: 'South America',
            country_es: country.toUpperCase(),
            country_en: country.toUpperCase(),
            category: mapEntityKindToCategory(primaryEntityKind, 'natural'),
            biome_id: biomeId,
            vibe_theme: vibeTheme,
            lat: mwLat,
            lng: mwLng,
            summary_es: summaryMd.slice(0, 260),
            summary_en: summaryMd.slice(0, 260)
          }
        ];

  for (let idx = 0; idx < baseNodesInput.length; idx++) {
    const n = baseNodesInput[idx] || {};
    const nTitleEs = String(n.title_es || n.title || '').trim();
    if (!nTitleEs) continue;
    const nSlug = idx === 0 ? dossierSlug : slugify(n.slug || nTitleEs);
    if (!nSlug || seenSlugs.has(nSlug)) continue;
    seenSlugs.add(nSlug);

    const nEntityRaw = String(n.entity_kind || '').trim().toLowerCase();
    const nEntityKind =
      idx === 0
        ? primaryEntityKind
        : VALID_ENTITY_KINDS.has(nEntityRaw)
          ? nEntityRaw
          : inferEntityKindFromTitle(nTitleEs);
    const nVibeRaw = String(n.vibe_theme || vibeTheme).trim().toLowerCase();
    const latNum = n.lat !== null && n.lat !== undefined && Number.isFinite(Number(n.lat)) ? Number(n.lat) : idx === 0 ? mwLat : null;
    const lngNum = n.lng !== null && n.lng !== undefined && Number.isFinite(Number(n.lng)) ? Number(n.lng) : idx === 0 ? mwLng : null;
    const hasCoords = latNum !== null && lngNum !== null && !(latNum === 0 && lngNum === 0);

    const nWwfCode = String(n.wwf_biome_code || wwfBiomeCode || '').trim().slice(0, 48) || null;
    const nDetBiome = resolveWwfBiomeMapping(nWwfCode);
    const nRawBiome = nDetBiome?.biome_id || slugify(n.biome_id || biomeId) || biomeId;
    const nGuard = applyLatitudeBiomeGuardrail({
      country: n.country_es || country,
      lat: hasCoords ? latNum : primaryLat,
      biomeId: nRawBiome,
      ecoregionId: slugify(n.ecoregion_id || '') || null,
      wwfBiomeCode: nWwfCode
    });
    if (nGuard.corrected && nGuard.note) {
      guardrailNotes.push(nGuard.note);
      console.log('[green-ingest guardrail node]', nSlug, nGuard.note);
    }

    normNodes.push({
      slug: nSlug,
      entity_kind: nEntityKind,
      wwf_biome_code: nWwfCode,
      ecoregion_id: nGuard.ecoregionId,
      iucn_category: nEntityKind === 'protected_area' && n.iucn_category ? String(n.iucn_category).trim().slice(0, 12) : null,
      scientific_name: nEntityKind === 'taxon' && n.scientific_name ? String(n.scientific_name).trim().slice(0, 120) : null,
      editorial_hook_es: sanitizeFriendlyHookEs(n.editorial_hook_es || editorialHookEs, nWwfCode),
      editorial_hook_en: String(n.editorial_hook_en || editorialHookEn || n.editorial_hook_es || '').trim().slice(0, 80) || null,
      wikidata_id: cleanQid(n.wikidata_id) || (idx === 0 ? dossierQid : null),
      title_es: nTitleEs,
      title_en: String(n.title_en || nTitleEs).trim(),
      continent: String(n.continent || 'South America').trim(),
      country_es: String(n.country_es || country.toUpperCase()).trim(),
      country_en: String(n.country_en || n.country_es || country.toUpperCase()).trim(),
      category: mapEntityKindToCategory(nEntityKind, n.category),
      biome_id: nGuard.biomeId,
      vibe_theme: VALID_VIBES.has(nVibeRaw) ? nVibeRaw : vibeTheme,
      lat: hasCoords ? latNum : 0,
      lng: hasCoords ? lngNum : 0,
      hasCoords,
      elevation_m: Number.isFinite(Number(n.elevation_m))
        ? Math.round(Number(n.elevation_m))
        : idx === 0 && mwElevationM !== null
          ? mwElevationM
          : null,
      summary_es: String(n.summary_es || summaryMd).trim().slice(0, 400),
      summary_en: String(n.summary_en || n.summary_es || summaryMd).trim().slice(0, 400),
      flora_fauna_json: JSON.stringify(Array.isArray(n.flora_fauna_json) ? n.flora_fauna_json : [])
    });
  }

  // Normalizar aristas 8 maestras + retrocompatibilidad
  const normEdges = [];
  for (const e of rawEdges) {
    if (!e || typeof e !== 'object') continue;
    const sSlug = slugify(e.source_slug || '');
    const tSlug = slugify(e.target_slug || '');
    if (!sSlug || !tSlug || sSlug === tSlug) continue;
    const semRaw = String(e.semantic_relation || '').trim().toUpperCase();
    const semanticRelation = VALID_SEMANTIC_RELATIONS.has(semRaw) ? semRaw : 'PERTENECE_A';
    const legacyRel = mapSemanticRelationToLegacy(semanticRelation, e.relation_type);
    const hookEs = capWords(e.public_hook_es || e.label_es, 3, 'Vínculo ecológico');
    const hookEn = capWords(e.public_hook_en || e.label_en || hookEs, 3, 'Ecological link');
    normEdges.push({
      source_slug: sSlug,
      target_slug: tSlug,
      semantic_relation: semanticRelation,
      relation_type: legacyRel,
      label_es: hookEs,
      label_en: hookEn,
      public_hook_es: hookEs,
      public_hook_en: hookEn,
      evidence_source: String(e.evidence_source || sourceUrl || 'Atlas Verde').trim().slice(0, 220),
      weight: Number.isFinite(Number(e.weight)) ? Math.max(0.1, Math.min(10, Number(e.weight))) : 1.0
    });
  }

  const primaryNode = normNodes[0] || null;

  // Paso 3B: Cascada de medios automática (captures del usuario vs greenMediaCascade.js)
  let heroR2Key = null;
  let heroImageUrl = null;
  let heroCredit = null;
  const galleryKeys = [];
  const prefixDir = primaryEntityKind === 'protected_area' || dossierKind === 'parque' ? 'parks' : 'regions';

  if (captures.length > 0 && env.R2_GREEN_ASSETS) {
    for (let i = 0; i < captures.length; i++) {
      try {
        const bytes = base64ToUint8Array(captures[i]?.dataBase64 || '');
        if (!bytes.byteLength) continue;
        const filename = i === 0 ? 'hero.webp' : `gallery-${String(i + 1).padStart(2, '0')}.webp`;
        const key = `${prefixDir}/${country}/${dossierSlug}/${filename}`;
        await env.R2_GREEN_ASSETS.put(key, bytes, {
          httpMetadata: {
            contentType: captures[i]?.mimeType || 'image/webp',
            cacheControl: 'public, max-age=31536000, immutable'
          }
        });
        if (i === 0) {
          heroR2Key = key;
          heroImageUrl = `/api/green/asset/${key}`;
          heroCredit = 'Archivo editorial TGP';
        } else {
          galleryKeys.push(key);
        }
      } catch {}
    }
  }

  // Consultar cascada multi-repo (para hero si 0 captures, y SIEMPRE para magazine-pool de 5 fotos en waitUntil)
  let scoredCascade = { hero: null, magazinePool: [] };
  if (env.R2_GREEN_ASSETS) {
    try {
      const mediaQuery = `${titleEs} ${primaryNode?.country_es || country}`.trim();
      const collected = await collectGreenMediaCandidates({
        env,
        title: titleEs,
        query: mediaQuery,
        entityKind: dossierEntityKind,
        wikidataId: dossierQid,
        lat: primaryNode?.hasCoords ? primaryNode.lat : null,
        lng: primaryNode?.hasCoords ? primaryNode.lng : null
      });
      scoredCascade = collected.scored;

      // Si el usuario no subió fotos, bajar la hero 16:9 síncronamente ANTES del INSERT
      if (!heroR2Key && scoredCascade.hero) {
        const savedHero = await saveHeroToR2(env.R2_GREEN_ASSETS, scoredCascade.hero, {
          country,
          slug: dossierSlug,
          kind: primaryEntityKind
        });
        if (savedHero?.r2_key) {
          heroR2Key = savedHero.r2_key;
          heroImageUrl = `/api/green/asset/${savedHero.r2_key}`;
          heroCredit = [savedHero.author, savedHero.license, savedHero.source_repo].filter(Boolean).join(' · ');
        }
      }
    } catch {}
  }

  // Paso 4: Validador editorial determinista + Semáforo binario ('verde' | 'amarillo')
  const yellowReasons = [];
  if (!primaryNode || !primaryNode.hasCoords) {
    yellowReasons.push('Faltan coordenadas reales (lat/lng) en el nodo principal');
  } else {
    const { lat, lng } = primaryNode;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      yellowReasons.push(`Coordenadas fuera de rango global (lat=${lat}, lng=${lng})`);
    } else if (country === 'argentina' || country === 'ar') {
      if (lat < -56 || lat > -21 || lng < -74 || lng > -53) {
        yellowReasons.push(`Coordenadas fuera de caja geográfica de Argentina (lat=${lat}, lng=${lng})`);
      }
    }
  }
  if (isStub) yellowReasons.push('El artículo origen está marcado como esquema/esbozo (stub)');
  if (normEdges.length === 0) yellowReasons.push('No se detectaron vínculos válidos entre entidades');
  if (!heroR2Key) yellowReasons.push('Sin imagen principal cargada en R2 (hero_r2_key)');

  if (allowedBiomes.length > 0 && !allowedBiomes.includes(biomeId)) {
    yellowReasons.push(`biome_id "${biomeId}" fuera de la lista cerrada de DB_GREEN`);
  }

  const layersObj = rawDossier.layers && typeof rawDossier.layers === 'object' ? rawDossier.layers : {};
  const clicheHits = detectCliches([
    summaryMd,
    editorialHookEs,
    rawDossier?.hero?.caption_es,
    layersObj.geologia,
    layersObj.clima_hidrologia,
    layersObj.biodiversidad,
    layersObj.presencia_humana,
    layersObj.amenazas_y_futuro,
    ...normNodes.map((n) => n.summary_es)
  ]);
  if (clicheHits.length > 0) {
    yellowReasons.push(`Cliché turístico detectado: ${clicheHits.join(', ')}`);
  }

  const requiredLayers = ['geologia', 'clima_hidrologia', 'biodiversidad', 'presencia_humana', 'amenazas_y_futuro'];
  const shortLayers = requiredLayers.filter((k) => countWords(layersObj[k]) < 40);
  if (shortLayers.length > 0) {
    yellowReasons.push(`dossier_incompleto: capas con < 40 palabras (${shortLayers.join(', ')})`);
  }

  const semaforo = yellowReasons.length === 0 ? 'verde' : 'amarillo';
  const authorizedAt = semaforo === 'verde' ? new Date().toISOString() : null;

  // Paso 5: Escritura directa en DB_GREEN con todas las columnas 0016
  const idBySlug = new Map();
  let nodesAdded = 0;

  for (let idx = 0; idx < normNodes.length; idx++) {
    const n = normNodes[idx];
    const nHeroUrl = idx === 0 ? heroImageUrl : null;
    const nImageCredit = idx === 0 ? heroCredit : null;

    let existing = null;
    if (n.wikidata_id) {
      existing = await db
        .prepare(`SELECT id, slug, publish_state FROM nodes WHERE wikidata_id = ?1 LIMIT 1`)
        .bind(n.wikidata_id)
        .first();
    }
    if (!existing) {
      existing = await db
        .prepare(`SELECT id, slug, publish_state FROM nodes WHERE slug = ?1 LIMIT 1`)
        .bind(n.slug)
        .first();
    }

    if (existing) {
      idBySlug.set(n.slug, existing.id);
      await db
        .prepare(
          `UPDATE nodes
           SET wikidata_id = COALESCE(wikidata_id, ?2),
               summary_es = COALESCE(NULLIF(TRIM(summary_es), ''), ?3),
               summary_en = COALESCE(NULLIF(TRIM(summary_en), ''), ?4),
               elevation_m = COALESCE(elevation_m, ?5),
               hero_image_url = COALESCE(?6, hero_image_url),
               image_credit = COALESCE(?7, image_credit),
               entity_kind = COALESCE(?8, entity_kind),
               wwf_biome_code = COALESCE(?9, wwf_biome_code),
               ecoregion_id = COALESCE(?10, ecoregion_id),
               iucn_category = COALESCE(?11, iucn_category),
               scientific_name = COALESCE(?12, scientific_name),
               editorial_hook_es = COALESCE(?13, editorial_hook_es),
               editorial_hook_en = COALESCE(?14, editorial_hook_en),
               biome_id = COALESCE(?15, biome_id),
               publish_state = CASE WHEN publish_state = 'verde' THEN 'verde' ELSE ?16 END,
               updated_at = datetime('now')
           WHERE id = ?1`
        )
        .bind(
          existing.id,
          n.wikidata_id,
          n.summary_es,
          n.summary_en,
          n.elevation_m,
          nHeroUrl,
          nImageCredit,
          n.entity_kind,
          n.wwf_biome_code,
          n.ecoregion_id,
          n.iucn_category,
          n.scientific_name,
          n.editorial_hook_es,
          n.editorial_hook_en,
          n.biome_id,
          semaforo
        )
        .run();
    } else {
      const nodeId = `gnode-${n.slug}-${randomShortId()}`.slice(0, 80);
      await db
        .prepare(
          `INSERT INTO nodes (
             id, slug, wikidata_id, title_es, title_en, continent, country_es, country_en,
             category, biome_id, vibe_theme, lat, lng, elevation_m,
             summary_es, summary_en, flora_fauna_json, hero_image_url, image_credit,
             entity_kind, wwf_biome_code, ecoregion_id, iucn_category, scientific_name,
             editorial_hook_es, editorial_hook_en, publish_state
           ) VALUES (
             ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8,
             ?9, ?10, ?11, ?12, ?13, ?14,
             ?15, ?16, ?17, ?18, ?19,
             ?20, ?21, ?22, ?23, ?24,
             ?25, ?26, ?27
           )`
        )
        .bind(
          nodeId,
          n.slug,
          n.wikidata_id,
          n.title_es,
          n.title_en,
          n.continent,
          n.country_es,
          n.country_en,
          n.category,
          n.biome_id,
          n.vibe_theme,
          n.lat,
          n.lng,
          n.elevation_m,
          n.summary_es,
          n.summary_en,
          n.flora_fauna_json,
          nHeroUrl,
          nImageCredit,
          n.entity_kind,
          n.wwf_biome_code,
          n.ecoregion_id,
          n.iucn_category,
          n.scientific_name,
          n.editorial_hook_es,
          n.editorial_hook_en,
          semaforo
        )
        .run();
      idBySlug.set(n.slug, nodeId);
      nodesAdded++;
    }
  }

  let edgesAdded = 0;
  for (const e of normEdges) {
    const sId = idBySlug.get(e.source_slug);
    const tId = idBySlug.get(e.target_slug);
    if (!sId || !tId || sId === tId) continue;

    const existingEdge = await db
      .prepare(
        `SELECT id FROM edges WHERE source_id = ?1 AND target_id = ?2 AND relation_type = ?3 LIMIT 1`
      )
      .bind(sId, tId, e.relation_type)
      .first();

    if (!existingEdge) {
      const edgeId = `gedge-${randomShortId()}-${Date.now().toString(36)}`;
      await db
        .prepare(
          `INSERT INTO edges (
             id, source_id, target_id, relation_type, label_es, label_en, weight,
             semantic_relation, public_hook_es, public_hook_en, evidence_source, publish_state
           ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`
        )
        .bind(
          edgeId,
          sId,
          tId,
          e.relation_type,
          e.label_es,
          e.label_en,
          e.weight,
          e.semantic_relation,
          e.public_hook_es,
          e.public_hook_en,
          e.evidence_source,
          semaforo
        )
        .run();
      edgesAdded++;
    }
  }

  const dossierId = `gdos-${dossierSlug}-${randomShortId()}`.slice(0, 80);
  const normalizedDossierObj = {
    facts: rawDossier.facts || {},
    hero: rawDossier.hero || {},
    layers: rawDossier.layers || {},
    crossLinks: Array.isArray(rawDossier.crossLinks) ? rawDossier.crossLinks : [],
    entity_kind: primaryEntityKind,
    wwf_biome_code: wwfBiomeCode,
    editorial_hook_es: editorialHookEs
  };

  await db
    .prepare(
      `INSERT INTO green_dossiers (
         id, slug, country, kind, title_es, title_en, wikidata_id, biome_id, vibe_theme,
         summary_md, dossier_json, hero_r2_key, gallery_json, source_url, license,
         publish_state, yellow_reasons_json, updated_at, authorized_at,
         entity_kind, wwf_biome_code, editorial_hook_es
       ) VALUES (
         ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
         ?10, ?11, ?12, ?13, ?14, ?15,
         ?16, ?17, datetime('now'), ?18,
         ?19, ?20, ?21
       )
       ON CONFLICT(slug) DO UPDATE SET
         country = excluded.country,
         kind = excluded.kind,
         title_es = excluded.title_es,
         title_en = excluded.title_en,
         wikidata_id = COALESCE(excluded.wikidata_id, green_dossiers.wikidata_id),
         biome_id = excluded.biome_id,
         vibe_theme = excluded.vibe_theme,
         summary_md = excluded.summary_md,
         dossier_json = excluded.dossier_json,
         hero_r2_key = COALESCE(excluded.hero_r2_key, green_dossiers.hero_r2_key),
         gallery_json = CASE WHEN excluded.gallery_json != '[]' THEN excluded.gallery_json ELSE green_dossiers.gallery_json END,
         source_url = COALESCE(excluded.source_url, green_dossiers.source_url),
         license = excluded.license,
         publish_state = CASE WHEN green_dossiers.publish_state = 'verde' THEN 'verde' ELSE excluded.publish_state END,
         yellow_reasons_json = excluded.yellow_reasons_json,
         entity_kind = excluded.entity_kind,
         wwf_biome_code = COALESCE(excluded.wwf_biome_code, green_dossiers.wwf_biome_code),
         editorial_hook_es = COALESCE(excluded.editorial_hook_es, green_dossiers.editorial_hook_es),
         updated_at = datetime('now'),
         authorized_at = COALESCE(green_dossiers.authorized_at, excluded.authorized_at)`
    )
    .bind(
      dossierId,
      dossierSlug,
      country,
      dossierKind,
      titleEs,
      titleEn,
      dossierQid,
      biomeId,
      vibeTheme,
      summaryMd,
      JSON.stringify(normalizedDossierObj),
      heroR2Key,
      JSON.stringify(galleryKeys),
      sourceUrl,
      license,
      semaforo,
      JSON.stringify(yellowReasons),
      authorizedAt,
      primaryEntityKind,
      wwfBiomeCode,
      editorialHookEs
    )
    .run();

  const dossierPath =
    dossierKind === 'parque'
      ? `/es/parques/${encodeURIComponent(country)}/${encodeURIComponent(dossierSlug)}`
      : `/es/regiones/${encodeURIComponent(country)}/${encodeURIComponent(dossierSlug)}`;
  const informeId = `ginf-${Date.now().toString(36)}-${randomShortId()}`;

  await db
    .prepare(
      `INSERT INTO green_ingesta_informes (
         id, slug, country, kind, title_es, source_url, semaforo,
         yellow_reasons_json, nodes_added, edges_added, dossier_path, authorized_at
       ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`
    )
    .bind(
      informeId,
      dossierSlug,
      country,
      dossierKind,
      titleEs,
      sourceUrl,
      semaforo,
      JSON.stringify(yellowReasons),
      nodesAdded,
      edgesAdded,
      dossierPath,
      authorizedAt
    )
    .run();

  // Paso 6: Persistencia al vuelo en 3 capas (R2 + green_media_assets + VECTORIZE_GREEN_MEDIA)
  const magazinePoolPrefix = `magazine-pool/${country}/${dossierSlug}/`;
  const queuedMagazineCount = scoredCascade.magazinePool.length;
  const ragNodeContext = {
    title_es: titleEs,
    editorial_hook_es: editorialHookEs,
    country,
    entity_kind: primaryEntityKind,
    wwf_biome_code: wwfBiomeCode,
    biome_id: biomeId
  };

  if (env.R2_GREEN_ASSETS && (heroR2Key || queuedMagazineCount > 0) && typeof context?.waitUntil === 'function') {
    const bgPromise = (async () => {
      try {
        const assetsToIndex = [];
        if (heroR2Key) {
          assetsToIndex.push({
            slot: 'hero',
            r2_key: heroR2Key,
            source_repo: scoredCascade.hero?.source_repo || (captures.length > 0 ? 'tgp-capture' : null),
            source_url: scoredCascade.hero?.source_url || sourceUrl || null,
            author: scoredCascade.hero?.author || heroCredit || null,
            license: scoredCascade.hero?.license || license || null,
            title_or_caption: scoredCascade.hero?.title || titleEs,
            width: scoredCascade.hero?.width || null,
            height: scoredCascade.hero?.height || null,
            aspect_ratio: scoredCascade.hero?.aspect_ratio || null,
            layout_fit: 'spread_16_9'
          });
        }

        if (queuedMagazineCount > 0) {
          const savedPool = await saveMagazinePoolToR2(env.R2_GREEN_ASSETS, scoredCascade.magazinePool, {
            country,
            slug: dossierSlug
          });
          if (savedPool.saved.length > 0) {
            const poolJson = JSON.stringify(savedPool.saved);
            await Promise.all([
              db
                .prepare(`UPDATE nodes SET magazine_pool_json = ?2, updated_at = datetime('now') WHERE slug = ?1`)
                .bind(dossierSlug, poolJson)
                .run(),
              db
                .prepare(`UPDATE green_dossiers SET magazine_pool_json = ?2, updated_at = datetime('now') WHERE slug = ?1`)
                .bind(dossierSlug, poolJson)
                .run()
            ]);

            savedPool.saved.forEach((ph, idx) => {
              const slotMatch = String(ph.r2_key || '').match(/\/(\d{2})\.[^.]+$/);
              const slot = slotMatch ? slotMatch[1] : String(idx + 1).padStart(2, '0');
              assetsToIndex.push({
                slot,
                r2_key: ph.r2_key,
                source_repo: ph.source_repo,
                source_url: ph.source_url,
                author: ph.author,
                license: ph.license,
                title_or_caption: scoredCascade.magazinePool[idx]?.title || titleEs,
                width: ph.width,
                height: ph.height,
                aspect_ratio: ph.aspect_ratio,
                layout_fit: ph.layout_fit,
                mime_type: ph.content_type,
                byte_size: ph.bytes
              });
            });
          }
        }

        if (assetsToIndex.length > 0) {
          await persistAndIndexGreenMedia({
            env,
            slug: dossierSlug,
            country,
            nodeContext: ragNodeContext,
            assets: assetsToIndex,
            force: false
          });
        }
      } catch {}
    })();
    context.waitUntil(bgPromise);
  }

  return jsonResponse(
    {
      ok: true,
      destino: 'green',
      engine: `cloudflare-${modelUsed}`,
      readSummary,
      semaforo,
      yellow_reasons: yellowReasons,
      slug: dossierSlug,
      country,
      kind: dossierKind,
      entity_kind: primaryEntityKind,
      wwf_biome_code: wwfBiomeCode,
      ecoregion_id: primaryNode?.ecoregion_id || null,
      biome_id: biomeId,
      editorial_hook_es: editorialHookEs,
      hero_r2_key: heroR2Key,
      hero_preview_url: heroR2Key
        ? `/api/v1/green-media/${heroR2Key.split('/').map(encodeURIComponent).join('/')}`
        : null,
      magazine_pool_status: {
        queued: queuedMagazineCount,
        prefix: magazinePoolPrefix
      },
      title_es: titleEs,
      nodes_added: nodesAdded,
      edges_added: edgesAdded,
      dossier_path: dossierPath,
      dossier_url: `${GREEN_PUBLIC_BASE}${dossierPath}`,
      yellow_preview_url: `${GREEN_PUBLIC_BASE}${dossierPath}?preview=amarillo`
    },
    200,
    true
  );
}
