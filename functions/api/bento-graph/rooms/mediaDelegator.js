/**
 * functions/api/bento-graph/rooms/mediaDelegator.js
 * ROOM COMPARTIDO DE MEDIOS ("Docker Amigos": Wikimedia Commons -> tgp-vault-run -> Cloudflare R2 .webp)
 * - Procesamiento paralelo en lotes controlados (concurrencia = 6) con timeout de seguridad
 *   para ingestar hasta 25 sitios arqueológicos o pensadores sin bloquear el Worker.
 */

export const TGP_WIKI_USER_AGENT =
  'TGP-BentoGraph/4.0 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)';
export const VAULT_RUN_IMAGE_INGEST_URL =
  'https://tgp-vault-run-713934653057.us-central1.run.app/image-ingest';

export const CANONICAL_GROUPS = {
  FILIACION: ['Fue discípulo de', 'Influyó en', 'Tradujo / Comentó a', 'Sistematizó a'],
  TENSION: ['Polemizó con', 'Refutó / Se opuso a', 'Fue censurado por', 'Rompió con (Cisma)'],
  RED_SOCIAL: ['Mantuvo correspondencia con', 'Colaboró con', 'Mecenó / Financió a', 'Perteneció a'],
  PRODUCCION: ['Escribió / Fue autor de', 'Sintetizó / Sincretizó', 'Desarrolló el concepto'],
  CRUCE_IA: ['Se cruza con (Puente IA)', 'Trasbordo / Convergencia con', 'Conecta entre Tesis con'],
  ESTRUCTURAL: ['Contiene']
};

export function normalizeConnector(rawRelationType, rawCategory, rawRelationLabel) {
  const cleanType = (rawRelationType || '').trim();
  const cleanCat = (rawCategory || '').trim().toUpperCase();
  const combined = `${cleanType} ${rawRelationLabel || ''}`.toLowerCase();

  for (const [cat, list] of Object.entries(CANONICAL_GROUPS)) {
    for (const conn of list) {
      if (conn.toLowerCase() === cleanType.toLowerCase()) {
        return { category: cat, relationType: conn };
      }
    }
  }

  if (/ojo[:\s]|se cruza con|cruce transversal|puente ia|puente entre tesis|conecta entre tesis/.test(combined)) {
    return { category: 'CRUCE_IA', relationType: 'Se cruza con (Puente IA)' };
  }
  if (/trasbordo|convergencia|nodo de trasbordo/.test(combined)) {
    return { category: 'CRUCE_IA', relationType: 'Trasbordo / Convergencia con' };
  }
  if (/disc[ií]pulo|alumno|maestro|estudi[oó] con/.test(combined)) {
    return { category: 'FILIACION', relationType: 'Fue discípulo de' };
  }
  if (/traduj|coment|glos/.test(combined)) {
    return { category: 'FILIACION', relationType: 'Tradujo / Comentó a' };
  }
  if (/sistematiz|inspir[oó] el modelo|fund[oó] linaje/.test(combined)) {
    return { category: 'FILIACION', relationType: 'Sistematizó a' };
  }
  if (/polemiz|disput|debati|rival/.test(combined)) {
    return { category: 'TENSION', relationType: 'Polemizó con' };
  }
  if (/refut|opus|opuso|critic|contra|guerra|asedi|derrot/.test(combined)) {
    return { category: 'TENSION', relationType: 'Refutó / Se opuso a' };
  }
  if (/censur|inquisici|conden|prohib|destru/.test(combined)) {
    return { category: 'TENSION', relationType: 'Fue censurado por' };
  }
  if (/rompi|cisma|separ|rebeli[oó]n/.test(combined)) {
    return { category: 'TENSION', relationType: 'Rompió con (Cisma)' };
  }
  if (/correspondencia|cartas|epistol|embajada|diplom/.test(combined)) {
    return { category: 'RED_SOCIAL', relationType: 'Mantuvo correspondencia con' };
  }
  if (/colabor|coautor|intercambi|comerci|ruta|sacb[eé]|alianza/.test(combined)) {
    return { category: 'RED_SOCIAL', relationType: 'Colaboró con' };
  }
  if (/mecen|financi|patrocin|tribut|vasall/.test(combined)) {
    return { category: 'RED_SOCIAL', relationType: 'Mecenó / Financió a' };
  }
  if (/perteneci|miembro|liga|confederaci/.test(combined)) {
    return { category: 'RED_SOCIAL', relationType: 'Perteneció a' };
  }
  if (/escribi|autor de|public[oó]|obra|construy|erigi/.test(combined)) {
    return { category: 'PRODUCCION', relationType: 'Escribió / Fue autor de' };
  }
  if (/sintetiz|sincretiz|fusion/.test(combined)) {
    return { category: 'PRODUCCION', relationType: 'Sintetizó / Sincretizó' };
  }
  if (/concepto|acu[ñn]|desarroll|calendario|observatorio/.test(combined)) {
    return { category: 'PRODUCCION', relationType: 'Desarrolló el concepto' };
  }
  if (CANONICAL_GROUPS[cleanCat]) {
    return { category: cleanCat, relationType: CANONICAL_GROUPS[cleanCat][0] };
  }
  return { category: 'RED_SOCIAL', relationType: 'Colaboró con' };
}

