/**
 * functions/api/v1/green-magazine-director.js
 * Motor Editorial de Revista Coleccionable (14 páginas) para The Green Puzzle Project.
 * Protegido con isAuthorizedGrafoRequest. Aislado 100 % de DB_BENTO_GRAPH / VECTORIZE_GRAFO / R2_PRIVATE_VAULT.
 *
 * Persistencia permanente en 3 capas:
 *  1) R2_GREEN_ASSETS: revistas/<coleccion>/.../cover|p04|p06|center_spread|p10|p12.<ext> + edition.json + manifest.json
 *  2) DB_GREEN.green_magazines (+ espejo en green_dossiers.magazine_edition_json)
 *  3) VECTORIZE_GREEN_MEDIA + green_media_assets (vía persistAndIndexGreenMedia)
 */

import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';
import { fetchGeminiWithFallback } from '../../_shared/geminiModels.js';
import {
  MEDIA_USER_AGENT,
  fetchINaturalistCandidates,
  fetchNasaCandidates,
  fetchOpenverseCandidates,
  fetchPexelsCandidates,
  fetchUnsplashCandidates,
  fetchWikimediaCandidates,
  scoreAndFilterCandidates
} from '../../_shared/greenMediaCascade.js';
import { persistAndIndexGreenMedia } from '../../_shared/greenMediaRag.js';

const SPREAD_IDS = ['territorio', 'geologia', 'center_panoramic', 'vida', 'clima_epilogo'];
const SPREAD_CHAPTER_DEFAULTS = {
  territorio: 'El Territorio',
  geologia: 'Geología y Tiempo Profundo',
  center_panoramic: 'Horizonte Panorámico',
  vida: 'Vida Silvestre y Ecosistema',
  clima_epilogo: 'Agua, Luz y Epílogo'
};
const SPREAD_FILE_STEMS = ['p04', 'p06', 'center_spread', 'p10', 'p12'];
const SPREAD_RAG_SLOTS = ['rev_p04', 'rev_p06', 'rev_center', 'rev_p10', 'rev_p12'];

const VALID_LAYOUTS = new Set([
  'photo_full_right',
  'photo_full_left',
  'editorial_panoramic',
  'center_panoramic',
  'typographic_quote'
]);

const SIGNAGE_REJECT_RE =
  /(?:^|[^a-z0-9])(bienvenidos|welcome|cartel|sign|entrance|entrada|monumento)(?:$|[^a-z0-9])/i;

function normalizeTextForCheck(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSignageRejected(cand, entityKind) {
  if (entityKind === 'cultural_landscape') return false;
  const hay = normalizeTextForCheck(
    `${cand?.title || ''} ${cand?.caption_es || ''} ${cand?.url || ''} ${cand?.source_url || ''} ${cand?.r2_key || ''}`
  );
  return SIGNAGE_REJECT_RE.test(hay);
}

function belongsToAnotherPlace(cand, { currentSlug, forbiddenOtherSlugs = [] } = {}) {
  if (!currentSlug) return false;
  const cur = String(currentSlug).trim().toLowerCase();
  if (cand?.slug && String(cand.slug).trim().toLowerCase() !== cur) return true;

  const r2Key = String(cand?.r2_key || cand?.fromR2Key || '').trim().toLowerCase();
  if (r2Key) {
    const keyMatch = r2Key.match(/^(?:parks|regions|nodes|magazine-pool|magazine-editions|revistas\/(?:unesco|regiones|biomas)|revistas\/parques\/[^/]+)\/[^/]+\/([^/]+)\//);
    if (keyMatch && keyMatch[1] && keyMatch[1] !== cur) return true;
  }

  const hay = normalizeTextForCheck(`${cand?.title || ''} ${cand?.source_url || ''} ${cand?.url || ''}`);
  for (const other of forbiddenOtherSlugs) {
    if (!other || other === cur) continue;
    const phrase = other.replace(/-/g, ' ');
    if (phrase.length >= 6 && (hay.includes(other) || hay.includes(phrase))) {
      return true;
    }
  }
  return false;
}

const WWF_BIOME_LANDSCAPE_QUERY = {
  '01': 'subtropical rainforest canopy waterfall landscape',
  '02': 'dry tropical forest woodland landscape',
  '04': 'temperate forest mountains lake landscape',
  '07': 'savanna grassland trees sunset landscape',
  '08': 'temperate steppe plains horizon landscape',
  '09': 'wetlands marsh reeds lagoon landscape',
  '10': 'montane highlands canyon mountains landscape',
  '11': 'subpolar tundra mountains glacier landscape',
  '12': 'mediterranean shrubland coast hills landscape',
  '13': 'arid red rock canyon desert mountains landscape',
  marine: 'wild rocky coastline ocean cliffs landscape',
  freshwater: 'river valley gorge water landscape',
  cryosphere: 'glacier ice field alpine peaks landscape'
};

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function safeJsonParse(raw, fallback = null) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function extractGeminiJson(data) {
  const text =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p?.text || '')
      .join('\n')
      .trim() || '';
  if (!text) return null;
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function isValidBookEdition14(ed) {
  return Boolean(
    ed &&
      typeof ed === 'object' &&
      Number(ed.pages_count || 0) >= 14 &&
      ed.cover &&
      typeof ed.cover.title === 'string' &&
      ed.prologue &&
      Array.isArray(ed.spreads) &&
      ed.spreads.length === 5 &&
      ed.back_cover
  );
}

function cleanFieldNotes(notes) {
  if (!Array.isArray(notes)) return [];
  const badValRe = /^(—|-|–|n\/d|n\/a|null|undefined|sin datos?|desconocid[oa]|no disponible)$/i;
  return notes
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      label: String(item.label || '').trim().slice(0, 44),
      value: String(item.value ?? '').trim().slice(0, 80)
    }))
    .filter((item) => item.label && item.value && !badValRe.test(item.value))
    .slice(0, 3);
}

function computeIsbnMockup(slug) {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) % 10000;
  }
  const mid = String(hash).padStart(4, '0');
  const tail = String((hash * 7 + 13) % 90 + 10);
  const check = String((hash + 3) % 10);
  return `978-987-${mid}-${tail}-${check}`;
}

export function resolveMagazineR2Folder(node = {}) {
  const country = slugify(node.country || node.country_es || 'global').slice(0, 20) || 'global';
  const slug = slugify(node.slug || 'edicion') || 'edicion';
  const title = String(node.title_es || '').toLowerCase();
  const ek = String(node.entity_kind || '').trim().toLowerCase();
  const kind = String(node.kind || '').trim().toLowerCase();
  const unescoRaw = String(node.unesco_status || node.unesco_id || '').trim();
  const isUnesco =
    Boolean(node.unesco) ||
    Boolean(unescoRaw && !/^(false|0|no|null)$/i.test(unescoRaw)) ||
    /unesco|patrimonio mundial|reserva de bi[oó]sfera/i.test(unescoRaw);

  if (isUnesco) {
    return {
      collection_type: 'unesco',
      park_scope: null,
      r2_folder: `revistas/unesco/${country}/${slug}/`
    };
  }

  if (ek === 'protected_area' || kind === 'parque') {
    let park_scope = 'nacionales';
    if (/provincial|estatal/i.test(title)) park_scope = 'provinciales';
    else if (/municipal|urbana|local/i.test(title)) park_scope = 'locales';
    return {
      collection_type: 'parques',
      park_scope,
      r2_folder: `revistas/parques/${park_scope}/${country}/${slug}/`
    };
  }

  if (ek === 'biome' || ek === 'biogeographic_realm' || kind === 'bioma') {
    const wwfPart = slugify(node.wwf_biome_code || 'general') || 'general';
    return {
      collection_type: 'biomas',
      park_scope: null,
      r2_folder: `revistas/biomas/${wwfPart}/${slug}/`
    };
  }

  return {
    collection_type: 'regiones',
    park_scope: null,
    r2_folder: `revistas/regiones/${country}/${slug}/`
  };
}

