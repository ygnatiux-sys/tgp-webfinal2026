/**
 * functions/api/v1/green-ingest.js
 * Destino secundario aislado: The Green Puzzle Project (tgreenp-db + tgreenp-assets).
 * Ingesta automática directa con semáforo binario ('verde' | 'amarillo'), sin cola de staging.
 * CERO llamadas a DB_BENTO_GRAPH, VECTORIZE_GRAFO, R2_PRIVATE_VAULT o Turso.
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';
import { fetchGeminiWithFallback } from '../../_shared/geminiModels.js';
import { detectStandaloneOrPrimaryUrl, fetchAndExtractArticleFromUrl } from '../../_shared/urlExtractor.js';

const GREEN_PUBLIC_BASE = 'https://green.thegreatpuzzleproject.com';
const VALID_KINDS = new Set(['parque', 'region', 'bioma']);
const VALID_CATEGORIES = new Set(['natural', 'archeo', 'mixed', 'hard_geo', 'marine']);
const VALID_VIBES = new Set(['forest', 'archeo', 'reef', 'ice', 'savanna']);
const VALID_RELATIONS = new Set(['same_biome', 'geological_twin', 'cultural_corridor', 'expedition_next']);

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

function extractJsonFromText(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {}
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {}
  }
  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
  if (first >= 0 && last > first) {
    try {
      return JSON.parse(raw.slice(first, last + 1));
    } catch {}
  }
  return null;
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

function inferKindFromTitle(title) {
  const t = String(title || '').toLowerCase();
  if (/(parque\s+nacional|reserva\s+natural|monumento\s+natural|santuario|parque\s+provincial)/i.test(t)) {
    return 'parque';
  }
  if (/(bioma|ecorregi[oó]n|selva\s+|estepa\s+|bosque\s+andino|humedal|arrecife)/i.test(t)) {
    return 'bioma';
  }
  if (/(sierra|sierras|cordillera|meseta|cuenca|valle|puna|chaco|pampa|patagonia|regi[oó]n|altiplan)/i.test(t)) {
    return 'region';
  }
  return 'parque';
}

function buildGreenPrompt(cleanText, hints = {}) {
  const allowedBiomes = Array.isArray(hints.allowedBiomes) ? hints.allowedBiomes.filter(Boolean) : [];
  const isAutoKind = !hints.kind || hints.kind === 'auto';
  const hintLines = [
    hints.country ? `- País sugerido (ISO2 o código corto): ${hints.country}` : '',
    isAutoKind
      ? '- Tipo (kind): AUTO — clasificá con rigor entre "parque" (área protegida puntual), "region" (sistema serrano, meseta, cuenca o región geográfica amplia; JAMÁS etiquetar una sierra o región como "parque") o "bioma" (ecosistema/ecorregión).'
      : `- Tipo sugerido (kind): ${hints.kind}`,
    hints.regionHint ? `- Región / contexto: ${hints.regionHint}` : '',
    hints.wikidata_id ? `- Wikidata REAL verificado: ${hints.wikidata_id} (úsalo en dossier y nodo principal)` : '',
    hints.lat !== null && hints.lng !== null
      ? `- Coordenadas REALES verificadas: lat=${hints.lat}, lng=${hints.lng} (úsalas en el nodo principal)`
      : '',
    hints.elevation_m !== null && hints.elevation_m !== undefined
      ? `- Altitud REAL verificada: ${hints.elevation_m} m`
      : '',
    allowedBiomes.length > 0
      ? `- LISTA CERRADA DE biome_id EXISTENTES EN DB_GREEN: ${allowedBiomes.join(', ')}. Regla estricta: elegí el biome_id más fiel de esta lista según la ecorregión real del lugar; PROHIBIDO asignar "andes-patagonicos" a regiones no patagónicas como Sierras Pampeanas, Chaco, Monte, Espinal, Pampa o Cuyo.`
      : ''
  ]
    .filter(Boolean)
    .join('\n');

  return [
    'Eres el editor científico y cartográfico de The Green Puzzle Project (atlas documental de naturaleza, geología, biomas y áreas protegidas).',
    'TONO EDITORIAL: documental, sereno, preciso y sobrio, al estilo de una guía de campo naturalista en español rioplatense/neutro limpio. PROHIBIDO copiar párrafos literales del texto fuente.',
    'CLICHÉS ESTRICTAMENTE PROHIBIDOS: jamás uses "paraíso escondido", "joya oculta", "en el corazón de", "mágico", "imperdible", "experiencia inolvidable", "sumergite en", "sin lugar a dudas" ni "destino único".',
    'RIGOR FACTUAL ABSOLUTO: NO inventes superficies (area_km2), años de creación (established_year), altitudes (elevation_m), coordenadas (lat/lng), códigos wikidata_id ni especies que no figuren en el texto fuente o en los datos verificados. Si falta un dato, devolvé null.',
    'CALIDAD DE LAS 5 CAPAS: cada una de las 5 claves de dossier.layers (geologia, clima_hidrologia, biodiversidad, presencia_humana, amenazas_y_futuro) debe tener prosa sustantiva y concreta (apuntá a 45-90 palabras por capa basadas en el insumo).',
    'ARISTAS CORTAS: las etiquetas label_es y label_en de edges deben tener como MÁXIMO 3 palabras.',
    '',
    hintLines ? `DATOS VERIFICADOS DEL ORIGEN:\n${hintLines}\n` : '',
    'DEVOLVÉ ÚNICAMENTE UN OBJETO JSON RFC 8259 VÁLIDO CON ESTA ESTRUCTURA EXACTA:',
    '{',
    '  "dossier": {',
    '    "slug": "slug-corto-sin-tildes",',
    '    "country": "ar | cl | br | pe | bo | ec | co | uy | py | ve | mx | ...",',
    '    "kind": "parque | region | bioma",',
    '    "title_es": "Título editorial en español",',
    '    "title_en": "Editorial title in English",',
    '    "wikidata_id": "Q... o null",',
    '    "biome_id": "slug exacto de la lista cerrada de biome_id según ecorregión real",',
    '    "vibe_theme": "forest | archeo | reef | ice | savanna",',
    '    "summary_md": "Síntesis editorial original de 2-3 párrafos en Markdown sobrio.",',
    '    "facts": { "area_km2": null, "elevation_range_m": null, "established_year": null, "unesco": false },',
    '    "hero": { "eyebrow": "PAÍS · BIOMA", "caption_es": "Bajada breve" },',
    '    "layers": {',
    '      "geologia": "Síntesis geológica / relieve",',
    '      "clima_hidrologia": "Clima y cuencas",',
    '      "biodiversidad": "Especies y ecosistemas clave",',
    '      "presencia_humana": "Pueblos, historia o conservación",',
    '      "amenazas_y_futuro": "Presiones ambientales y estado"',
    '    },',
    '    "crossLinks": []',
    '  },',
    '  "nodes": [',
    '    {',
    '      "slug": "slug-del-nodo-principal-igual-al-dossier",',
    '      "wikidata_id": "Q... o null",',
    '      "title_es": "Nombre en español",',
    '      "title_en": "Name in English",',
    '      "continent": "South America | North America | Europe | Asia | Africa | Oceania | Antarctica",',
    '      "country_es": "Argentina",',
    '      "country_en": "Argentina",',
    '      "category": "natural | archeo | mixed | hard_geo | marine",',
    '      "biome_id": "slug-bioma",',
    '      "vibe_theme": "forest | archeo | reef | ice | savanna",',
    '      "lat": -41.0 o null,',
    '      "lng": -71.5 o null,',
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
    '      "relation_type": "same_biome | geological_twin | cultural_corridor | expedition_next",',
    '      "label_es": "Etiqueta breve en español",',
    '      "label_en": "Short English label",',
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

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestPost({ request, env }) {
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

  const rawInput = String(body?.rawText || '').trim();
  const captures = Array.isArray(body?.captures) ? body.captures.slice(0, 10) : [];
  if (!rawInput && captures.length === 0) {
    return jsonResponse({ ok: false, semaforo: 'rojo', error: 'Pegá una URL, texto o adjuntá imágenes.' }, 400, true);
  }

  // Paso 1: Si contiene URL, extraer contenido real (con fast-path MediaWiki si aplica)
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

  // Paso 2: Consultar lista cerrada de biome_id reales en DB_GREEN + Llamada a Gemini SMART (fallback automático a FAST)
  let allowedBiomes = [];
  try {
    const bRes = await db
      .prepare(`SELECT DISTINCT biome_id FROM nodes WHERE biome_id IS NOT NULL AND trim(biome_id) != '' ORDER BY biome_id ASC`)
      .all();
    allowedBiomes = (bRes?.results || []).map((r) => String(r.biome_id || '').trim()).filter(Boolean);
  } catch {
    allowedBiomes = [];
  }

  const requestedKind = body?.kind ? String(body.kind).trim().toLowerCase() : 'auto';
  const prompt = buildGreenPrompt(effectiveText, {
    country: body?.country ? String(body.country).trim().toLowerCase() : '',
    kind: requestedKind,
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

  // Paso 3: Validación determinista, anti-alucinación QID y subida de captures a R2_GREEN_ASSETS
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
  const aiKindRaw = String(rawDossier.kind || '').trim().toLowerCase();
  const kind =
    requestedKind && requestedKind !== 'auto' && VALID_KINDS.has(requestedKind)
      ? requestedKind
      : VALID_KINDS.has(aiKindRaw)
        ? aiKindRaw
        : inferKindFromTitle(titleEs);
  const biomeId = slugify(rawDossier.biome_id || rawNodes[0]?.biome_id || 'ecosistema-general') || 'ecosistema-general';
  const vibeRaw = String(rawDossier.vibe_theme || rawNodes[0]?.vibe_theme || 'forest').trim().toLowerCase();
  const vibeTheme = VALID_VIBES.has(vibeRaw) ? vibeRaw : 'forest';
  const dossierQid = cleanQid(rawDossier.wikidata_id) || mwWikidataId || null;
  const summaryMd = String(rawDossier.summary_md || rawNodes[0]?.summary_es || titleEs).trim();

  // Normalizar nodos
  const normNodes = [];
  const seenSlugs = new Set();
  const baseNodesInput =
    rawNodes.length > 0
      ? rawNodes
      : [
          {
            slug: dossierSlug,
            wikidata_id: dossierQid,
            title_es: titleEs,
            title_en: titleEn,
            continent: 'South America',
            country_es: country.toUpperCase(),
            country_en: country.toUpperCase(),
            category: 'natural',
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

    const catRaw = String(n.category || 'natural').trim().toLowerCase();
    const nVibeRaw = String(n.vibe_theme || vibeTheme).trim().toLowerCase();
    const latNum = n.lat !== null && n.lat !== undefined && Number.isFinite(Number(n.lat)) ? Number(n.lat) : idx === 0 ? mwLat : null;
    const lngNum = n.lng !== null && n.lng !== undefined && Number.isFinite(Number(n.lng)) ? Number(n.lng) : idx === 0 ? mwLng : null;
    const hasCoords = latNum !== null && lngNum !== null && !(latNum === 0 && lngNum === 0);

    normNodes.push({
      slug: nSlug,
      wikidata_id: cleanQid(n.wikidata_id) || (idx === 0 ? dossierQid : null),
      title_es: nTitleEs,
      title_en: String(n.title_en || nTitleEs).trim(),
      continent: String(n.continent || 'South America').trim(),
      country_es: String(n.country_es || country.toUpperCase()).trim(),
      country_en: String(n.country_en || n.country_es || country.toUpperCase()).trim(),
      category: VALID_CATEGORIES.has(catRaw) ? catRaw : 'natural',
      biome_id: slugify(n.biome_id || biomeId) || biomeId,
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

  // Normalizar aristas (sin auto-bucles)
  const normEdges = [];
  for (const e of rawEdges) {
    if (!e || typeof e !== 'object') continue;
    const sSlug = slugify(e.source_slug || '');
    const tSlug = slugify(e.target_slug || '');
    if (!sSlug || !tSlug || sSlug === tSlug) continue;
    const relRaw = String(e.relation_type || 'same_biome').trim().toLowerCase();
    normEdges.push({
      source_slug: sSlug,
      target_slug: tSlug,
      relation_type: VALID_RELATIONS.has(relRaw) ? relRaw : 'same_biome',
      label_es: capWords(e.label_es, 3, 'Vínculo ecológico'),
      label_en: capWords(e.label_en || e.label_es, 3, 'Biome link'),
      weight: Number.isFinite(Number(e.weight)) ? Math.max(0.1, Math.min(10, Number(e.weight))) : 1.0
    });
  }

  // Subir captures a R2_GREEN_ASSETS
  let heroR2Key = null;
  const galleryKeys = [];
  if (captures.length > 0 && env.R2_GREEN_ASSETS) {
    for (let i = 0; i < captures.length; i++) {
      try {
        const bytes = base64ToUint8Array(captures[i]?.dataBase64 || '');
        if (!bytes.byteLength) continue;
        const filename = i === 0 ? 'hero.webp' : `gallery-${String(i + 1).padStart(2, '0')}.webp`;
        const key = `parks/${country}/${dossierSlug}/${filename}`;
        await env.R2_GREEN_ASSETS.put(key, bytes, {
          httpMetadata: {
            contentType: captures[i]?.mimeType || 'image/webp',
            cacheControl: 'public, max-age=31536000, immutable'
          }
        });
        if (i === 0) heroR2Key = key;
        else galleryKeys.push(key);
      } catch {}
    }
  }

  // Paso 4: Validador editorial determinista + Semáforo binario automático ('verde' | 'amarillo')
  const yellowReasons = [];
  const primaryNode = normNodes[0] || null;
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

  // Verificación de lista cerrada de biome_id en DB_GREEN
  if (allowedBiomes.length > 0 && !allowedBiomes.includes(biomeId)) {
    yellowReasons.push(`biome_id "${biomeId}" fuera de la lista cerrada de DB_GREEN`);
  }

  // Verificación de clichés turísticos prohibidos
  const layersObj = rawDossier.layers && typeof rawDossier.layers === 'object' ? rawDossier.layers : {};
  const clicheHits = detectCliches([
    summaryMd,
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

  // Verificación de sustancia en las 5 capas de dossier.layers (>= 40 palabras cada una)
  const requiredLayers = ['geologia', 'clima_hidrologia', 'biodiversidad', 'presencia_humana', 'amenazas_y_futuro'];
  const shortLayers = requiredLayers.filter((k) => countWords(layersObj[k]) < 40);
  if (shortLayers.length > 0) {
    yellowReasons.push(`dossier_incompleto: capas con < 40 palabras (${shortLayers.join(', ')})`);
  }

  const semaforo = yellowReasons.length === 0 ? 'verde' : 'amarillo';
  const authorizedAt = semaforo === 'verde' ? new Date().toISOString() : null;

  // Paso 5: Escritura directa en DB_GREEN (dedup por wikidata_id o slug, sin degradar 'verde')
  const idBySlug = new Map();
  let nodesAdded = 0;

  for (const n of normNodes) {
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
               publish_state = CASE WHEN publish_state = 'verde' THEN 'verde' ELSE ?6 END,
               updated_at = datetime('now')
           WHERE id = ?1`
        )
        .bind(existing.id, n.wikidata_id, n.summary_es, n.summary_en, n.elevation_m, semaforo)
        .run();
    } else {
      const nodeId = `gnode-${n.slug}-${randomShortId()}`.slice(0, 80);
      await db
        .prepare(
          `INSERT INTO nodes (
             id, slug, wikidata_id, title_es, title_en, continent, country_es, country_en,
             category, biome_id, vibe_theme, lat, lng, elevation_m,
             summary_es, summary_en, flora_fauna_json, publish_state
           ) VALUES (
             ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8,
             ?9, ?10, ?11, ?12, ?13, ?14,
             ?15, ?16, ?17, ?18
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
          semaforo
        )
        .run();
      idBySlug.set(n.slug, nodeId);
      nodesAdded++;
    }
  }

  let edgesAdded = 0;
  for (const e of normEdges) {
    let srcId = idBySlug.get(e.source_slug);
    if (!srcId) {
      const r = await db.prepare(`SELECT id FROM nodes WHERE slug = ?1 LIMIT 1`).bind(e.source_slug).first();
      srcId = r?.id || null;
    }
    let tgtId = idBySlug.get(e.target_slug);
    if (!tgtId) {
      const r = await db.prepare(`SELECT id FROM nodes WHERE slug = ?1 LIMIT 1`).bind(e.target_slug).first();
      tgtId = r?.id || null;
    }
    if (!srcId || !tgtId || srcId === tgtId) continue;

    const edgeId = `gedge-${e.source_slug}-${e.relation_type}-${e.target_slug}`.slice(0, 120);
    const ins = await db
      .prepare(
        `INSERT INTO edges (id, source_id, target_id, relation_type, label_es, label_en, weight, publish_state)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(id) DO UPDATE SET
           label_es = excluded.label_es,
           label_en = excluded.label_en,
           weight = excluded.weight,
           publish_state = CASE WHEN edges.publish_state = 'verde' THEN 'verde' ELSE excluded.publish_state END`
      )
      .bind(edgeId, srcId, tgtId, e.relation_type, e.label_es, e.label_en, e.weight, semaforo)
      .run();
    if (ins?.meta?.changes) edgesAdded++;
  }

  const dossierId = `gdossier-${dossierSlug}`;
  const normalizedDossierObj = {
    slug: dossierSlug,
    country,
    kind,
    title_es: titleEs,
    title_en: titleEn,
    wikidata_id: dossierQid,
    biome_id: biomeId,
    vibe_theme: vibeTheme,
    summary_md: summaryMd,
    facts: rawDossier.facts || {},
    hero: rawDossier.hero || {},
    layers: rawDossier.layers || {},
    crossLinks: Array.isArray(rawDossier.crossLinks) ? rawDossier.crossLinks : []
  };

  await db
    .prepare(
      `INSERT OR REPLACE INTO green_dossiers (
         id, slug, country, kind, title_es, title_en, wikidata_id, biome_id, vibe_theme,
         summary_md, dossier_json, hero_r2_key, gallery_json, source_url, license,
         publish_state, yellow_reasons_json, updated_at, authorized_at
       ) VALUES (
         ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
         ?10, ?11, ?12, ?13, ?14, ?15,
         ?16, ?17, datetime('now'), ?18
       )`
    )
    .bind(
      dossierId,
      dossierSlug,
      country,
      kind,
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
      authorizedAt
    )
    .run();

  const dossierPath =
    kind === 'parque'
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
      kind,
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
      kind,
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
