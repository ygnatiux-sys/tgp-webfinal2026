/**
 * POST /api/v1/hydrate-media
 * Protegido con Bearer COLAB_INGEST_TOKEN.
 * Toma nodos `grounded` sin primary_image_url (o de un puzzle dado), consulta la imagen P18
 * oficial de Wikidata, la transmuta a Cloudflare R2 (`storage.thegreatpuzzleproject.com`)
 * usando `transmuteUrlToR2` y actualiza `primary_image_url` + `r2_thumb_key` en D1.
 */
import { jsonResponse } from './_utils.js';
import { transmuteUrlToR2, TGP_WIKI_USER_AGENT } from '../bento-graph/shared/media.js';

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function fetchWikidataP18Url(qid) {
  const apiUrl = `https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${encodeURIComponent(qid)}&property=P18&format=json`;
  const res = await fetch(apiUrl, { headers: { 'User-Agent': TGP_WIKI_USER_AGENT } });
  if (!res.ok) return null;
  const data = await res.json();
  const filename = data?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  if (!filename) return null;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename.replace(/ /g, '_'))}`;
}

export async function onRequestPost({ request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) return jsonResponse({ ok: false, error: 'DB_BENTO_GRAPH missing' }, 500);

  const expected = env.COLAB_INGEST_TOKEN;
  if (!expected) return jsonResponse({ ok: false, error: 'COLAB_INGEST_TOKEN missing' }, 503);
  const auth = request.headers.get('authorization') || '';
  const provided = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!timingSafeEqual(provided, expected)) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {}
  const puzzleSlug = body?.puzzle_slug ? String(body.puzzle_slug).trim().toLowerCase() : null;
  const limit = Math.min(Number(body?.limit || 15), 25);

  const rowsRes = puzzleSlug
    ? await db
        .prepare(
          `SELECT DISTINCT n.id, n.slug, n.label, n.wikidata_qid
           FROM bento_nodes n
           JOIN bento_edges e ON (e.source_id = n.id OR e.target_id = n.id)
           JOIN bento_edge_puzzles ep ON ep.edge_id = e.id
           WHERE ep.puzzle_slug = ?1
             AND n.wikidata_qid IS NOT NULL
             AND (n.primary_image_url IS NULL OR TRIM(n.primary_image_url) = '')
           LIMIT ?2`
        )
        .bind(puzzleSlug, limit)
        .all()
    : await db
        .prepare(
          `SELECT id, slug, label, wikidata_qid
           FROM bento_nodes
           WHERE wikidata_qid IS NOT NULL
             AND (primary_image_url IS NULL OR TRIM(primary_image_url) = '')
           LIMIT ?1`
        )
        .bind(limit)
        .all();

  const updated = [];
  const skipped = [];

  for (const n of rowsRes.results || []) {
    try {
      const wikiUrl = await fetchWikidataP18Url(n.wikidata_qid);
      if (!wikiUrl) {
        skipped.push({ id: n.id, reason: 'Sin P18 en Wikidata' });
        continue;
      }
      const folder = puzzleSlug ? `puzzles/${puzzleSlug}` : 'puzzles/entities';
      const r2Url = await transmuteUrlToR2(wikiUrl, n.slug || n.label, folder, env);
      if (!r2Url) {
        skipped.push({ id: n.id, reason: 'No se pudo transmutar a R2' });
        continue;
      }
      const r2Key = r2Url.startsWith('https://storage.thegreatpuzzleproject.com/')
        ? r2Url.replace('https://storage.thegreatpuzzleproject.com/', '')
        : null;

      await db
        .prepare(
          `UPDATE bento_nodes
           SET primary_image_url = ?1,
               r2_thumb_key = COALESCE(?2, r2_thumb_key),
               img_licencia = COALESCE(img_licencia, 'Wikimedia Commons / Wikidata P18'),
               actualizado_en = datetime('now')
           WHERE id = ?3`
        )
        .bind(r2Url, r2Key, n.id)
        .run();

      updated.push({ id: n.id, slug: n.slug, r2Url, r2Key });
    } catch (err) {
      skipped.push({ id: n.id, reason: err?.message || 'Error' });
    }
  }

  return jsonResponse({
    ok: true,
    hydrated_count: updated.length,
    skipped_count: skipped.length,
    updated,
    skipped
  });
}
