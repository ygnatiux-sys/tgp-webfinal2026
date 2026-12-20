/**
 * POST /api/v1/hydrate-media
 * Protegido con Bearer COLAB_INGEST_TOKEN.
 * Contrato Oficial R2 (`tgp-storage`):
 *  - Clave canónica: `vault-media/entidades/{wikidata_qid_o_slug}.{ext}` (una copia por entidad).
 *  - Comprueba existencia previa en R2 (`head`) para NO duplicar ni sobrescribir.
 *  - Extrae autor y licencia de Wikimedia Commons (`extmetadata`) y conserva `primary_image_url` como respaldo.
 */
import { jsonResponse, R2_PUBLIC_BASE } from './_utils.js';
import { transmuteUrlToR2, TGP_WIKI_USER_AGENT } from '../bento-graph/shared/media.js';

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

async function fetchWikidataP18Meta(qid) {
  const apiUrl = `https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${encodeURIComponent(qid)}&property=P18&format=json`;
  const res = await fetch(apiUrl, { headers: { 'User-Agent': TGP_WIKI_USER_AGENT } });
  if (!res.ok) return null;
  const data = await res.json();
  const filename = data?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  if (!filename) return null;

  const cleanFile = filename.replace(/ /g, '_');
  const wikiUrl = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(cleanFile)}`;
  let author = 'Wikimedia Commons';
  let license = 'CC / Public Domain (Wikidata P18)';

  try {
    const metaUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent('File:' + cleanFile)}&prop=imageinfo&iiprop=extmetadata&format=json`;
    const mRes = await fetch(metaUrl, { headers: { 'User-Agent': TGP_WIKI_USER_AGENT } });
    if (mRes.ok) {
      const mJson = await mRes.json();
      const pages = Object.values(mJson?.query?.pages || {});
      const ext = pages?.[0]?.imageinfo?.[0]?.extmetadata || {};
      if (ext.Artist?.value) author = stripHtml(ext.Artist.value).slice(0, 140) || author;
      if (ext.LicenseShortName?.value) license = stripHtml(ext.LicenseShortName.value).slice(0, 80) || license;
    }
  } catch {}

  return { wikiUrl, author, license };
}

async function findExistingEntityKey(r2, baseName) {
  if (!r2) return null;
  for (const ext of ['webp', 'jpg', 'png']) {
    const candidate = `vault-media/entidades/${baseName}.${ext}`;
    const head = await r2.head(candidate);
    if (head) return candidate;
  }
  return null;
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
          `SELECT DISTINCT n.id, n.slug, n.label, n.wikidata_qid, n.primary_image_url, n.r2_thumb_key
           FROM bento_nodes n
           JOIN bento_edges e ON (e.source_id = n.id OR e.target_id = n.id)
           JOIN bento_edge_puzzles ep ON ep.edge_id = e.id
           WHERE ep.puzzle_slug = ?1
             AND n.wikidata_qid IS NOT NULL
             AND (n.r2_thumb_key IS NULL OR TRIM(n.r2_thumb_key) = '')
           LIMIT ?2`
        )
        .bind(puzzleSlug, limit)
        .all()
    : await db
        .prepare(
          `SELECT id, slug, label, wikidata_qid, primary_image_url, r2_thumb_key
           FROM bento_nodes
           WHERE wikidata_qid IS NOT NULL
             AND (r2_thumb_key IS NULL OR TRIM(r2_thumb_key) = '')
           LIMIT ?1`
        )
        .bind(limit)
        .all();

  const updated = [];
  const skipped = [];

  for (const n of rowsRes.results || []) {
    try {
      const entityKeyBase = n.wikidata_qid ? String(n.wikidata_qid).trim().toUpperCase() : String(n.slug || n.id);
      const existingKey = await findExistingEntityKey(env.R2_BENTO_MEDIA, entityKeyBase);
      const meta = await fetchWikidataP18Meta(n.wikidata_qid);

      if (!existingKey && !meta) {
        skipped.push({ id: n.id, reason: 'Sin P18 en Wikidata' });
        continue;
      }

      let finalKey = existingKey;
      let fallbackUrl = n.primary_image_url || meta?.wikiUrl || null;

      if (!finalKey && meta?.wikiUrl) {
        const uploadedUrl = await transmuteUrlToR2(meta.wikiUrl, entityKeyBase, 'vault-media/entidades', env);
        if (uploadedUrl && uploadedUrl.startsWith(`${R2_PUBLIC_BASE}/`)) {
          finalKey = uploadedUrl.replace(`${R2_PUBLIC_BASE}/`, '');
        }
      }

      await db
        .prepare(
          `UPDATE bento_nodes
           SET r2_thumb_key = COALESCE(?1, r2_thumb_key),
               primary_image_url = COALESCE(NULLIF(primary_image_url, ''), ?2),
               img_autor = COALESCE(NULLIF(img_autor, ''), ?3),
               img_licencia = COALESCE(NULLIF(img_licencia, ''), ?4),
               actualizado_en = datetime('now')
           WHERE id = ?5`
        )
        .bind(finalKey, fallbackUrl, meta?.author || 'Wikimedia Commons', meta?.license || 'Wikimedia / P18', n.id)
        .run();

      updated.push({
        id: n.id,
        slug: n.slug,
        r2_thumb_key: finalKey,
        reused_existing_r2: Boolean(existingKey),
        img_autor: meta?.author,
        img_licencia: meta?.license
      });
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
