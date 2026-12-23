/**
 * functions/api/v1/admin/alexa-index.js
 * API privada (protegida por Cloudflare Zero Trust / Bearer token) para el Panel "Índice de Audio / Alexa":
 * - GET   /api/v1/admin/alexa-index: lista entidades con estado de audio, guion y puzzles asociados.
 * - PATCH /api/v1/admin/alexa-index: actualiza alexa_script, audio_r2_key, audio_duration_sec, audio_status, is_notable, wikidata_url.
 * - POST  /api/v1/admin/alexa-index: subida directa opcional de MP3 normalizado al bucket R2 (R2_BENTO_MEDIA -> vault-audio/entidades/<slug>.mp3).
 */
import {
  PRIVATE_JSON_HEADERS,
  R2_PUBLIC_BASE,
  isAuthorizedGrafoRequest,
  jsonResponse
} from '../_utils.js';

const VALID_AUDIO_STATUS = new Set(['pending', 'script_ready', 'ready']);

function unauthorizedResponse() {
  return jsonResponse(
    {
      ok: false,
      error:
        'Unauthorized: panel privado protegido por Cloudflare Zero Trust en grafo.thegreatpuzzleproject.com o Bearer token.'
    },
    401,
    true
  );
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestGet({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return unauthorizedResponse();
  }
  const db = env?.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }

  try {
    const [nodesRes, puzzlesRes] = await Promise.all([
      db
        .prepare(
          `SELECT
            id, slug, label, type, subtipo_entidad, status,
            wikidata_qid, wikidata_url, summary, epoch,
            alexa_script, audio_r2_key, audio_duration_sec,
            COALESCE(audio_status, 'pending') AS audio_status,
            COALESCE(is_notable, 0) AS is_notable,
            last_featured_at
          FROM bento_nodes
          ORDER BY
            CASE COALESCE(audio_status, 'pending')
              WHEN 'ready' THEN 0
              WHEN 'script_ready' THEN 1
              ELSE 2
            END,
            COALESCE(is_notable, 0) DESC,
            label ASC`
        )
        .all(),
      db
        .prepare(
          `SELECT DISTINCT n.id AS node_id, ep.puzzle_slug
           FROM bento_nodes n
           JOIN bento_edges e ON (e.source_id = n.id OR e.target_id = n.id)
           JOIN bento_edge_puzzles ep ON ep.edge_id = e.id`
        )
        .all()
    ]);

    const puzzlesByNode = new Map();
    for (const row of puzzlesRes.results || []) {
      if (!puzzlesByNode.has(row.node_id)) puzzlesByNode.set(row.node_id, []);
      puzzlesByNode.get(row.node_id).push(row.puzzle_slug);
    }

    const counts = { all: 0, pending: 0, script_ready: 0, ready: 0 };
    const items = (nodesRes.results || []).map((n) => {
      const st = VALID_AUDIO_STATUS.has(n.audio_status) ? n.audio_status : 'pending';
      counts.all++;
      counts[st]++;
      return {
        ...n,
        audio_status: st,
        is_notable: Number(n.is_notable || 0) === 1,
        puzzles: puzzlesByNode.get(n.id) || []
      };
    });

    return jsonResponse(
      {
        ok: true,
        r2_upload_enabled: Boolean(env?.R2_BENTO_MEDIA),
        counts,
        items
      },
      200,
      true
    );
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Error leyendo índice Alexa' }, 500, true);
  }
}