function resolveBiomeLandscapeQuery(wwfCode, country) {
  const raw = String(wwfCode || '').toLowerCase();
  if (raw.includes('marine')) return `${WWF_BIOME_LANDSCAPE_QUERY.marine} ${country}`.trim();
  if (raw.includes('freshwater')) return `${WWF_BIOME_LANDSCAPE_QUERY.freshwater} ${country}`.trim();
  if (raw.includes('cryo') || raw.includes('glaciar')) return `${WWF_BIOME_LANDSCAPE_QUERY.cryosphere} ${country}`.trim();
  const m = raw.match(/(\d{2})/);
  const base = (m && WWF_BIOME_LANDSCAPE_QUERY[m[1]]) || 'wilderness mountains valley nature landscape';
  return `${base} ${country}`.trim();
}

function normalizeUrlKey(url) {
  try {
    const u = new URL(String(url || '').trim());
    return `${u.origin}${u.pathname}`.toLowerCase();
  } catch {
    return String(url || '').trim().toLowerCase();
  }
}

function inferExt(contentType, url) {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('png')) return 'png';
  if (ct.includes('avif')) return 'avif';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  const m = String(url || '').match(/\.([a-z0-9]{3,4})(?:$|\?|#)/i);
  if (m) {
    const ext = m[1].toLowerCase();
    if (ext === 'jpeg') return 'jpg';
    if (['jpg', 'png', 'webp', 'avif'].includes(ext)) return ext;
  }
  return 'jpg';
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function buildLightweightThumbUrl(candidate) {
  const url = String(candidate?.url || '').trim();
  if (!url) return null;
  const wmMatch = url.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2})\/([^/?#]+)$/i);
  if (wmMatch) {
    const [, base, hashPath, filename] = wmMatch;
    return `${base}/thumb/${hashPath}/${filename}/480px-${filename}`;
  }
  return url;
}

async function fetchImageBuffer(url, timeoutMs = 4500, maxBytes = 8 * 1024 * 1024) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': MEDIA_USER_AGENT,
        Accept: 'image/webp,image/jpeg,image/png,image/*;q=0.8'
      }
    });
    if (!res.ok) return null;
    const contentType = String(res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!contentType.startsWith('image/') || /^image\/(svg\+xml|gif|tiff)/i.test(contentType)) return null;
    const buffer = await res.arrayBuffer();
    if (!buffer || buffer.byteLength < 4096 || buffer.byteLength > maxBytes) return null;
    return { buffer, contentType, bytes: buffer.byteLength };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================================
// ETAPA A — GUIONADO DE LIBRO COMPLETO (14 PÁGINAS)
// ============================================================================

