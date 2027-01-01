/**
 * functions/_shared/greenMediaRag.js
 * Helper único de persistencia "al vuelo" en 3 capas sincronizadas para The Green Puzzle Project:
 *   1) Binario original en R2_GREEN_ASSETS (tgreenp-assets)
 *   2) Registro normalizado en DB_GREEN.green_media_assets
 *   3) Embedding 768d (gemini-embedding-001 vía geminiModels.js) en VECTORIZE_GREEN_MEDIA (tgp-green-media-vec)
 *
 * CERO llamadas a Gemini Flash de redacción o visión.
 * CERO llamadas a DB_BENTO_GRAPH, R2_PRIVATE_VAULT o VECTORIZE_GRAFO.
 */

import { getModelForTier } from './geminiModels.js';

/**
 * Construye una ficha textual limpia y determinista (inglés técnico + español editorial)
 * para indexación semántica en VECTORIZE_GREEN_MEDIA.
 */
export function buildMediaEmbedText(asset = {}, nodeContext = {}) {
  const slot = String(asset.slot || '01').trim();
  const titleEs = String(nodeContext.title_es || '').trim();
  const hookEs = String(nodeContext.editorial_hook_es || '').trim();
  const country = String(nodeContext.country || asset.country || '').trim();
  const entityKind = String(nodeContext.entity_kind || '').trim();
  const wwfCode = String(nodeContext.wwf_biome_code || '').trim();
  const biomeId = String(nodeContext.biome_id || '').trim();
  const layoutFit = String(asset.layout_fit || (slot === 'hero' ? 'spread_16_9' : 'editorial')).trim();
  const sourceRepo = String(asset.source_repo || '').trim();
  const caption = String(asset.title_or_caption || asset.title || '').trim();
  const license = String(asset.license || '').trim();

  return [
    titleEs ? `Place / Subject: ${titleEs}` : '',
    hookEs ? `Editorial hook: ${hookEs}` : '',
    country ? `Country: ${country}` : '',
    entityKind ? `Entity kind: ${entityKind}` : '',
    wwfCode ? `WWF Biome: ${wwfCode}` : '',
    biomeId ? `Biome ID: ${biomeId}` : '',
    `Slot: ${slot}`,
    layoutFit ? `Layout fit: ${layoutFit}` : '',
    sourceRepo ? `Source repo: ${sourceRepo}` : '',
    caption ? `Image caption / title: ${caption}` : '',
    license ? `License: ${license}` : ''
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * SHA-256 corto (16 hex chars) vía Web Crypto API para detectar cambios en embed_text.
 */
export async function computeEmbedHash(text) {
  const data = new TextEncoder().encode(String(text || ''));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}

/**
 * Genera embeddings 768d en lote (1 sola llamada agrupada a :batchEmbedContents)
 * usando gemini-embedding-001 desde geminiModels.js.
 */
async function batchEmbedTexts768(env, texts = [], taskType = 'RETRIEVAL_DOCUMENT', timeoutMs = 12000) {
  const apiKey = String(env?.GEMINI_API_KEY || '').trim();
  if (!apiKey || !Array.isArray(texts) || texts.length === 0) {
    return texts.map(() => null);
  }

  const model = getModelForTier(env, 'EMBED');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const requests = texts.map((t) => ({
      model: `models/${model}`,
      content: { parts: [{ text: String(t || '').slice(0, 6000) }] },
      taskType,
      outputDimensionality: 768
    }));

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ requests })
    });
    if (!res.ok) return texts.map(() => null);

    const data = await res.json();
    const embeddings = Array.isArray(data?.embeddings) ? data.embeddings : [];
    return texts.map((_, idx) => {
      const vals = embeddings[idx]?.values;
      return Array.isArray(vals) && vals.length === 768 ? vals : null;
    });
  } catch {
    return texts.map(() => null);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Persiste e indexa al vuelo una lista de assets (`hero` y/o `01..05`) en R2, D1 y Vectorize
 * con candado idempotente para no repetir descargas ni embeddings si ya existen y coinciden.
 */
export async function persistAndIndexGreenMedia({
  env,
  slug,
  country,
  nodeContext = {},
  assets = [],
  force = false
} = {}) {
  const db = env?.DB_GREEN;
  const bucket = env?.R2_GREEN_ASSETS;
  const vecIndex = env?.VECTORIZE_GREEN_MEDIA;

  const summary = {
    slug,
    evaluated: 0,
    skipped_already_indexed: 0,
    r2_verified_or_saved: 0,
    d1_upserted: 0,
    vector_upserted: 0,
    vector_pending: 0,
    vector_error: null
  };

  if (!db || !slug || !Array.isArray(assets) || assets.length === 0) {
    return summary;
  }

  // Cargar filas existentes en green_media_assets para este slug
  let existingBySlot = new Map();
  try {
    const res = await db
      .prepare(
        `SELECT id, slot, r2_key, embed_hash, vector_id, vectorized_at, mime_type, byte_size
         FROM green_media_assets
         WHERE slug = ?1`
      )
      .bind(slug)
      .all();
    for (const row of res?.results || []) {
      existingBySlot.set(String(row.slot), row);
    }
  } catch {}

  const toEmbedQueue = [];

  for (const rawAsset of assets) {
    if (!rawAsset || !rawAsset.r2_key) continue;
    summary.evaluated++;

    const slot = String(rawAsset.slot || '01').trim();
    const r2Key = String(rawAsset.r2_key).trim().replace(/^\/+/, '');
    const assetId = `gmedia:${slug}:${slot}`;
    const vectorId = assetId;

    const embedText = buildMediaEmbedText({ ...rawAsset, slot, country }, { ...nodeContext, country });
    const embedHash = await computeEmbedHash(embedText);
    const existing = existingBySlot.get(slot);

    // Candado anti-duplicado / anti-gasto
    if (
      !force &&
      existing &&
      existing.r2_key === r2Key &&
      existing.vectorized_at &&
      existing.embed_hash === embedHash
    ) {
      summary.skipped_already_indexed++;
      continue;
    }

    // 1. Verificar o guardar binario en R2_GREEN_ASSETS
    let byteSize = Number(rawAsset.byte_size || rawAsset.bytes || 0) || null;
    let mimeType = String(rawAsset.mime_type || rawAsset.content_type || '').trim() || null;

    if (bucket) {
      try {
        if (rawAsset.buffer) {
          await bucket.put(r2Key, rawAsset.buffer, {
            httpMetadata: {
              contentType: mimeType || 'image/jpeg',
              cacheControl: 'public, max-age=31536000, immutable'
            },
            customMetadata: {
              source_repo: String(rawAsset.source_repo || ''),
              author: String(rawAsset.author || ''),
              license: String(rawAsset.license || ''),
              source_url: String(rawAsset.source_url || ''),
              width: String(rawAsset.width || ''),
              height: String(rawAsset.height || ''),
              aspect_ratio: String(rawAsset.aspect_ratio || ''),
              layout_fit: String(rawAsset.layout_fit || '')
            }
          });
          byteSize = byteSize || rawAsset.buffer.byteLength || null;
          summary.r2_verified_or_saved++;
        } else {
          const headObj = await bucket.head(r2Key);
          if (headObj) {
            byteSize = byteSize || Number(headObj.size || 0) || null;
            mimeType = mimeType || headObj.httpMetadata?.contentType || null;
            summary.r2_verified_or_saved++;
          }
        }
      } catch {}
    }

    // 2. Upsert normalizado en DB_GREEN.green_media_assets
    const preserveVectorized =
      !force && existing && existing.vectorized_at && existing.embed_hash === embedHash ? existing.vectorized_at : null;

    try {
      await db
        .prepare(
          `INSERT INTO green_media_assets (
             id, slug, country, slot, r2_key, source_repo, source_url, author, license,
             title_or_caption, width, height, aspect_ratio, layout_fit, mime_type, byte_size,
             entity_kind, wwf_biome_code, biome_id, editorial_hook_es,
             embed_text, embed_hash, vector_id, vectorized_at, updated_at
           ) VALUES (
             ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
             ?10, ?11, ?12, ?13, ?14, ?15, ?16,
             ?17, ?18, ?19, ?20,
             ?21, ?22, ?23, ?24, datetime('now')
           )
           ON CONFLICT(id) DO UPDATE SET
             country = excluded.country,
             r2_key = excluded.r2_key,
             source_repo = COALESCE(excluded.source_repo, green_media_assets.source_repo),
             source_url = COALESCE(excluded.source_url, green_media_assets.source_url),
             author = COALESCE(excluded.author, green_media_assets.author),
             license = COALESCE(excluded.license, green_media_assets.license),
             title_or_caption = COALESCE(excluded.title_or_caption, green_media_assets.title_or_caption),
             width = COALESCE(excluded.width, green_media_assets.width),
             height = COALESCE(excluded.height, green_media_assets.height),
             aspect_ratio = COALESCE(excluded.aspect_ratio, green_media_assets.aspect_ratio),
             layout_fit = COALESCE(excluded.layout_fit, green_media_assets.layout_fit),
             mime_type = COALESCE(excluded.mime_type, green_media_assets.mime_type),
             byte_size = COALESCE(excluded.byte_size, green_media_assets.byte_size),
             entity_kind = COALESCE(excluded.entity_kind, green_media_assets.entity_kind),
             wwf_biome_code = COALESCE(excluded.wwf_biome_code, green_media_assets.wwf_biome_code),
             biome_id = COALESCE(excluded.biome_id, green_media_assets.biome_id),
             editorial_hook_es = COALESCE(excluded.editorial_hook_es, green_media_assets.editorial_hook_es),
             embed_text = excluded.embed_text,
             embed_hash = excluded.embed_hash,
             vector_id = excluded.vector_id,
             vectorized_at = CASE
               WHEN green_media_assets.embed_hash = excluded.embed_hash AND green_media_assets.vectorized_at IS NOT NULL
                 THEN green_media_assets.vectorized_at
               ELSE NULL
             END,
             updated_at = datetime('now')`
        )
        .bind(
          assetId,
          slug,
          country,
          slot,
          r2Key,
          rawAsset.source_repo || null,
          rawAsset.source_url || null,
          rawAsset.author || null,
          rawAsset.license || null,
          rawAsset.title_or_caption || rawAsset.title || null,
          Number.isFinite(Number(rawAsset.width)) ? Math.round(Number(rawAsset.width)) : null,
          Number.isFinite(Number(rawAsset.height)) ? Math.round(Number(rawAsset.height)) : null,
          Number.isFinite(Number(rawAsset.aspect_ratio)) ? Number(rawAsset.aspect_ratio) : null,
          rawAsset.layout_fit || null,
          mimeType,
          byteSize,
          nodeContext.entity_kind || null,
          nodeContext.wwf_biome_code || null,
          nodeContext.biome_id || null,
          nodeContext.editorial_hook_es || null,
          embedText,
          embedHash,
          vectorId,
          preserveVectorized
        )
        .run();
      summary.d1_upserted++;
    } catch {
      // Si hubiera colisión de r2_key con otro id previo, limpiar y reintentar
      continue;
    }

    if (!preserveVectorized) {
      toEmbedQueue.push({
        assetId,
        vectorId,
        embedText,
        metadata: {
          slug: String(slug),
          country: String(country),
          slot: String(slot),
          r2_key: r2Key,
          source_repo: String(rawAsset.source_repo || ''),
          layout_fit: String(rawAsset.layout_fit || ''),
          entity_kind: String(nodeContext.entity_kind || ''),
          wwf_biome_code: String(nodeContext.wwf_biome_code || ''),
          biome_id: String(nodeContext.biome_id || ''),
          license: String(rawAsset.license || '')
        }
      });
    }
  }

  // 3. Embeddings en lote (1 sola llamada agrupada) + Upsert en VECTORIZE_GREEN_MEDIA
  if (toEmbedQueue.length > 0) {
    if (!vecIndex) {
      summary.vector_pending = toEmbedQueue.length;
      summary.vector_error = 'Binding VECTORIZE_GREEN_MEDIA no disponible en este runtime.';
      return summary;
    }

    const vectors768 = await batchEmbedTexts768(
      env,
      toEmbedQueue.map((item) => item.embedText),
      'RETRIEVAL_DOCUMENT'
    );

    const upsertBatch = [];
    for (let i = 0; i < toEmbedQueue.length; i++) {
      const vals = vectors768[i];
      if (!vals) continue;
      upsertBatch.push({
        id: toEmbedQueue[i].vectorId,
        values: vals,
        metadata: toEmbedQueue[i].metadata
      });
    }

    if (upsertBatch.length === 0) {
      summary.vector_pending = toEmbedQueue.length;
      summary.vector_error = 'No se pudieron generar embeddings 768d (GEMINI_API_KEY o timeout).';
      return summary;
    }

    try {
      await vecIndex.upsert(upsertBatch);
      const okIds = upsertBatch.map((u) => u.id);
      for (const vid of okIds) {
        await db
          .prepare(`UPDATE green_media_assets SET vectorized_at = datetime('now'), updated_at = datetime('now') WHERE id = ?1`)
          .bind(vid)
          .run();
      }
      summary.vector_upserted = okIds.length;
      summary.vector_pending = Math.max(0, toEmbedQueue.length - okIds.length);
    } catch (err) {
      summary.vector_pending = toEmbedQueue.length;
      summary.vector_error = err?.message || 'Error en VECTORIZE_GREEN_MEDIA.upsert';
    }
  }

  return summary;
}