export async function onRequestPatch({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return unauthorizedResponse();
  }
  const db = env?.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'JSON inválido' }, 400, true);
  }

  const slug = String(body?.slug || '').trim().toLowerCase();
  const id = String(body?.id || '').trim();
  if (!slug && !id) {
    return jsonResponse({ ok: false, error: 'Se requiere slug o id de la entidad' }, 400, true);
  }

  const audioStatus = String(body?.audio_status || 'pending').trim().toLowerCase();
  if (!VALID_AUDIO_STATUS.has(audioStatus)) {
    return jsonResponse({ ok: false, error: `audio_status inválido: ${audioStatus}` }, 400, true);
  }

  const alexaScript =
    body?.alexa_script !== undefined && body?.alexa_script !== null
      ? String(body.alexa_script).trim() || null
      : null;
  const audioR2Key =
    body?.audio_r2_key !== undefined && body?.audio_r2_key !== null
      ? String(body.audio_r2_key).trim().replace(/^\/+/, '') || null
      : null;

  if (audioStatus === 'ready' && !audioR2Key) {
    return jsonResponse(
      { ok: false, error: 'Para marcar como ready debés indicar audio_r2_key (ej. vault-audio/entidades/slug.mp3).' },
      400,
      true
    );
  }

  const rawDur = body?.audio_duration_sec;
  const audioDurationSec =
    rawDur !== undefined && rawDur !== null && rawDur !== '' && Number.isFinite(Number(rawDur))
      ? Math.max(0, Math.round(Number(rawDur)))
      : null;
  const isNotable = body?.is_notable ? 1 : 0;
  const wikidataUrl =
    body?.wikidata_url !== undefined && body?.wikidata_url !== null
      ? String(body.wikidata_url).trim() || null
      : null;

  if (wikidataUrl && !/^https?:\/\//i.test(wikidataUrl)) {
    return jsonResponse({ ok: false, error: 'wikidata_url debe comenzar con https://' }, 400, true);
  }

  try {
    const whereCol = id ? 'id' : 'slug';
    const whereVal = id || slug;

    const existing = await db
      .prepare(`SELECT id, slug FROM bento_nodes WHERE ${whereCol} = ?1 LIMIT 1`)
      .bind(whereVal)
      .first();

    if (!existing) {
      return jsonResponse({ ok: false, error: 'Entidad no encontrada en bento_nodes' }, 404, true);
    }

    await db
      .prepare(
        `UPDATE bento_nodes
         SET alexa_script = ?1,
             audio_r2_key = ?2,
             audio_duration_sec = ?3,
             audio_status = ?4,
             is_notable = ?5,
             wikidata_url = ?6,
             actualizado_en = datetime('now')
         WHERE id = ?7`
      )
      .bind(alexaScript, audioR2Key, audioDurationSec, audioStatus, isNotable, wikidataUrl, existing.id)
      .run();

    const updated = await db
      .prepare(
        `SELECT
          id, slug, label, alexa_script, audio_r2_key, audio_duration_sec,
          audio_status, is_notable, wikidata_qid, wikidata_url
        FROM bento_nodes WHERE id = ?1 LIMIT 1`
      )
      .bind(existing.id)
      .first();

    return jsonResponse(
      {
        ok: true,
        item: {
          ...updated,
          is_notable: Number(updated?.is_notable || 0) === 1
        }
      },
      200,
      true
    );
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Error actualizando entidad' }, 500, true);
  }
}

export async function onRequestPost({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return unauthorizedResponse();
  }
  const bucket = env?.R2_BENTO_MEDIA;
  if (!bucket) {
    return jsonResponse({ ok: false, error: 'Binding R2_BENTO_MEDIA no configurado' }, 501, true);
  }

  try {
    const form = await request.formData();
    const rawSlug = String(form.get('slug') || '').trim().toLowerCase();
    const file = form.get('file');

    if (!rawSlug || !/^[a-z0-9-]+$/.test(rawSlug)) {
      return jsonResponse({ ok: false, error: 'Slug inválido para audio' }, 400, true);
    }
    if (!file || typeof file.arrayBuffer !== 'function') {
      return jsonResponse({ ok: false, error: 'Archivo .mp3 requerido en el campo file' }, 400, true);
    }

    const buf = await file.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > 15 * 1024 * 1024) {
      return jsonResponse({ ok: false, error: 'El MP3 debe pesar entre 1 B y 15 MB' }, 400, true);
    }

    const r2Key = `vault-audio/entidades/${rawSlug}.mp3`;
    await bucket.put(r2Key, buf, {
      httpMetadata: {
        contentType: 'audio/mpeg',
        cacheControl: 'public, max-age=31536000, immutable'
      }
    });

    return jsonResponse(
      {
        ok: true,
        audio_r2_key: r2Key,
        public_url: `${R2_PUBLIC_BASE}/${r2Key}`,
        size_kb: Number((buf.byteLength / 1024).toFixed(1))
      },
      200,
      true
    );
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Error subiendo MP3 a R2' }, 500, true);
  }
}