function buildBook14Prompt({ context, targetSpreadId = null }) {
  const factsLines = [
    `Título: ${context.title_es} (${context.title_en || context.title_es})`,
    `País: ${context.country}`,
    `Colección: ${context.collection_type}${context.park_scope ? ` (${context.park_scope})` : ''}`,
    `Tipo científico: ${context.entity_kind}`,
    context.editorial_hook_es ? `Hub editorial: ${context.editorial_hook_es}` : '',
    context.wwf_biome_code ? `Código WWF: ${context.wwf_biome_code}` : '',
    context.ecoregion_id ? `Ecorregión: ${context.ecoregion_id}` : '',
    context.iucn_category ? `Categoría IUCN: ${context.iucn_category}` : '',
    context.wikidata_id ? `Wikidata: ${context.wikidata_id}` : '',
    context.lat !== null && context.lng !== null ? `Coordenadas: ${context.lat}, ${context.lng}` : '',
    context.elevation_m !== null ? `Altitud: ${context.elevation_m} m` : '',
    context.area_km2 ? `Superficie: ${context.area_km2} km²` : '',
    context.established_year ? `Año de creación: ${context.established_year}` : '',
    context.unesco ? `Patrimonio UNESCO: Sí` : '',
    context.neighbors.length > 0
      ? `Nodos vecinos en DB_GREEN: ${context.neighbors.map((n) => `${n.title_es} (${n.country_es || context.country})`).join(' | ')}`
      : '',
    context.upcomingCandidates.length > 0
      ? `Otros territorios del catálogo para "Próximos títulos": ${context.upcomingCandidates.map((n) => `${n.title_es} (${n.country_es || ''})`).join(' | ')}`
      : ''
  ]
    .filter(Boolean)
    .join('\n');

  const sourceBlock = [
    context.summary_md ? `SÍNTESIS EXISTENTE:\n${context.summary_md}` : '',
    context.layers_text ? `CAPAS EXISTENTES:\n${context.layers_text}` : ''
  ]
    .filter(Boolean)
    .join('\n\n');

  if (targetSpreadId) {
    const isCenter = targetSpreadId === 'center_panoramic';
    const isClima = targetSpreadId === 'clima_epilogo';
    return [
      'Eres el Director Editorial de The Green Puzzle Project (libro documental coleccionable estilo National Geographic / Kinfolk, español sobrio y preciso).',
      'CERO clichés turísticos. LÍMITE ESTRICTO DE TEXTO: 130 a 155 palabras máximo por página de texto (2 párrafos limpios + 1 cita breve + hasta 3 field_notes reales sin guiones "—").',
      '',
      `DATOS DEL TERRITORIO:\n${factsLines}`,
      sourceBlock ? `\n${sourceBlock}` : '',
      '',
      `REGENERA ÚNICAMENTE EL PLIEGO "${targetSpreadId}" (${SPREAD_CHAPTER_DEFAULTS[targetSpreadId] || targetSpreadId}).`,
      'DEVOLVÉ EXCLUSIVAMENTE UN OBJETO JSON RFC 8259 VÁLIDO:',
      '{',
      `  "id": "${targetSpreadId}",`,
      `  "chapter_label": "${SPREAD_CHAPTER_DEFAULTS[targetSpreadId] || targetSpreadId}",`,
      '  "headline": "Titular editorial sobrio (5-9 palabras)",',
      '  "lead_quote": "Cita editorial breve de 1 línea",',
      isCenter
        ? '  "caption_long_es": "Epígrafe panorámico documental de 35-55 palabras sobre el paisaje completo",'
        : '  "body_paragraphs": ["Párrafo 1 (65-75 palabras)", "Párrafo 2 (65-75 palabras)"],',
      '  "field_notes": [{ "label": "Dato real", "value": "Valor verificable" }],',
      `  "layout_style": "${isCenter ? 'center_panoramic' : 'photo_full_right | photo_full_left | editorial_panoramic'}",`,
      isClima ? '  "epilogue_title": "Título sobrio de epílogo", "epilogue_paragraph": "Párrafo final de cierre (55-75 palabras)",' : '',
      targetSpreadId === 'vida' ? '  "focal_species_scientific": "Binomial científico real o null",' : '',
      '  "photo_query_en": "Consulta precisa en inglés para fotografía paisajística/documental",',
      '  "photo_query_es": "Consulta en español",',
      '  "expected_visual_subject": "Sujeto visual concreto que debe mostrar la foto"',
      '}'
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    'Eres el Director Editorial de The Green Puzzle Project (libro físico coleccionable de 14 páginas, tono documental National Geographic / Kinfolk).',
    'REGLAS INNEGOCIABLES:',
    '- CERO clichés turísticos ("paraíso escondido", "joya oculta", "mágico", "imperdible", "en el corazón de").',
    '- LÍMITE ESTRICTO DE TEXTO POR PÁGINA: cada pliego narrativo DEBE tener entre 130 y 155 palabras totales (exactamente 2 párrafos limpios) para que encaje con sangría generosa sin jamás cortarse con "...".',
    '- field_notes: máximo 3 datos reales no nulos; PROHIBIDO escribir "—", "N/D", "null" o "Sin datos".',
    '- Pliego central (center_panoramic): exige una fotografía panorámica ancha de paisaje abierto + caption_long_es (35-55 palabras).',
    '- back_cover.upcoming_titles: exactamente 3 títulos evocadores construidos a partir de los territorios reales del catálogo/vecinos (ej. "Salar de Uyuni: un espejo en el cielo").',
    '',
    `DATOS DEL TERRITORIO:\n${factsLines}`,
    sourceBlock ? `\n${sourceBlock}` : '',
    '',
    'DEVOLVÉ ÚNICAMENTE UN OBJETO JSON RFC 8259 VÁLIDO CON ESTA ESTRUCTURA EXACTA:',
    '{',
    '  "cover": {',
    '    "eyebrow": "Hub editorial (ej. TIERRAS ÁRIDAS Y SALARES)",',
    '    "title": "Título editorial monumental",',
    '    "subtitle": "Subtítulo sobrio de 1 línea (8-14 palabras)",',
    '    "edition_label": "THE GREEN PUZZLE · EDICIÓN DE CAMPO",',
    '    "volume_hint": "Vol. I · Colección Territorios",',
    '    "photo_query_en": "Consulta en inglés para portada vertical icónica",',
    '    "photo_query_es": "Consulta en español para portada",',
    '    "expected_visual_subject": "Paisaje icónico vertical de portada"',
    '  },',
    '  "prologue": {',
    '    "title": "Título breve del prólogo (3-6 palabras)",',
    '    "paragraphs": ["Párrafo 1 del prólogo (65-80 palabras)", "Párrafo 2 del prólogo (65-80 palabras)"],',
    '    "author_line": "Cuaderno Editorial · The Green Puzzle Project"',
    '  },',
    '  "spreads": [',
    '    {',
    '      "id": "territorio",',
    '      "chapter_label": "El Territorio",',
    '      "headline": "...",',
    '      "lead_quote": "...",',
    '      "body_paragraphs": ["65-75 palabras", "65-75 palabras"],',
    '      "field_notes": [{ "label": "...", "value": "..." }],',
    '      "layout_style": "photo_full_right",',
    '      "photo_query_en": "...",',
    '      "photo_query_es": "...",',
    '      "expected_visual_subject": "..."',
    '    },',
    '    {',
    '      "id": "geologia",',
    '      "chapter_label": "Geología y Tiempo Profundo",',
    '      "headline": "...",',
    '      "lead_quote": "...",',
    '      "body_paragraphs": ["65-75 palabras", "65-75 palabras"],',
    '      "field_notes": [{ "label": "...", "value": "..." }],',
    '      "layout_style": "photo_full_left",',
    '      "photo_query_en": "...",',
    '      "photo_query_es": "...",',
    '      "expected_visual_subject": "..."',
    '    },',
    '    {',
    '      "id": "center_panoramic",',
    '      "chapter_label": "Horizonte Panorámico",',
    '      "headline": "Titular panorámico sobrio",',
    '      "lead_quote": "Línea poético-geográfica breve",',
    '      "caption_long_es": "Epígrafe documental de 35-55 palabras sobre el horizonte abierto",',
    '      "body_paragraphs": [],',
    '      "field_notes": [],',
    '      "layout_style": "center_panoramic",',
    '      "photo_query_en": "Wide panoramic landscape view of ...",',
    '      "photo_query_es": "Vista panorámica amplia de ...",',
    '      "expected_visual_subject": "Paisaje horizontal panorámico amplio"',
    '    },',
    '    {',
    '      "id": "vida",',
    '      "chapter_label": "Vida Silvestre y Ecosistema",',
    '      "headline": "...",',
    '      "lead_quote": "...",',
    '      "body_paragraphs": ["65-75 palabras", "65-75 palabras"],',
    '      "field_notes": [{ "label": "...", "value": "..." }],',
    '      "layout_style": "photo_full_right",',
    '      "focal_species_scientific": "Binomial real o null",',
    '      "photo_query_en": "...",',
    '      "photo_query_es": "...",',
    '      "expected_visual_subject": "..."',
    '    },',
    '    {',
    '      "id": "clima_epilogo",',
    '      "chapter_label": "Agua, Luz y Epílogo",',
    '      "headline": "...",',
    '      "lead_quote": "...",',
    '      "body_paragraphs": ["65-75 palabras", "65-75 palabras"],',
    '      "epilogue_title": "Epílogo: ...",',
    '      "epilogue_paragraph": "Párrafo de cierre reflexivo (55-75 palabras)",',
    '      "field_notes": [{ "label": "...", "value": "..." }],',
    '      "layout_style": "editorial_panoramic",',
    '      "photo_query_en": "...",',
    '      "photo_query_es": "...",',
    '      "expected_visual_subject": "..."',
    '    }',
    '  ],',
    '  "back_cover": {',
    '    "blurb_es": "Sinopsis atrapante de contratapa (55-80 palabras)",',
    '    "upcoming_titles": [',
    '      { "title": "Territorio 1: subtítulo evocador", "hook_line": "1 línea documental", "country_or_region": "País" },',
    '      { "title": "Territorio 2: subtítulo evocador", "hook_line": "1 línea documental", "country_or_region": "País" },',
    '      { "title": "Territorio 3: subtítulo evocador", "hook_line": "1 línea documental", "country_or_region": "País" }',
    '    ],',
    `    "isbn_mockup": "${context.isbn_mockup}"`,
    '  }',
    '}'
  ].join('\n');
}

// ============================================================================
// ETAPA B — CASCADA ANTI-VACÍOS DE 4 NIVELES + JUEZ VISUAL MULTIMODAL
// ============================================================================

async function runSearchQueries({ env, queryEn, queryEs, title, wikidataId, useINat, focalSpecies, entityKind }) {
  const tasks = [
    fetchWikimediaCandidates({
      title: focalSpecies || title,
      query: queryEn || queryEs,
      wikidataId: wikidataId || null
    }),
    fetchNasaCandidates({ query: queryEn || title }),
    fetchOpenverseCandidates({ query: queryEn || queryEs, env })
  ];
  if (env?.PEXELS_API_KEY) {
    tasks.push(fetchPexelsCandidates({ query: queryEn || queryEs, env }));
  }
  if (useINat && focalSpecies) {
    tasks.push(fetchINaturalistCandidates({ query: focalSpecies, lat: null, lng: null }));
  }

  const settled = await Promise.allSettled(tasks);
  const raw = [];
  for (const r of settled) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) raw.push(...r.value);
  }

  const filterKind = useINat ? 'taxon' : entityKind || 'protected_area';
  let scored = scoreAndFilterCandidates(raw, { entityKind: filterKind, title });

  if (scored.magazinePool.length < 3 && env?.UNSPLASH_ACCESS_KEY) {
    const fb = await Promise.allSettled([fetchUnsplashCandidates({ query: queryEn || queryEs, env })]);
    for (const r of fb) {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) raw.push(...r.value);
    }
    scored = scoreAndFilterCandidates(raw, { entityKind: filterKind, title });
  }

  const combined = [];
  if (scored.hero) combined.push(scored.hero);
  combined.push(...scored.magazinePool);
  return combined;
}

function filterCandidatesForSlot(
  cands,
  { usedUrls, requirePanoramic = false, entityKind = 'protected_area', currentSlug = '', forbiddenOtherSlugs = [] }
) {
  const out = [];
  for (const c of cands) {
    const k = normalizeUrlKey(c.url);
    if (usedUrls.has(k)) continue;
    if (isSignageRejected(c, entityKind)) continue;
    if (belongsToAnotherPlace(c, { currentSlug, forbiddenOtherSlugs })) continue;
    const ratio = Number(c.aspect_ratio || (c.width && c.height ? c.width / c.height : 1.5));
    if (requirePanoramic && ratio < 1.48) continue;
    out.push(c);
    if (out.length >= 3) break;
  }
  return out;
}

