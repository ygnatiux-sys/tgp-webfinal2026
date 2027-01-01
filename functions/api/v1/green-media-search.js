/**
 * functions/api/v1/green-media-search.js
 * Búsqueda semántica RAG sobre el banco de fotos de revista de The Green Puzzle Project.
 * Usa exclusivamente VECTORIZE_GREEN_MEDIA (tgp-green-media-vec, 768d) + DB_GREEN.green_media_assets.
 * CERO acceso a DB_BENTO_GRAPH o VECTORIZE_GRAFO.
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';
import { embedText768 } from '../../_shared/geminiModels.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestGet({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse({ ok: false, error: 'Sesión no autorizada.' }, 401, true);
  }

  const db = env.DB_GREEN;
  const vecIndex = env.VECTORIZE_GREEN_MEDIA;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Binding DB_GREEN no configurado.' }, 500, true);
  }
  if (!vecIndex) {
    return jsonResponse({ ok: false, error: 'Binding VECTORIZE_GREEN_MEDIA no configurado.' }, 500, true);
  }

  const url = new URL(request.url);
  const query = String(url.searchParams.get('q') || '').trim();
  if (!query) {
    return jsonResponse({ ok: false, error: 'Falta parámetro de búsqueda ?q=...' }, 400, true);
  }

  const country = String(url.searchParams.get('country') || '').trim().toLowerCase();
  const layoutFit = String(url.searchParams.get('layout_fit') || '').trim();
  const wwfBiomeCode = String(url.searchParams.get('wwf_biome_code') || '').trim();
  const topK = Math.min(30, Math.max(1, Number(url.searchParams.get('topK') || 12) || 12));

  const queryVec = await embedText768(env, query, 'RETRIEVAL_QUERY');
  if (!queryVec) {
    return jsonResponse({ ok: false, error: 'No se pudo generar el embedding 768d para la consulta.' }, 502, true);
  }

  const filter = {};
  if (country) filter.country = country;
  if (layoutFit) filter.layout_fit = layoutFit;
  if (wwfBiomeCode) filter.wwf_biome_code = wwfBiomeCode;

  let vecRes;
  try {
    vecRes = await vecIndex.query(queryVec, {
      topK,
      returnMetadata: 'all',
      ...(Object.keys(filter).length > 0 ? { filter } : {})
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: `Error consultando VECTORIZE_GREEN_MEDIA: ${err?.message || 'query error'}` }, 502, true);
  }

  const matches = Array.isArray(vecRes?.matches) ? vecRes.matches : [];
  if (matches.length === 0) {
    return jsonResponse({ ok: true, query, count: 0, results: [] }, 200, true);
  }

  const ids = matches.map((m) => String(m.id)).filter(Boolean);
  const placeholders = ids.map((_, idx) => `?${idx + 1}`).join(',');
  const rowsRes = await db
    .prepare(
      `SELECT id, slug, country, slot, r2_key, source_repo, source_url, author, license,
              title_or_caption, width, height, aspect_ratio, layout_fit, mime_type, byte_size,
              entity_kind, wwf_biome_code, biome_id, editorial_hook_es, vectorized_at
       FROM green_media_assets
       WHERE id IN (${placeholders})`
    )
    .bind(...ids)
    .all();

  const rowById = new Map((rowsRes?.results || []).map((r) => [r.id, r]));

  const results = matches
    .map((m) => {
      const row = rowById.get(m.id);
      if (!row) return null;
      const isPool = String(row.r2_key || '').startsWith('magazine-pool/');
      const previewUrl = isPool
        ? `/api/v1/green-magazine-asset?key=${encodeURIComponent(row.r2_key)}`
        : `/api/v1/green-media/${String(row.r2_key || '').split('/').map(encodeURIComponent).join('/')}`;
      const downloadUrl = isPool
        ? `/api/v1/green-magazine-asset?key=${encodeURIComponent(row.r2_key)}&download=1`
        : previewUrl;

      return {
        id: row.id,
        score: Number(m.score || 0),
        slug: row.slug,
        country: row.country,
        slot: row.slot,
        r2_key: row.r2_key,
        preview_url: previewUrl,
        download_url: downloadUrl,
        source_repo: row.source_repo,
        source_url: row.source_url,
        author: row.author,
        license: row.license,
        title_or_caption: row.title_or_caption,
        width: row.width,
        height: row.height,
        aspect_ratio: row.aspect_ratio,
        layout_fit: row.layout_fit,
        entity_kind: row.entity_kind,
        wwf_biome_code: row.wwf_biome_code,
        biome_id: row.biome_id,
        editorial_hook_es: row.editorial_hook_es,
        vectorized_at: row.vectorized_at
      };
    })
    .filter(Boolean);

  return jsonResponse({ ok: true, query, count: results.length, results }, 200, true);
}