export function ensureOptimizedWikiUrl(url, width = 800) {
  if (!url) return '';
  let trimmed = url.trim();
  if (trimmed.includes('thegreatpuzzleproject.com') || trimmed.includes('r2.dev')) return trimmed;
  // Strip Wikimedia tracking query params that break Special:FilePath or ?width=
  trimmed = trimmed.split('?')[0];
  if (trimmed.includes('/wikipedia/commons/thumb/')) {
    return trimmed.replace(/\/\d+px-/, `/${width}px-`);
  }
  if (trimmed.includes('upload.wikimedia.org/wikipedia/commons/')) {
    const filename = trimmed.split('/').pop();
    if (filename) return `https://commons.wikimedia.org/wiki/Special:FilePath/${filename}?width=${width}`;
  }
  if (trimmed.includes('commons.wikimedia.org/wiki/Special:FilePath/')) {
    return `${trimmed}?width=${width}`;
  }
  return trimmed;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 2800) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchOneWikiThumbFast(searchTerm, width = 600) {
  try {
    const cirrus = `${searchTerm} filetype:bitmap fileres:>500 -intitle:map -intitle:svg -intitle:flag`;
    const cmParams = new URLSearchParams({
      action: 'query',
      format: 'json',
      generator: 'search',
      gsrsearch: cirrus,
      gsrnamespace: '6',
      gsrlimit: '3',
      prop: 'imageinfo',
      iiprop: 'url|size',
      iiurlwidth: String(width),
      origin: '*'
    });
    const res = await fetchWithTimeout(
      `https://commons.wikimedia.org/w/api.php?${cmParams.toString()}`,
      {
        headers: {
          'Accept': 'application/json',
          'Api-User-Agent': TGP_WIKI_USER_AGENT,
          'User-Agent': TGP_WIKI_USER_AGENT
        }
      },
      2600
    );
    if (res.ok) {
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      for (const p of pages) {
        const info = p?.imageinfo?.[0];
        if (info && (info.thumburl || info.url)) {
          return ensureOptimizedWikiUrl(info.thumburl || info.url, width);
        }
      }
    }
  } catch {}
  return '';
}

export async function transmuteUrlToR2Fast(rawUrl, title, topic, env) {
  const optUrl = ensureOptimizedWikiUrl(rawUrl, 800);
  if (!optUrl) return '';
  if (optUrl.includes('thegreatpuzzleproject.com')) return optUrl;

  const pin = env?.VAULT_PIN || '';
  if (pin) {
    try {
      const res = await fetchWithTimeout(
        VAULT_RUN_IMAGE_INGEST_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${pin}`,
            'User-Agent': TGP_WIKI_USER_AGENT
          },
          body: JSON.stringify({ url: optUrl, topic, title })
        },
        2800
      );
      if (res.ok) {
        const d = await res.json();
        if (d.url || d.r2url || d.publicUrl) return d.url || d.r2url || d.publicUrl;
      }
    } catch {}
  }
  return optUrl;
}

/**
 * Resuelve imágenes para un lote de entidades en paralelo (bloques de 6)
 */
export async function resolveBatchImagesParallel(entities, topic, env, concurrency = 6) {
  const results = new Array(entities.length).fill('');
  for (let i = 0; i < entities.length; i += concurrency) {
    const slice = entities.slice(i, i + concurrency);
    await Promise.allSettled(
      slice.map(async (ent, idx) => {
        const realIdx = i + idx;
        const preImage = ent.image_url || ent.primary_image_url || '';
        const rawCandidate = preImage || (await fetchOneWikiThumbFast(ent.label || ent.name, 600));
        if (rawCandidate) {
          results[realIdx] = await transmuteUrlToR2Fast(
            rawCandidate,
            ent.id || `node-${realIdx}`,
            topic,
            env
          );
        }
      })
    );
  }
  return results;
}