async function judgeCandidatesMultimodal({ env, candidates, headline, expectedVisual }) {
  if (!candidates.length) {
    return { approved: null, judge_mode: 'no_candidates', reason: 'Sin candidatos' };
  }

  const thumbResults = await Promise.allSettled(
    candidates.slice(0, 3).map(async (cand, idx) => {
      const thumbUrl = buildLightweightThumbUrl(cand);
      if (!thumbUrl) return null;
      const dl = await fetchImageBuffer(thumbUrl, 3500, 650 * 1024);
      if (!dl) return null;
      return {
        idx,
        candidate: cand,
        mimeType: dl.contentType,
        base64: arrayBufferToBase64(dl.buffer)
      };
    })
  );

  const loadedThumbs = thumbResults
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);

  if (loadedThumbs.length === 0) {
    const fb = candidates[0];
    if (fb && Number(fb.width || 0) >= 1200) {
      return {
        approved: fb,
        caption_es: expectedVisual || headline,
        aesthetic_score: null,
        coherence_score: null,
        judge_mode: 'deterministic_fallback',
        reason: null
      };
    }
    return { approved: null, judge_mode: 'no_thumb', reason: 'Miniaturas inaccesibles' };
  }

  const parts = [
    {
      text: [
        'Eres el Editor de Fotografía de un libro documental de naturaleza (estilo National Geographic / Kinfolk).',
        `Titular: "${headline}"`,
        `Sujeto visual esperado: "${expectedVisual}"`,
        `Evalúa las ${loadedThumbs.length} fotografías numeradas de 0 a ${loadedThumbs.length - 1}.`,
        'DEVOLVÉ ÚNICAMENTE JSON RFC 8259:',
        '{ "best_index": 0, "aesthetic_score_1_to_10": 8, "coherence_score_1_to_10": 8, "reject_reason": null, "caption_es": "Pie de foto documental sobrio de 1 línea en español" }'
      ].join('\n')
    }
  ];

  for (const item of loadedThumbs) {
    parts.push({ inlineData: { mimeType: item.mimeType, data: item.base64 } });
  }

  try {
    const res = await fetchGeminiWithFallback(
      env,
      'FAST',
      { contents: [{ role: 'user', parts }] },
      { responseMimeType: 'application/json', maxOutputTokens: 280 },
      { timeoutMs: 6000 }
    );
    const verdict = extractGeminiJson(res.data);
    if (!verdict || typeof verdict !== 'object') throw new Error('JSON inválido');
    const bestIdx = Number(verdict.best_index);
    const aesthetic = Number(verdict.aesthetic_score_1_to_10 || 0);
    const coherence = Number(verdict.coherence_score_1_to_10 || 0);
    const chosen = loadedThumbs[bestIdx];

    if (chosen && aesthetic >= 6 && coherence >= 6) {
      return {
        approved: chosen.candidate,
        caption_es: String(verdict.caption_es || expectedVisual || headline).trim().slice(0, 180),
        aesthetic_score: aesthetic,
        coherence_score: coherence,
        judge_mode: 'multimodal_fast',
        reason: null
      };
    }
    return {
      approved: null,
      aesthetic_score: aesthetic,
      coherence_score: coherence,
      judge_mode: 'multimodal_rejected',
      reason: String(verdict.reject_reason || `Puntaje ${aesthetic}/${coherence}`)
    };
  } catch (err) {
    const fb = loadedThumbs[0]?.candidate || candidates[0];
    if (fb && Number(fb.width || 0) >= 1200) {
      return {
        approved: fb,
        caption_es: expectedVisual || headline,
        aesthetic_score: null,
        coherence_score: null,
        judge_mode: 'deterministic_fallback',
        reason: err?.message || 'vision_timeout'
      };
    }
    return { approved: null, judge_mode: 'vision_error', reason: err?.message || 'Error visión' };
  }
}

async function rescueFromOwnRagD1({
  db,
  bucket,
  currentSlug,
  entityKind,
  usedR2Keys,
  requirePanoramic
}) {
  if (!db || !currentSlug) return null;
  try {
    // Blindaje anti-contaminación: reutilizar SOLO assets del mismo slug actual (jamás otro parque/región)
    const res = await db
      .prepare(
        `SELECT slug, r2_key, source_repo, source_url, author, license, title_or_caption, width, height, aspect_ratio, layout_fit
         FROM green_media_assets
         WHERE slug = ?1
           AND r2_key IS NOT NULL
         ORDER BY width DESC
         LIMIT 20`
      )
      .bind(currentSlug)
      .all();

    for (const row of res?.results || []) {
      const k = String(row.r2_key || '').trim();
      if (!k || usedR2Keys.has(k)) continue;
      if (isSignageRejected({ title: row.title_or_caption, source_url: row.source_url, r2_key: k }, entityKind)) continue;
      if (belongsToAnotherPlace({ slug: row.slug, r2_key: k, title: row.title_or_caption, source_url: row.source_url }, { currentSlug })) {
        continue;
      }
      const ratio = Number(row.aspect_ratio || (row.width && row.height ? row.width / row.height : 1.5));
      if (requirePanoramic && ratio < 1.48) continue;
      if (bucket) {
        const head = await bucket.head(k);
        if (!head) continue;
      }
      return {
        fromR2Key: k,
        slug: row.slug,
        source_repo: row.source_repo || 'rag_green',
        author: row.author || 'Archivo Green Puzzle',
        license: row.license || 'CC BY-SA 4.0',
        source_url: row.source_url || '',
        width: Number(row.width || 1600),
        height: Number(row.height || 1067),
        aspect_ratio: ratio,
        layout_fit: row.layout_fit || (ratio >= 1.55 ? 'spread_16_9' : 'editorial_3_2'),
        caption_es: row.title_or_caption || null
      };
    }
  } catch {
    // noop
  }
  return null;
}

async function saveSlotPhotoToR2({ bucket, candidate, r2Folder, publicMirrorPrefix = null, fileStem }) {
  if (!bucket || !candidate) return null;

  let buf = null;
  let contentType = 'image/jpeg';
  let ext = 'jpg';

  if (candidate.fromR2Key) {
    const obj = await bucket.get(candidate.fromR2Key);
    if (!obj) return null;
    buf = await obj.arrayBuffer();
    contentType = obj.httpMetadata?.contentType || 'image/jpeg';
    ext = inferExt(contentType, candidate.fromR2Key);
  } else {
    if (!candidate.url) return null;
    const dl = await fetchImageBuffer(candidate.url, 6000, 15 * 1024 * 1024);
    if (!dl) return null;
    buf = dl.buffer;
    contentType = dl.contentType;
    ext = inferExt(dl.contentType, candidate.url);
  }

  const r2Key = `${r2Folder}${fileStem}.${ext}`;
  const publicR2Key = publicMirrorPrefix ? `${publicMirrorPrefix}mag-${fileStem}.${ext}` : null;
  const customMetadata = {
    source_repo: String(candidate.source_repo || 'wikimedia'),
    author: String(candidate.author || ''),
    license: String(candidate.license || ''),
    source_url: String(candidate.source_url || candidate.url || ''),
    width: String(candidate.width || ''),
    height: String(candidate.height || '')
  };

  const puts = [
    bucket.put(r2Key, buf, {
      httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' },
      customMetadata
    })
  ];

  // Espejo público en parks/<country>/<slug>/ o regions/<country>/<slug>/ para SSR HTML sin exponer revistas/
  if (publicR2Key) {
    puts.push(
      bucket.put(publicR2Key, buf, {
        httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' },
        customMetadata: { ...customMetadata, mirrored_from: r2Key }
      })
    );
  }

  await Promise.all(puts);

  return {
    r2_key: r2Key,
    public_r2_key: publicR2Key,
    source_repo: candidate.source_repo || 'wikimedia',
    author: candidate.author || 'Archivo editorial',
    license: candidate.license || 'CC BY-SA 4.0',
    source_url: candidate.source_url || candidate.url || '',
    width: candidate.width || null,
    height: candidate.height || null,
    aspect_ratio: candidate.aspect_ratio || null,
    layout_fit: candidate.layout_fit || null,
    mime_type: contentType,
    bytes: buf.byteLength
  };
}

