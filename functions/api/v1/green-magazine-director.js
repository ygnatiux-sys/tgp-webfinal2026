/**
 * functions/api/v1/green-magazine-director.js
 * Motor Editorial de Revista (Edición Magazine 10/10) para The Green Puzzle Project.
 * Protegido con isAuthorizedGrafoRequest. Aislado 100 % de DB_BENTO_GRAPH / VECTORIZE_GRAFO.
 *
 * Flujo:
 *  - Etapa A: Guionado Editorial (SMART -> FAST via geminiModels.js) con 1 tapa + 4 pliegos narrativos.
 *  - Etapa B: Búsqueda dirigida por pliego (greenMediaCascade.js) + Juez Visual Multimodal (FAST, inlineData <= 512px, timeout 6s + fallback determinista).
 *  - Etapa C: Persistencia en R2_GREEN_ASSETS (magazine-editions/<country>/<slug>/cover|p01..p04.<ext>) y DB_GREEN.green_dossiers.magazine_edition_json.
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

const SPREAD_IDS = ['territorio', 'geologia', 'vida', 'clima_luz'];
const SPREAD_CHAPTER_DEFAULTS = {
  territorio: 'El Territorio',
  geologia: 'Geología y Tiempo Profundo',
  vida: 'Vida Silvestre y Ecosistema',
  clima_luz: 'Agua, Luz y Estaciones'
};
const VALID_LAYOUTS = new Set([
  'photo_full_right',
  'photo_full_left',
  'editorial_panoramic',
  'typographic_quote'
]);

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

function isValidMagazineEdition(ed) {
  return Boolean(
    ed &&
      typeof ed === 'object' &&
      ed.cover &&
      typeof ed.cover.title === 'string' &&
      Array.isArray(ed.spreads) &&
      ed.spreads.length === 4
  );
}

function cleanFieldNotes(notes) {
  if (!Array.isArray(notes)) return [];
  const badValRe = /^(—|-|–|n\/d|n\/a|null|undefined|sin datos?|desconocid[oa]|no disponible)$/i;
  return notes
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      label: String(item.label || '').trim().slice(0, 48),
      value: String(item.value ?? '').trim().slice(0, 96)
    }))
    .filter((item) => item.label && item.value && !badValRe.test(item.value))
    .slice(0, 5);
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
  // Wikimedia Commons: usar thumb de 480px para que el Juez Multimodal sea instantáneo y liviano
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
// ETAPA A — PROMPT DE GUIONADO EDITORIAL (SMART -> FAST)
// ============================================================================

function buildEditionPrompt({ context, targetSpreadId = null }) {
  const factsLines = [
    `Título: ${context.title_es} (${context.title_en || context.title_es})`,
    `País: ${context.country}`,
    `Tipo científico (entity_kind): ${context.entity_kind}`,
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
      ? `Nodos vecinos conectados: ${context.neighbors.map((n) => `${n.title_es} (${n.slug})`).join(', ')}`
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
    return [
      'Eres el Director Editorial de The Green Puzzle Project (estética documental National Geographic / Kinfolk en español sobrio y preciso).',
      'CERO clichés turísticos ("paraíso escondido", "joya oculta", "mágico", "imperdible", "en el corazón de").',
      'RIGOR FACTUAL: usa solo datos verificables del contexto; en field_notes PROHIBIDO incluir guiones "—", "N/D" o valores vacíos.',
      '',
      `DATOS DEL TERRITORIO:\n${factsLines}`,
      sourceBlock ? `\n${sourceBlock}` : '',
      '',
      `REGENERA ÚNICAMENTE EL PLIEGO "${targetSpreadId}" (${SPREAD_CHAPTER_DEFAULTS[targetSpreadId] || targetSpreadId}).`,
      'DEVOLVÉ EXCLUSIVAMENTE UN OBJETO JSON RFC 8259 VÁLIDO CON ESTA ESTRUCTURA:',
      '{',
      `  "id": "${targetSpreadId}",`,
      `  "chapter_label": "${SPREAD_CHAPTER_DEFAULTS[targetSpreadId] || targetSpreadId}",`,
      '  "headline": "Titular editorial sobrio y evocador (5-10 palabras)",',
      '  "lead_quote": "Frase de apertura documental de 1-2 líneas",',
      '  "body_paragraphs": ["Párrafo 1 (65-85 palabras)", "Párrafo 2 (65-85 palabras)", "Párrafo 3 opcional (40-60 palabras)"],',
      '  "field_notes": [{ "label": "Dato real", "value": "Valor real verificable" }],',
      '  "layout_style": "photo_full_right | photo_full_left | editorial_panoramic | typographic_quote",',
      '  "photo_query_en": "Búsqueda precisa en inglés para fotografía documental del tema de este pliego",',
      '  "photo_query_es": "Búsqueda precisa en español para este pliego",',
      '  "expected_visual_subject": "Descripción concreta de qué debe verse en la foto de este pliego",',
      targetSpreadId === 'vida'
        ? '  "focal_species_scientific": "Nombre científico binomial real característico del lugar o null"'
        : '  "focal_species_scientific": null',
      '}'
    ].join('\n');
  }

  return [
    'Eres el Director Editorial de The Green Puzzle Project (estética documental National Geographic / Kinfolk en español sobrio, literario y científicamente riguroso).',
    'REGLAS INNEGOCIABLES:',
    '- CERO clichés turísticos ("paraíso escondido", "joya oculta", "mágico", "imperdible", "experiencia inolvidable", "en el corazón de").',
    '- Cada uno de los 4 pliegos DEBE tener 2 a 3 párrafos ricos (160-220 palabras totales por pliego) y un ángulo distinto.',
    '- field_notes: SOLO datos reales no nulos (ej. Altitud, Superficie, Ecorregión, Formación geológica, Clima). PROHIBIDO poner "—", "N/D" o null.',
    '- photo_query_en / photo_query_es: consultas específicas y paisajísticas distintas para tapa y cada pliego (evitar fotos genéricas repetidas).',
    '- En el pliego "vida", incluir "focal_species_scientific" con una especie emblemática real del lugar (binomial en latín) si consta.',
    '',
    `DATOS DEL TERRITORIO:\n${factsLines}`,
    sourceBlock ? `\n${sourceBlock}` : '',
    '',
    'DEVOLVÉ ÚNICAMENTE UN OBJETO JSON RFC 8259 VÁLIDO CON ESTA ESTRUCTURA EXACTA:',
    '{',
    '  "cover": {',
    '    "eyebrow": "Hub editorial sobrio (ej. TIERRAS ÁRIDAS Y SALARES)",',
    '    "title": "Título editorial monumental",',
    '    "deck": "Bajada de 1-2 líneas que condense la tensión geológica y viva del lugar",',
    '    "edition_label": "THE GREEN PUZZLE · EDICIÓN DE CAMPO",',
    '    "photo_query_en": "Consulta en inglés para fotografía icónica de portada",',
    '    "photo_query_es": "Consulta en español para portada",',
    '    "expected_visual_subject": "Paisaje icónico que debe mostrar la portada",',
    '    "orientation": "vertical"',
    '  },',
    '  "spreads": [',
    '    {',
    '      "id": "territorio",',
    '      "chapter_label": "El Territorio",',
    '      "headline": "...",',
    '      "lead_quote": "...",',
    '      "body_paragraphs": ["...", "..."],',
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
    '      "body_paragraphs": ["...", "..."],',
    '      "field_notes": [{ "label": "...", "value": "..." }],',
    '      "layout_style": "editorial_panoramic",',
    '      "photo_query_en": "...",',
    '      "photo_query_es": "...",',
    '      "expected_visual_subject": "..."',
    '    },',
    '    {',
    '      "id": "vida",',
    '      "chapter_label": "Vida Silvestre y Ecosistema",',
    '      "headline": "...",',
    '      "lead_quote": "...",',
    '      "body_paragraphs": ["...", "..."],',
    '      "field_notes": [{ "label": "...", "value": "..." }],',
    '      "layout_style": "photo_full_left",',
    '      "focal_species_scientific": "Binomial real o null",',
    '      "photo_query_en": "...",',
    '      "photo_query_es": "...",',
    '      "expected_visual_subject": "..."',
    '    },',
    '    {',
    '      "id": "clima_luz",',
    '      "chapter_label": "Agua, Luz y Estaciones",',
    '      "headline": "...",',
    '      "lead_quote": "...",',
    '      "body_paragraphs": ["...", "..."],',
    '      "field_notes": [{ "label": "...", "value": "..." }],',
    '      "layout_style": "editorial_panoramic",',
    '      "photo_query_en": "...",',
    '      "photo_query_es": "...",',
    '      "expected_visual_subject": "..."',
    '    }',
    '  ],',
    '  "colophon": {',
    '    "closing_note": "Nota final editorial de 1-2 oraciones",',
    '    "conservation_status": "Estado de conservación verificable o breve síntesis institucional",',
    '    "related_slugs": ["slug-vecino"]',
    '  }',
    '}'
  ].join('\n');
}

// ============================================================================
// ETAPA B — BÚSQUEDA DIRIGIDA + JUEZ VISUAL MULTIMODAL (FAST)
// ============================================================================

async function searchCandidatesForSlot({ env, slotSpec, context, isVidaSlot }) {
  const qEn = String(slotSpec.photo_query_en || context.title_en || context.title_es || '').trim();
  const qEs = String(slotSpec.photo_query_es || context.title_es || '').trim();
  const focalSpecies = isVidaSlot ? String(slotSpec.focal_species_scientific || '').trim() : '';
  const useINat = Boolean(isVidaSlot && focalSpecies && /^[A-Z][a-z]+\s+[a-z]+/.test(focalSpecies));

  const tasks = [
    fetchWikimediaCandidates({
      title: focalSpecies || context.title_es,
      query: qEn || qEs,
      wikidataId: slotSpec.isCover ? context.wikidata_id : null
    }),
    fetchNasaCandidates({ query: qEn || context.title_es }),
    fetchOpenverseCandidates({ query: qEn || qEs, env })
  ];

  // Sumar Pexels en paralelo al pool primario cuando PEXELS_API_KEY está configurada
  if (env?.PEXELS_API_KEY) {
    tasks.push(fetchPexelsCandidates({ query: qEn || qEs, env }));
  }

  if (useINat) {
    tasks.push(fetchINaturalistCandidates({ query: focalSpecies, lat: null, lng: null }));
  }

  const settled = await Promise.allSettled(tasks);
  const raw = [];
  for (const r of settled) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) raw.push(...r.value);
  }

  const entityKindForFilter = useINat ? 'taxon' : context.entity_kind || 'protected_area';
  let scored = scoreAndFilterCandidates(raw, { entityKind: entityKindForFilter, title: context.title_es });

  if (scored.magazinePool.length < 3 && env?.UNSPLASH_ACCESS_KEY) {
    const fb = await Promise.allSettled([fetchUnsplashCandidates({ query: qEn || qEs, env })]);
    for (const r of fb) {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) raw.push(...r.value);
    }
    scored = scoreAndFilterCandidates(raw, { entityKind: entityKindForFilter, title: context.title_es });
  }

  const combined = [];
  if (scored.hero) combined.push(scored.hero);
  combined.push(...scored.magazinePool);
  return combined;
}

async function judgeCandidatesMultimodal({ env, candidates, headline, expectedVisual }) {
  if (!candidates.length) {
    return { approved: null, judge_mode: 'no_candidates', reason: 'Sin candidatos válidos' };
  }

  // Descargar hasta 3 miniaturas livianas (<= 650 KB) en paralelo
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

  // Si no se pudo bajar ninguna miniatura, usar fallback determinista seguro
  if (loadedThumbs.length === 0) {
    const fallbackCand = candidates[0];
    if (fallbackCand && Number(fallbackCand.width || 0) >= 1200) {
      return {
        approved: fallbackCand,
        caption_es: expectedVisual || headline,
        aesthetic_score: null,
        coherence_score: null,
        judge_mode: 'deterministic_fallback',
        reason: 'Miniaturas no accesibles para visión; respaldo determinista >=1200px'
      };
    }
    return { approved: null, judge_mode: 'no_thumb', reason: 'Miniaturas inaccesibles' };
  }

  const parts = [
    {
      text: [
        'Eres el Editor de Fotografía de una revista documental de naturaleza (estilo National Geographic / Kinfolk).',
        `Titular del pliego: "${headline}"`,
        `Sujeto visual esperado: "${expectedVisual}"`,
        `Se adjuntan ${loadedThumbs.length} fotografías candidatas numeradas de 0 a ${loadedThumbs.length - 1}.`,
        'Evalúa calidad fotográfica (luz, composición, nitidez, ausencia de marcas de agua/carteles/turistas) y coherencia estricta con el sujeto visual esperado.',
        'DEVOLVÉ ÚNICAMENTE JSON RFC 8259:',
        '{ "best_index": 0, "aesthetic_score_1_to_10": 8, "coherence_score_1_to_10": 8, "reject_reason": null, "caption_es": "Pie de foto editorial sobrio de 1 línea en español" }'
      ].join('\n')
    }
  ];

  for (const item of loadedThumbs) {
    parts.push({
      inlineData: {
        mimeType: item.mimeType,
        data: item.base64
      }
    });
  }

  try {
    const res = await fetchGeminiWithFallback(
      env,
      'FAST',
      { contents: [{ role: 'user', parts }] },
      { responseMimeType: 'application/json', maxOutputTokens: 320 },
      { timeoutMs: 6000 }
    );
    const verdict = extractGeminiJson(res.data);
    if (!verdict || typeof verdict !== 'object') {
      throw new Error('Veredicto multimodal inválido');
    }

    const bestIdx = Number(verdict.best_index);
    const aesthetic = Number(verdict.aesthetic_score_1_to_10 || 0);
    const coherence = Number(verdict.coherence_score_1_to_10 || 0);
    const chosen = loadedThumbs[bestIdx];

    if (chosen && aesthetic >= 7 && coherence >= 7) {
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
      reason: String(verdict.reject_reason || `Puntaje insuficiente (estética=${aesthetic}, coherencia=${coherence})`).slice(0, 180)
    };
  } catch (err) {
    // Fallback determinista si Gemini Visión da timeout / error
    const fallbackCand = loadedThumbs[0]?.candidate || candidates[0];
    if (fallbackCand && Number(fallbackCand.width || 0) >= 1200) {
      return {
        approved: fallbackCand,
        caption_es: expectedVisual || headline,
        aesthetic_score: null,
        coherence_score: null,
        judge_mode: 'deterministic_fallback',
        reason: `Fallback determinista (${err?.message || 'vision_timeout'})`
      };
    }
    return {
      approved: null,
      judge_mode: 'vision_error',
      reason: err?.message || 'Error en juez multimodal'
    };
  }
}

async function saveEditionPhotoToR2(bucket, candidate, { country, slug, fileStem }) {
  if (!bucket || !candidate?.url) return null;
  const dl = await fetchImageBuffer(candidate.url, 6000, 15 * 1024 * 1024);
  if (!dl) return null;
  const ext = inferExt(dl.contentType, candidate.url);
  const r2Key = `magazine-editions/${country}/${slug}/${fileStem}.${ext}`;

  await bucket.put(r2Key, dl.buffer, {
    httpMetadata: {
      contentType: dl.contentType,
      cacheControl: 'public, max-age=31536000, immutable'
    },
    customMetadata: {
      source_repo: String(candidate.source_repo || ''),
      author: String(candidate.author || ''),
      license: String(candidate.license || ''),
      source_url: String(candidate.source_url || candidate.url || ''),
      width: String(candidate.width || ''),
      height: String(candidate.height || '')
    }
  });

  return {
    r2_key: r2Key,
    source_repo: candidate.source_repo || 'wikimedia',
    author: candidate.author || 'Archivo editorial',
    license: candidate.license || 'CC BY-SA 4.0',
    source_url: candidate.source_url || candidate.url,
    width: candidate.width || null,
    height: candidate.height || null,
    aspect_ratio: candidate.aspect_ratio || null,
    layout_fit: candidate.layout_fit || null,
    bytes: dl.bytes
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
  const hasSpreadIndex = body?.spreadIndex !== undefined && body?.spreadIndex !== null;
  const spreadIndex = hasSpreadIndex ? Number(body.spreadIndex) : null;

  if (!slug) {
    return jsonResponse({ ok: false, error: 'Falta parámetro slug.' }, 400, true);
  }
  if (hasSpreadIndex && (!Number.isInteger(spreadIndex) || spreadIndex < 0 || spreadIndex > 3)) {
    return jsonResponse({ ok: false, error: 'spreadIndex debe ser un entero entre 0 y 3.' }, 400, true);
  }

  const [nodeRow, dossierRow] = await Promise.all([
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
      .first()
  ]);

  if (!nodeRow && !dossierRow) {
    return jsonResponse({ ok: false, error: 'Nodo o dossier no encontrado en DB_GREEN.' }, 404, true);
  }

  const existingEdition = safeJsonParse(dossierRow?.magazine_edition_json, null);

  // Candado de caché: devolver edición guardada si existe, no hay force y no se pidió regenerar 1 pliego
  if (isValidMagazineEdition(existingEdition) && !force && !hasSpreadIndex) {
    return jsonResponse(
      {
        ok: true,
        slug,
        cached: true,
        edition: existingEdition
      },
      200,
      true
    );
  }

  // Cargar vecinos a 1 salto
  let neighbors = [];
  if (nodeRow?.id) {
    const nbRes = await db
      .prepare(
        `SELECT id, slug, title_es, country_es, category
         FROM nodes
         WHERE id != ?1
           AND (
             id IN (SELECT target_id FROM edges WHERE source_id = ?1)
             OR id IN (SELECT source_id FROM edges WHERE target_id = ?1)
           )
         LIMIT 12`
      )
      .bind(nodeRow.id)
      .all();
    neighbors = nbRes?.results || [];
  }

  const dossierParsed = safeJsonParse(dossierRow?.dossier_json, {});
  const facts = dossierParsed?.facts || {};
  const layersObj = dossierParsed?.layers || {};
  const layersText = Object.entries(layersObj)
    .filter(([, v]) => Boolean(v && String(v).trim()))
    .map(([k, v]) => `${k}: ${String(v).trim()}`)
    .join('\n');

  const country = slugify(dossierRow?.country || nodeRow?.country_es || 'global').slice(0, 20) || 'global';
  const titleEs = dossierRow?.title_es || nodeRow?.title_es || slug;
  const titleEn = dossierRow?.title_en || nodeRow?.title_en || titleEs;
  const editorialContext = {
    slug,
    country,
    title_es: titleEs,
    title_en: titleEn,
    entity_kind: dossierRow?.entity_kind || nodeRow?.entity_kind || 'protected_area',
    wwf_biome_code: dossierRow?.wwf_biome_code || nodeRow?.wwf_biome_code || null,
    ecoregion_id: nodeRow?.ecoregion_id || null,
    iucn_category: nodeRow?.iucn_category || null,
    editorial_hook_es: dossierRow?.editorial_hook_es || nodeRow?.editorial_hook_es || null,
    wikidata_id: dossierRow?.wikidata_id || nodeRow?.wikidata_id || null,
    lat: nodeRow && (Number(nodeRow.lat) !== 0 || Number(nodeRow.lng) !== 0) ? Number(nodeRow.lat) : null,
    lng: nodeRow && (Number(nodeRow.lat) !== 0 || Number(nodeRow.lng) !== 0) ? Number(nodeRow.lng) : null,
    elevation_m: nodeRow?.elevation_m ?? null,
    area_km2: facts.area_km2 || null,
    established_year: facts.established_year || null,
    unesco: Boolean(facts.unesco || nodeRow?.unesco_id),
    summary_md: dossierRow?.summary_md || nodeRow?.summary_es || '',
    layers_text: layersText,
    neighbors
  };

  const startedAt = Date.now();
  const targetSpreadId = hasSpreadIndex && isValidMagazineEdition(existingEdition) ? SPREAD_IDS[spreadIndex] : null;

  // Etapa A: Guionado Editorial con SMART -> FAST
  let scriptRaw;
  let scriptModel = 'unknown';
  try {
    const prompt = buildEditionPrompt({ context: editorialContext, targetSpreadId });
    const gemRes = await fetchGeminiWithFallback(
      env,
      'SMART',
      { contents: [{ role: 'user', parts: [{ text: prompt }] }] },
      { responseMimeType: 'application/json', maxOutputTokens: targetSpreadId ? 1400 : 4200 },
      { timeoutMs: 25000 }
    );
    scriptModel = gemRes.model || 'SMART';
    scriptRaw = extractGeminiJson(gemRes.data);
    if (!scriptRaw || typeof scriptRaw !== 'object') {
      return jsonResponse({ ok: false, error: 'Gemini devolvió un guion editorial vacío o malformado.' }, 502, true);
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: `Error generando guion editorial: ${err?.message || err}` }, 502, true);
  }

  // Normalizar estructura de guion
  const normalizeSpreadScript = (rawSp, idx) => {
    const spId = SPREAD_IDS[idx] || String(rawSp?.id || `pliego_${idx + 1}`);
    const rawLayout = String(rawSp?.layout_style || '').trim();
    const layoutStyle = VALID_LAYOUTS.has(rawLayout)
      ? rawLayout
      : idx % 2 === 0
        ? 'photo_full_right'
        : 'editorial_panoramic';
    const bodyParagraphs = Array.isArray(rawSp?.body_paragraphs)
      ? rawSp.body_paragraphs.map((p) => String(p || '').trim()).filter(Boolean).slice(0, 3)
      : [];
    return {
      id: spId,
      chapter_label: String(rawSp?.chapter_label || SPREAD_CHAPTER_DEFAULTS[spId] || spId).trim(),
      headline: String(rawSp?.headline || titleEs).trim(),
      lead_quote: String(rawSp?.lead_quote || '').trim(),
      body_paragraphs: bodyParagraphs.length > 0 ? bodyParagraphs : [editorialContext.summary_md || titleEs],
      field_notes: cleanFieldNotes(rawSp?.field_notes),
      layout_style: layoutStyle,
      focal_species_scientific:
        spId === 'vida' && rawSp?.focal_species_scientific
          ? String(rawSp.focal_species_scientific).trim().slice(0, 120)
          : null,
      photo_query_en: String(rawSp?.photo_query_en || titleEn).trim(),
      photo_query_es: String(rawSp?.photo_query_es || titleEs).trim(),
      expected_visual_subject: String(rawSp?.expected_visual_subject || rawSp?.headline || titleEs).trim()
    };
  };

  let edition;
  if (targetSpreadId && isValidMagazineEdition(existingEdition)) {
    edition = JSON.parse(JSON.stringify(existingEdition));
    edition.spreads[spreadIndex] = normalizeSpreadScript(scriptRaw, spreadIndex);
  } else {
    const rawCover = scriptRaw.cover || {};
    const rawSpreads = Array.isArray(scriptRaw.spreads) ? scriptRaw.spreads : [];
    const spreadsNorm = SPREAD_IDS.map((spId, idx) => {
      const found = rawSpreads.find((s) => s?.id === spId) || rawSpreads[idx] || {};
      return normalizeSpreadScript(found, idx);
    });
    edition = {
      version: 1,
      slug,
      country,
      generated_at: new Date().toISOString(),
      script_model: scriptModel,
      cover: {
        eyebrow: String(rawCover.eyebrow || editorialContext.editorial_hook_es || 'ATLAS VERDE').trim(),
        title: String(rawCover.title || titleEs).trim(),
        deck: String(rawCover.deck || editorialContext.summary_md.slice(0, 180) || titleEs).trim(),
        edition_label: String(rawCover.edition_label || 'THE GREEN PUZZLE · EDICIÓN DE CAMPO').trim(),
        photo_query_en: String(rawCover.photo_query_en || `${titleEn} landscape`).trim(),
        photo_query_es: String(rawCover.photo_query_es || titleEs).trim(),
        expected_visual_subject: String(rawCover.expected_visual_subject || rawCover.title || titleEs).trim(),
        orientation: 'vertical',
        photo: null
      },
      spreads: spreadsNorm,
      colophon: {
        closing_note: String(scriptRaw?.colophon?.closing_note || '').trim(),
        conservation_status: String(scriptRaw?.colophon?.conservation_status || '').trim(),
        related_slugs: Array.isArray(scriptRaw?.colophon?.related_slugs)
          ? scriptRaw.colophon.related_slugs.map((s) => slugify(s)).filter(Boolean)
          : neighbors.map((n) => n.slug)
      }
    };
  }

  // Etapa B: Búsqueda dirigida + Juez Visual Multimodal en paralelo controlado
  const slotsToProcess = targetSpreadId
    ? [{ kind: 'spread', idx: spreadIndex, spec: edition.spreads[spreadIndex], fileStem: `p0${spreadIndex + 1}` }]
    : [
        { kind: 'cover', idx: -1, spec: { ...edition.cover, isCover: true }, fileStem: 'cover' },
        ...edition.spreads.map((sp, idx) => ({ kind: 'spread', idx, spec: sp, fileStem: `p0${idx + 1}` }))
      ];

  // Búsqueda en paralelo para todos los slots a procesar
  const searchResults = await Promise.all(
    slotsToProcess.map((slot) =>
      searchCandidatesForSlot({
        env,
        slotSpec: slot.spec,
        context: editorialContext,
        isVidaSlot: slot.kind === 'spread' && slot.spec.id === 'vida'
      })
    )
  );

  // Deduplicación entre pliegos (y contra fotos ya usadas en otros pliegos si regeneramos solo 1)
  const usedUrls = new Set();
  if (targetSpreadId && isValidMagazineEdition(existingEdition)) {
    if (existingEdition.cover?.photo?.source_url) usedUrls.add(normalizeUrlKey(existingEdition.cover.photo.source_url));
    existingEdition.spreads.forEach((sp, i) => {
      if (i !== spreadIndex && sp?.photo?.source_url) usedUrls.add(normalizeUrlKey(sp.photo.source_url));
    });
  }

  const slotCandidateLists = searchResults.map((cands) => {
    const uniqueTop3 = [];
    for (const c of cands) {
      const k = normalizeUrlKey(c.url);
      if (usedUrls.has(k)) continue;
      usedUrls.add(k);
      uniqueTop3.push(c);
      if (uniqueTop3.length >= 3) break;
    }
    return uniqueTop3;
  });

  // Juez Multimodal + Guardado en R2 en paralelo para los slots seleccionados
  const curatedSlots = await Promise.all(
    slotsToProcess.map(async (slot, i) => {
      const top3 = slotCandidateLists[i] || [];
      const headline = slot.kind === 'cover' ? slot.spec.title : slot.spec.headline;
      const expectedVisual = slot.spec.expected_visual_subject || headline;

      const verdict = await judgeCandidatesMultimodal({
        env,
        candidates: top3,
        headline,
        expectedVisual
      });

      if (!verdict.approved) {
        return { slot, photo: null, verdict };
      }

      const saved = await saveEditionPhotoToR2(bucket, verdict.approved, {
        country,
        slug,
        fileStem: slot.fileStem
      });

      if (!saved) {
        return { slot, photo: null, verdict: { ...verdict, reason: 'Error al persistir en R2' } };
      }

      return {
        slot,
        photo: {
          ...saved,
          caption_es: verdict.caption_es || expectedVisual,
          aesthetic_score: verdict.aesthetic_score,
          coherence_score: verdict.coherence_score,
          judge_mode: verdict.judge_mode
        },
        verdict
      };
    })
  );

  for (const res of curatedSlots) {
    if (res.slot.kind === 'cover') {
      edition.cover.photo = res.photo;
      edition.cover.judge_mode = res.verdict.judge_mode;
    } else {
      const sp = edition.spreads[res.slot.idx];
      if (res.photo) {
        sp.photo = res.photo;
        sp.judge_mode = res.verdict.judge_mode;
      } else {
        sp.photo = null;
        sp.layout_style = 'typographic_quote';
        sp.judge_mode = res.verdict.judge_mode;
      }
    }
  }

  edition.updated_at = new Date().toISOString();
  edition.generation_ms = Date.now() - startedAt;

  // Etapa C: Persistir en DB_GREEN.green_dossiers.magazine_edition_json (creando fila mínima si faltaba)
  const editionJson = JSON.stringify(edition);
  if (dossierRow) {
    await db
      .prepare(
        `UPDATE green_dossiers
         SET magazine_edition_json = ?2,
             updated_at = datetime('now')
         WHERE slug = ?1`
      )
      .bind(slug, editionJson)
      .run();
  } else {
    const newId = `dos-${slug}-${Date.now().toString(36)}`;
    const fallbackKind = editorialContext.entity_kind === 'protected_area' ? 'parque' : 'region';
    await db
      .prepare(
        `INSERT INTO green_dossiers (
           id, slug, country, kind, title_es, title_en, wikidata_id, biome_id, vibe_theme,
           summary_md, dossier_json, publish_state, entity_kind, wwf_biome_code,
           editorial_hook_es, magazine_edition_json
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`
      )
      .bind(
        newId,
        slug,
        country,
        fallbackKind,
        titleEs,
        titleEn,
        editorialContext.wikidata_id,
        nodeRow?.biome_id || null,
        nodeRow?.vibe_theme || 'forest',
        editorialContext.summary_md || titleEs,
        JSON.stringify({ facts: {}, layers: {} }),
        nodeRow?.publish_state || 'amarillo',
        editorialContext.entity_kind,
        editorialContext.wwf_biome_code,
        editorialContext.editorial_hook_es,
        editionJson
      )
      .run();
  }

  return jsonResponse(
    {
      ok: true,
      slug,
      cached: false,
      regenerated_spread_index: targetSpreadId ? spreadIndex : null,
      generation_ms: edition.generation_ms,
      edition
    },
    200,
    true
  );
}