// ============================================================================
// HANDLERS CLOUDFLARE PAGES FUNCTION
// ============================================================================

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
    return jsonResponse({ ok: false, error: 'Binding DB_GREEN no configurado.' }, 500, true);
  }
  const bucket = env.R2_GREEN_ASSETS || null;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Body JSON inválido.' }, 400, true);
  }

  const slug = slugify(body?.slug || '');
  const force = Boolean(body?.force);
  const textOnly = Boolean(body?.textOnly);
  const hasSpreadIndex = body?.spreadIndex !== undefined && body?.spreadIndex !== null;
  const spreadIndex = hasSpreadIndex ? Number(body.spreadIndex) : null;

  if (!slug) {
    return jsonResponse({ ok: false, error: 'Falta parámetro slug.' }, 400, true);
  }
  if (hasSpreadIndex && (!Number.isInteger(spreadIndex) || spreadIndex < 0 || spreadIndex > 4)) {
    return jsonResponse({ ok: false, error: 'spreadIndex debe ser un entero entre 0 y 4.' }, 400, true);
  }

  const [nodeRow, dossierRow, magazineRow] = await Promise.all([
    db
      .prepare(
        `SELECT id, slug, wikidata_id, unesco_id, title_es, title_en, continent, country_es, country_en,
                category, biome_id, vibe_theme, lat, lng, elevation_m, summary_es, hero_image_url,
                entity_kind, wwf_biome_code, ecoregion_id, iucn_category, scientific_name,
                editorial_hook_es, editorial_hook_en, publish_state
         FROM nodes WHERE slug = ?1 LIMIT 1`
      )
      .bind(slug)
      .first(),
    db
      .prepare(
        `SELECT id, slug, country, kind, title_es, title_en, wikidata_id, biome_id, vibe_theme,
                summary_md, dossier_json, hero_r2_key, source_url, license, publish_state,
                entity_kind, wwf_biome_code, editorial_hook_es, magazine_edition_json
         FROM green_dossiers WHERE slug = ?1 LIMIT 1`
      )
      .bind(slug)
      .first(),
    db
      .prepare(
        `SELECT id, slug, r2_folder, isbn_code, collection_type, park_scope, edition_json
         FROM green_magazines WHERE slug = ?1 LIMIT 1`
      )
      .bind(slug)
      .first()
      .catch(() => null)
  ]);

  if (!nodeRow && !dossierRow) {
    return jsonResponse({ ok: false, error: 'Nodo o dossier no encontrado en DB_GREEN.' }, 404, true);
  }

  const existingEdition = safeJsonParse(magazineRow?.edition_json || dossierRow?.magazine_edition_json, null);

  if (isValidBookEdition14(existingEdition) && !force && !hasSpreadIndex && !textOnly) {
    return jsonResponse(
      {
        ok: true,
        slug,
        cached: true,
        r2_folder: magazineRow?.r2_folder || existingEdition.r2_folder || null,
        isbn_code: magazineRow?.isbn_code || existingEdition.back_cover?.isbn_mockup || null,
        edition: existingEdition
      },
      200,
      true
    );
  }

  const country = slugify(dossierRow?.country || nodeRow?.country_es || 'global').slice(0, 20) || 'global';
  const titleEs = dossierRow?.title_es || nodeRow?.title_es || slug;
  const titleEn = dossierRow?.title_en || nodeRow?.title_en || titleEs;
  const entityKind = dossierRow?.entity_kind || nodeRow?.entity_kind || 'protected_area';
  const wwfBiomeCode = dossierRow?.wwf_biome_code || nodeRow?.wwf_biome_code || null;

  // Vecinos a 1 salto + nodos locales/Sudamérica/mismo bioma para "Próximos títulos" + lista de slugs ajenos anti-contaminación
  let neighbors = [];
  let otherNodes = [];
  const [nbRes, otherRes] = await Promise.all([
    nodeRow?.id
      ? db
          .prepare(
            `SELECT id, slug, title_es, country_es, continent, wwf_biome_code, category
             FROM nodes
             WHERE id != ?1
               AND (
                 id IN (SELECT target_id FROM edges WHERE source_id = ?1)
                 OR id IN (SELECT source_id FROM edges WHERE target_id = ?1)
               )
             LIMIT 10`
          )
          .bind(nodeRow.id)
          .all()
      : Promise.resolve({ results: [] }),
    db
      .prepare(
        `SELECT slug, title_es, country_es, continent, wwf_biome_code, entity_kind
         FROM nodes
         WHERE slug != ?1
         ORDER BY
           CASE
             WHEN LOWER(country_es) = LOWER(?2) THEN 0
             WHEN LOWER(continent) LIKE '%south america%' OR LOWER(continent) LIKE '%sudam%' THEN 1
             WHEN wwf_biome_code = ?3 THEN 2
             ELSE 3
           END,
           updated_at DESC
         LIMIT 60`
      )
      .bind(slug, nodeRow?.country_es || country, wwfBiomeCode || '__none__')
      .all()
  ]);
  neighbors = nbRes?.results || [];
  otherNodes = otherRes?.results || [];

  const forbiddenOtherSlugs = otherNodes.map((n) => slugify(n.slug || '')).filter((s) => s && s !== slug);

  const dossierParsed = safeJsonParse(dossierRow?.dossier_json, {});
  const facts = dossierParsed?.facts || {};
  const layersObj = dossierParsed?.layers || {};
  const layersText = Object.entries(layersObj)
    .filter(([, v]) => Boolean(v && String(v).trim()))
    .map(([k, v]) => `${k}: ${String(v).trim()}`)
    .join('\n');
  const isUnesco = Boolean(facts.unesco || nodeRow?.unesco_id);
  const folderInfo = resolveMagazineR2Folder({
    slug,
    country,
    title_es: titleEs,
    entity_kind: entityKind,
    kind: dossierRow?.kind || null,
    wwf_biome_code: wwfBiomeCode,
    unesco: isUnesco,
    unesco_id: nodeRow?.unesco_id || null
  });
  const isbnMockup = magazineRow?.isbn_code || computeIsbnMockup(slug);

  // Priorizar candidatos locales / Sudamérica / mismo bioma para "Próximos títulos" (evitar lejanos si hay locales)
  const localPool = [...neighbors, ...otherNodes].filter((n) => {
    const c = String(n?.country_es || '').toLowerCase();
    const cont = String(n?.continent || '').toLowerCase();
    return (
      c === String(nodeRow?.country_es || country).toLowerCase() ||
      cont.includes('south america') ||
      cont.includes('sudam') ||
      (wwfBiomeCode && n?.wwf_biome_code === wwfBiomeCode)
    );
  });
  const sourceForUpcoming = localPool.length >= 3 ? localPool : [...neighbors, ...otherNodes];
  const upcomingMap = new Map();
  for (const n of sourceForUpcoming) {
    if (n?.slug && !upcomingMap.has(n.slug)) upcomingMap.set(n.slug, n);
  }
  const upcomingCandidates = Array.from(upcomingMap.values()).slice(0, 6);

  const editorialContext = {
    slug,
    country,
    title_es: titleEs,
    title_en: titleEn,
    entity_kind: entityKind,
    collection_type: folderInfo.collection_type,
    park_scope: folderInfo.park_scope,
    r2_folder: folderInfo.r2_folder,
    isbn_mockup: isbnMockup,
    wwf_biome_code: wwfBiomeCode,
    ecoregion_id: nodeRow?.ecoregion_id || null,
    iucn_category: nodeRow?.iucn_category || null,
    editorial_hook_es: dossierRow?.editorial_hook_es || nodeRow?.editorial_hook_es || null,
    wikidata_id: dossierRow?.wikidata_id || nodeRow?.wikidata_id || null,
    lat: nodeRow && (Number(nodeRow.lat) !== 0 || Number(nodeRow.lng) !== 0) ? Number(nodeRow.lat) : null,
    lng: nodeRow && (Number(nodeRow.lat) !== 0 || Number(nodeRow.lng) !== 0) ? Number(nodeRow.lng) : null,
    elevation_m: nodeRow?.elevation_m ?? null,
    area_km2: facts.area_km2 || null,
    established_year: facts.established_year || null,
    unesco: isUnesco,
    summary_md: dossierRow?.summary_md || nodeRow?.summary_es || '',
    layers_text: layersText,
    neighbors,
    upcomingCandidates
  };

  const startedAt = Date.now();
  const targetSpreadId = hasSpreadIndex && isValidBookEdition14(existingEdition) ? SPREAD_IDS[spreadIndex] : null;

  // Etapa A: Guion 14 páginas (SMART -> FAST)
  let scriptRaw;
  let scriptModel = 'unknown';
  try {
    const prompt = buildBook14Prompt({ context: editorialContext, targetSpreadId });
    const gemRes = await fetchGeminiWithFallback(
      env,
      'SMART',
      { contents: [{ role: 'user', parts: [{ text: prompt }] }] },
      { responseMimeType: 'application/json', maxOutputTokens: targetSpreadId ? 1500 : 5200 },
      { timeoutMs: 28000 }
    );
    scriptModel = gemRes.model || 'SMART';
    scriptRaw = extractGeminiJson(gemRes.data);
    if (!scriptRaw || typeof scriptRaw !== 'object') {
      return jsonResponse({ ok: false, error: 'Gemini devolvió un guion editorial vacío o malformado.' }, 502, true);
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: `Error generando guion editorial 14 págs: ${err?.message || err}` }, 502, true);
  }

  const normalizeSpreadScript = (rawSp, idx) => {
    const spId = SPREAD_IDS[idx] || String(rawSp?.id || `pliego_${idx + 1}`);
    const isCenter = spId === 'center_panoramic';
    const rawLayout = String(rawSp?.layout_style || '').trim();
    const layoutStyle = isCenter
      ? 'center_panoramic'
      : VALID_LAYOUTS.has(rawLayout)
        ? rawLayout
        : idx % 2 === 0
          ? 'photo_full_right'
          : 'photo_full_left';
    const bodyParagraphs = Array.isArray(rawSp?.body_paragraphs)
      ? rawSp.body_paragraphs.map((p) => String(p || '').trim()).filter(Boolean).slice(0, 2)
      : [];
    return {
      id: spId,
      chapter_label: String(rawSp?.chapter_label || SPREAD_CHAPTER_DEFAULTS[spId] || spId).trim(),
      headline: String(rawSp?.headline || titleEs).trim(),
      lead_quote: String(rawSp?.lead_quote || '').trim(),
      caption_long_es: isCenter ? String(rawSp?.caption_long_es || rawSp?.lead_quote || '').trim() : null,
      body_paragraphs: isCenter ? [] : bodyParagraphs.length > 0 ? bodyParagraphs : [editorialContext.summary_md || titleEs],
      epilogue_title: spId === 'clima_epilogo' ? String(rawSp?.epilogue_title || 'Epílogo de campo').trim() : null,
      epilogue_paragraph:
        spId === 'clima_epilogo' ? String(rawSp?.epilogue_paragraph || '').trim() : null,
      field_notes: isCenter ? [] : cleanFieldNotes(rawSp?.field_notes),
      layout_style: layoutStyle,
      focal_species_scientific:
        spId === 'vida' && rawSp?.focal_species_scientific
          ? String(rawSp.focal_species_scientific).trim().slice(0, 120)
          : null,
      photo_query_en: String(rawSp?.photo_query_en || `${titleEn} landscape`).trim(),
      photo_query_es: String(rawSp?.photo_query_es || titleEs).trim(),
      expected_visual_subject: String(rawSp?.expected_visual_subject || rawSp?.headline || titleEs).trim()
    };
  };

  let edition;
  if (targetSpreadId && isValidBookEdition14(existingEdition)) {
    edition = JSON.parse(JSON.stringify(existingEdition));
    edition.spreads[spreadIndex] = normalizeSpreadScript(scriptRaw, spreadIndex);
  } else {
    const rawCover = scriptRaw.cover || {};
    const rawPrologue = scriptRaw.prologue || {};
    const rawSpreads = Array.isArray(scriptRaw.spreads) ? scriptRaw.spreads : [];
    const rawBack = scriptRaw.back_cover || {};

    const spreadsNorm = SPREAD_IDS.map((spId, idx) => {
      const found = rawSpreads.find((s) => s?.id === spId) || rawSpreads[idx] || {};
      return normalizeSpreadScript(found, idx);
    });

    const proParas = Array.isArray(rawPrologue.paragraphs)
      ? rawPrologue.paragraphs.map((p) => String(p || '').trim()).filter(Boolean).slice(0, 2)
      : [editorialContext.summary_md || titleEs];

    const upcomingNorm = Array.isArray(rawBack.upcoming_titles)
      ? rawBack.upcoming_titles
          .filter((u) => u && u.title)
          .slice(0, 3)
          .map((u) => ({
            title: String(u.title).trim().slice(0, 90),
            hook_line: String(u.hook_line || '').trim().slice(0, 140),
            country_or_region: String(u.country_or_region || country).trim().slice(0, 48)
          }))
      : upcomingCandidates.slice(0, 3).map((n) => ({
          title: n.title_es,
          hook_line: 'Territorio conectado en el Atlas Verde.',
          country_or_region: n.country_es || country
        }));

    edition = {
      version: 2,
      pages_count: 14,
      slug,
      country,
      collection_type: folderInfo.collection_type,
      park_scope: folderInfo.park_scope,
      r2_folder: folderInfo.r2_folder,
      generated_at: new Date().toISOString(),
      script_model: scriptModel,
      cover: {
        eyebrow: String(rawCover.eyebrow || editorialContext.editorial_hook_es || 'ATLAS VERDE').trim(),
        title: String(rawCover.title || titleEs).trim(),
        subtitle: String(rawCover.subtitle || rawCover.deck || editorialContext.summary_md.slice(0, 120) || titleEs).trim(),
        edition_label: String(rawCover.edition_label || 'THE GREEN PUZZLE · EDICIÓN DE CAMPO').trim(),
        volume_hint: String(rawCover.volume_hint || `Colección ${folderInfo.collection_type}`).trim(),
        photo_query_en: String(rawCover.photo_query_en || `${titleEn} landscape`).trim(),
        photo_query_es: String(rawCover.photo_query_es || titleEs).trim(),
        expected_visual_subject: String(rawCover.expected_visual_subject || rawCover.title || titleEs).trim(),
        photo: null
      },
      prologue: {
        title: String(rawPrologue.title || 'Nota al lector').trim(),
        paragraphs: proParas,
        author_line: String(rawPrologue.author_line || 'Cuaderno Editorial · The Green Puzzle Project').trim()
      },
      spreads: spreadsNorm,
      back_cover: {
        blurb_es: String(rawBack.blurb_es || editorialContext.summary_md.slice(0, 260) || titleEs).trim(),
        upcoming_titles: upcomingNorm,
        isbn_mockup: isbnMockup
      }
    };
  }

  // Etapa B: Cascada fotográfica anti-vacíos (OMITIDA POR COMPLETO si textOnly === true)
  const ragAssetsToIndex = [];
  const publicMirrorPrefix =
    entityKind === 'protected_area' || dossierRow?.kind === 'parque'
      ? `parks/${country}/${slug}/`
      : `regions/${country}/${slug}/`;

  if (textOnly) {
    // Preservar fotos ya curadas manualmente si existían, sin sobrescribir hero_r2_key ni correr búsqueda
    if (existingEdition?.cover?.photo) {
      edition.cover.photo = existingEdition.cover.photo;
      edition.cover.judge_mode = existingEdition.cover.judge_mode || 'preserved_manual';
    }
    if (Array.isArray(existingEdition?.spreads)) {
      edition.spreads.forEach((sp, idx) => {
        const prevPhoto = existingEdition.spreads[idx]?.photo || null;
        if (prevPhoto) {
          sp.photo = prevPhoto;
          sp.judge_mode = existingEdition.spreads[idx]?.judge_mode || 'preserved_manual';
        }
      });
    }
    edition.mode = 'text_only';
  } else {
    edition.mode = 'full';

    const slotsToProcess = targetSpreadId
      ? [
          {
            kind: 'spread',
            idx: spreadIndex,
            spec: edition.spreads[spreadIndex],
            fileStem: SPREAD_FILE_STEMS[spreadIndex],
            ragSlot: SPREAD_RAG_SLOTS[spreadIndex],
            requirePanoramic: SPREAD_IDS[spreadIndex] === 'center_panoramic'
          }
        ]
      : [
          {
            kind: 'cover',
            idx: -1,
            spec: { ...edition.cover, isCover: true },
            fileStem: 'cover',
            ragSlot: 'rev_cover',
            requirePanoramic: false
          },
          ...edition.spreads.map((sp, idx) => ({
            kind: 'spread',
            idx,
            spec: sp,
            fileStem: SPREAD_FILE_STEMS[idx],
            ragSlot: SPREAD_RAG_SLOTS[idx],
            requirePanoramic: sp.id === 'center_panoramic'
          }))
        ];

    const usedUrls = new Set();
    const usedR2Keys = new Set();
    if (targetSpreadId && isValidBookEdition14(existingEdition)) {
      if (existingEdition.cover?.photo?.source_url) usedUrls.add(normalizeUrlKey(existingEdition.cover.photo.source_url));
      if (existingEdition.cover?.photo?.r2_key) usedR2Keys.add(existingEdition.cover.photo.r2_key);
      existingEdition.spreads.forEach((sp, i) => {
        if (i !== spreadIndex) {
          if (sp?.photo?.source_url) usedUrls.add(normalizeUrlKey(sp.photo.source_url));
          if (sp?.photo?.r2_key) usedR2Keys.add(sp.photo.r2_key);
        }
      });
    }

    // Nivel 1 en paralelo para todos los slots
    const level1Searches = await Promise.all(
      slotsToProcess.map((slot) => {
        const isVida = slot.kind === 'spread' && slot.spec.id === 'vida';
        const focal = isVida ? String(slot.spec.focal_species_scientific || '').trim() : '';
        const useINat = Boolean(isVida && focal && /^[A-Z][a-z]+\s+[a-z]+/.test(focal));
        return runSearchQueries({
          env,
          queryEn: slot.spec.photo_query_en || `${titleEn} landscape`,
          queryEs: slot.spec.photo_query_es || titleEs,
          title: titleEs,
          wikidataId: slot.kind === 'cover' ? editorialContext.wikidata_id : null,
          useINat,
          focalSpecies: focal,
          entityKind
        });
      })
    );

    const biomeFallbackQuery = resolveBiomeLandscapeQuery(wwfBiomeCode, country);

    for (let i = 0; i < slotsToProcess.length; i++) {
      const slot = slotsToProcess[i];
      const headline = slot.kind === 'cover' ? slot.spec.title : slot.spec.headline;
      const expectedVisual = slot.spec.expected_visual_subject || headline;

      // Nivel 1
      let chosenCandidate = null;
      let verdict = null;
      const topL1 = filterCandidatesForSlot(level1Searches[i] || [], {
        usedUrls,
        requirePanoramic: slot.requirePanoramic,
        entityKind,
        currentSlug: slug,
        forbiddenOtherSlugs
      });
      if (topL1.length > 0) {
        verdict = await judgeCandidatesMultimodal({ env, candidates: topL1, headline, expectedVisual });
        if (verdict.approved) chosenCandidate = verdict.approved;
      }

      // Nivel 2 (rescate del mismo territorio con términos paisajísticos — prohibido contaminar con otros parques)
      if (!chosenCandidate) {
        const localLandscapeQuery = `${titleEs} ${country} landscape nature`.trim();
        const l2Cands = await runSearchQueries({
          env,
          queryEn: localLandscapeQuery,
          queryEs: `${titleEs} paisaje naturaleza`,
          title: titleEs,
          wikidataId: null,
          useINat: false,
          focalSpecies: '',
          entityKind
        });
        const topL2 = filterCandidatesForSlot(l2Cands, {
          usedUrls,
          requirePanoramic: slot.requirePanoramic,
          entityKind,
          currentSlug: slug,
          forbiddenOtherSlugs
        });
        if (topL2.length > 0) {
          verdict = await judgeCandidatesMultimodal({ env, candidates: topL2, headline, expectedVisual });
          if (verdict.approved) {
            chosenCandidate = verdict.approved;
            verdict.judge_mode = `level2_${verdict.judge_mode}`;
          }
        }
      }

      // Nivel 3 (RAG propio SOLO del mismo slug + Pexels por bioma sin contaminación de otros slugs)
      if (!chosenCandidate) {
        const ragRescue = await rescueFromOwnRagD1({
          db,
          bucket,
          currentSlug: slug,
          entityKind,
          usedR2Keys,
          requirePanoramic: slot.requirePanoramic
        });
        if (ragRescue) {
          chosenCandidate = ragRescue;
          verdict = {
            approved: ragRescue,
            caption_es: ragRescue.caption_es || expectedVisual,
            aesthetic_score: 7,
            coherence_score: 7,
            judge_mode: 'level3_rag_reuse'
          };
        } else if (env?.PEXELS_API_KEY) {
          const pexBiome = await fetchPexelsCandidates({ query: biomeFallbackQuery, env });
          const scoredBiome = scoreAndFilterCandidates(pexBiome, { entityKind: 'protected_area', title: titleEs });
          const biomeList = filterCandidatesForSlot(
            [...(scoredBiome.hero ? [scoredBiome.hero] : []), ...scoredBiome.magazinePool],
            {
              usedUrls,
              requirePanoramic: slot.requirePanoramic,
              entityKind,
              currentSlug: slug,
              forbiddenOtherSlugs
            }
          );
          if (biomeList.length > 0) {
            chosenCandidate = biomeList[0];
            verdict = {
              approved: biomeList[0],
              caption_es: expectedVisual,
              aesthetic_score: 7,
              coherence_score: 6,
              judge_mode: 'level3_pexels_biome'
            };
          }
        }
      }

      // Persistir en R2 bajo revistas/... + espejo público en parks/ o regions/
      let savedPhoto = null;
      if (chosenCandidate) {
        if (chosenCandidate.url) usedUrls.add(normalizeUrlKey(chosenCandidate.url));
        if (chosenCandidate.fromR2Key) usedR2Keys.add(chosenCandidate.fromR2Key);

        const saved = await saveSlotPhotoToR2({
          bucket,
          candidate: chosenCandidate,
          r2Folder: folderInfo.r2_folder,
          publicMirrorPrefix,
          fileStem: slot.fileStem
        });
        if (saved) {
          usedR2Keys.add(saved.r2_key);
          savedPhoto = {
            ...saved,
            caption_es: verdict?.caption_es || expectedVisual,
            aesthetic_score: verdict?.aesthetic_score ?? null,
            coherence_score: verdict?.coherence_score ?? null,
            judge_mode: verdict?.judge_mode || 'curated'
          };
          ragAssetsToIndex.push({
            slot: slot.ragSlot,
            r2_key: saved.r2_key,
            source_repo: saved.source_repo,
            source_url: saved.source_url,
            author: saved.author,
            license: saved.license,
            title_or_caption: savedPhoto.caption_es || headline,
            width: saved.width,
            height: saved.height,
            aspect_ratio: saved.aspect_ratio,
            layout_fit: slot.requirePanoramic ? 'spread_16_9' : saved.layout_fit || 'editorial_3_2',
            mime_type: saved.mime_type,
            byte_size: saved.bytes
          });
        }
      }

      // Asignar al slot (Nivel 4: fallback tipográfico limpio si savedPhoto === null)
      if (slot.kind === 'cover') {
        edition.cover.photo = savedPhoto;
        edition.cover.judge_mode = verdict?.judge_mode || 'none';
      } else {
        const sp = edition.spreads[slot.idx];
        sp.photo = savedPhoto;
        sp.judge_mode = verdict?.judge_mode || 'none';
        if (!savedPhoto && sp.id !== 'center_panoramic') {
          sp.layout_style = 'typographic_quote';
        }
      }
    }
  }

  edition.updated_at = new Date().toISOString();
  edition.generation_ms = Date.now() - startedAt;
  edition.r2_folder = folderInfo.r2_folder;
  edition.collection_type = folderInfo.collection_type;
  edition.park_scope = folderInfo.park_scope;
  edition.pages_count = 14;

  const photosCount = [edition.cover?.photo, ...edition.spreads.map((s) => s?.photo)].filter(Boolean).length;
  const coverR2Key = edition.cover?.photo?.r2_key || dossierRow?.hero_r2_key || null;
  const centerSpreadR2Key = edition.spreads[2]?.photo?.r2_key || null;
  const editionJson = JSON.stringify(edition, null, 2);

  // Etapa C: Persistencia permanente en 3 capas (R2 + D1 green_magazines + VECTORIZE_GREEN_MEDIA)
  const r2Writes = [];
  if (bucket) {
    r2Writes.push(
      bucket.put(`${folderInfo.r2_folder}edition.json`, editionJson, {
        httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'public, max-age=3600' }
      })
    );
    if (!textOnly) {
      r2Writes.push(
        bucket.put(
          `${folderInfo.r2_folder}manifest.json`,
          JSON.stringify(
            {
              slug,
              country,
              mode: edition.mode,
              collection_type: folderInfo.collection_type,
              park_scope: folderInfo.park_scope,
              r2_folder: folderInfo.r2_folder,
              public_mirror_prefix: publicMirrorPrefix,
              isbn_code: isbnMockup,
              pages_count: 14,
              photos_count: photosCount,
              generated_at: edition.updated_at,
              cover_r2_key: coverR2Key,
              center_spread_r2_key: centerSpreadR2Key,
              assets: ragAssetsToIndex
            },
            null,
            2
          ),
          {
            httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'public, max-age=3600' }
          }
        )
      );
    }
  }

  const magId = magazineRow?.id || `mag-${slug}-${Date.now().toString(36)}`;
  const magUpsert = db
    .prepare(
      `INSERT INTO green_magazines (
         id, slug, country, collection_type, park_scope, wwf_biome_code,
         title_es, subtitle_es, public_hub_es, volume_number, isbn_code,
         status, r2_folder, cover_r2_key, center_spread_r2_key,
         pages_count, photos_count, edition_json
       ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, 14, ?16, ?17)
       ON CONFLICT(slug) DO UPDATE SET
         country = excluded.country,
         collection_type = excluded.collection_type,
         park_scope = excluded.park_scope,
         wwf_biome_code = excluded.wwf_biome_code,
         title_es = excluded.title_es,
         subtitle_es = excluded.subtitle_es,
         public_hub_es = excluded.public_hub_es,
         isbn_code = COALESCE(green_magazines.isbn_code, excluded.isbn_code),
         r2_folder = excluded.r2_folder,
         cover_r2_key = COALESCE(excluded.cover_r2_key, green_magazines.cover_r2_key),
         center_spread_r2_key = COALESCE(excluded.center_spread_r2_key, green_magazines.center_spread_r2_key),
         pages_count = 14,
         photos_count = excluded.photos_count,
         edition_json = excluded.edition_json,
         updated_at = datetime('now')`
    )
    .bind(
      magId,
      slug,
      country,
      folderInfo.collection_type,
      folderInfo.park_scope,
      wwfBiomeCode,
      edition.cover.title || titleEs,
      edition.cover.subtitle || null,
      editorialContext.editorial_hook_es || edition.cover.eyebrow || null,
      1,
      isbnMockup,
      nodeRow?.publish_state === 'verde' ? 'publicada' : 'borrador',
      folderInfo.r2_folder,
      coverR2Key,
      centerSpreadR2Key,
      photosCount,
      editionJson
    )
    .run();

  const dossierMirror = dossierRow
    ? db
        .prepare(`UPDATE green_dossiers SET magazine_edition_json = ?2, updated_at = datetime('now') WHERE slug = ?1`)
        .bind(slug, editionJson)
        .run()
    : db
        .prepare(
          `INSERT INTO green_dossiers (
             id, slug, country, kind, title_es, title_en, wikidata_id, biome_id, vibe_theme,
             summary_md, dossier_json, publish_state, entity_kind, wwf_biome_code,
             editorial_hook_es, magazine_edition_json
           ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`
        )
        .bind(
          `dos-${slug}-${Date.now().toString(36)}`,
          slug,
          country,
          entityKind === 'protected_area' ? 'parque' : 'region',
          titleEs,
          titleEn,
          editorialContext.wikidata_id,
          nodeRow?.biome_id || null,
          nodeRow?.vibe_theme || 'forest',
          editorialContext.summary_md || titleEs,
          JSON.stringify({ facts: {}, layers: {} }),
          nodeRow?.publish_state || 'amarillo',
          entityKind,
          wwfBiomeCode,
          editorialContext.editorial_hook_es,
          editionJson
        )
        .run();

  await Promise.all([...r2Writes, magUpsert, dossierMirror]);

  // Indexar al vuelo en green_media_assets + VECTORIZE_GREEN_MEDIA
  let ragSummary = null;
  if (ragAssetsToIndex.length > 0) {
    try {
      ragSummary = await persistAndIndexGreenMedia({
        env,
        slug,
        country,
        nodeContext: {
          title_es: titleEs,
          editorial_hook_es: editorialContext.editorial_hook_es,
          country,
          entity_kind: entityKind,
          wwf_biome_code: wwfBiomeCode,
          biome_id: nodeRow?.biome_id || null
        },
        assets: ragAssetsToIndex,
        force: true
      });
    } catch {
      ragSummary = { error: 'rag_index_deferred' };
    }
  }

  return jsonResponse(
    {
      ok: true,
      slug,
      cached: false,
      mode: edition.mode,
      regenerated_spread_index: targetSpreadId ? spreadIndex : null,
      r2_folder: folderInfo.r2_folder,
      public_mirror_prefix: textOnly ? null : publicMirrorPrefix,
      collection_type: folderInfo.collection_type,
      park_scope: folderInfo.park_scope,
      isbn_code: isbnMockup,
      pages_count: 14,
      photos_count: photosCount,
      generation_ms: edition.generation_ms,
      rag_summary: ragSummary,
      edition
    },
    200,
    true
  );
}
