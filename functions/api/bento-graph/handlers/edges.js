/**
 * functions/api/bento-graph/handlers/edges.js
 * Endpoint POST para inserción y refuerzo sináptico sin duplicados de relaciones (edges)
 */
import { ensureSchema } from '../shared/schema.js';
import { upsertOrReinforceEdge } from '../shared/connectors.js';
import { transmuteUrlToR2 } from '../shared/media.js';

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isAuthorizedEdgeWrite(request, env) {
  let hostname = '';
  try {
    hostname = new URL(request.url).hostname.toLowerCase();
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return true;
    }
  } catch {}

  // 1. Cloudflare Zero Trust / Access: válido ÚNICAMENTE en el subdominio protegido grafo.thegreatpuzzleproject.com
  if (hostname === 'grafo.thegreatpuzzleproject.com') {
    const cfAccessJwt = (request.headers.get('cf-access-jwt-assertion') || '').trim();
    if (cfAccessJwt.length > 20) {
      return true;
    }
  }

  // 2. En cualquier otro host (thegreatpuzzleproject.com, *.pages.dev, etc.) exigir Bearer administrativo válido
  const expectedToken = (env?.COLAB_INGEST_TOKEN || env?.ADMIN_TOKEN || '').trim();
  const authHeader = request.headers.get('authorization') || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (expectedToken && provided && timingSafeEqual(provided, expectedToken)) {
    return true;
  }

  return false;
}

export async function handleEdges(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }), {
      status: 500,
      headers: jsonHeaders
    });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Método no permitido' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  if (!isAuthorizedEdgeWrite(request, env)) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Unauthorized: escritura de aristas protegida por Cloudflare Access o token administrativo.'
      }),
      {
        status: 401,
        headers: jsonHeaders
      }
    );
  }

  await ensureSchema(db);
  const body = await request.json();
  if (!body.source_id || !body.target_id || body.source_id === body.target_id) {
    return new Response(JSON.stringify({ ok: false, error: 'Seleccioná dos nodos distintos para tender el puente.' }), {
      status: 400,
      headers: jsonHeaders
    });
  }

  const id = body.id || `edge-${Date.now().toString(36)}`;
  const rawImgs = Array.isArray(body.edge_images_array) ? body.edge_images_array : [];
  const r2Imgs = [];
  for (let i = 0; i < rawImgs.length; i++) {
    r2Imgs.push(await transmuteUrlToR2(rawImgs[i], `${id}-${i + 1}`, 'bento-graph/edges', env));
  }

  const bookTitle = (body.book_or_source_title || body.evidence_book || '').trim();
  const result = await upsertOrReinforceEdge(db, {
    id: body.id || undefined,
    source_id: body.source_id,
    target_id: body.target_id,
    layer: body.layer,
    category: body.category,
    relation_type: body.relation_type,
    relation_label: body.relation_label || body.relation_type,
    weight: body.weight,
    book_or_source_title: bookTitle,
    evidence_book: bookTitle,
    evidence_ref: body.evidence_ref || bookTitle,
    edge_image_url: r2Imgs[0] || body.edge_image_url || '',
    edge_images_array_json: JSON.stringify(r2Imgs),
    evidence_note: body.evidence_note || '',
    legacy_relation_type: body.legacy_relation_type || null,
    external_sync_id: body.external_sync_id || null,
    metadata: body.metadata || body.metadata_json || {}
  });

  const puzzleSlug = String(body.puzzle_slug || '').trim().toLowerCase();
  if (puzzleSlug && /^[a-z0-9-]+$/.test(puzzleSlug) && result?.id) {
    await db
      .prepare('INSERT OR IGNORE INTO bento_edge_puzzles (puzzle_slug, edge_id) VALUES (?1, ?2)')
      .bind(puzzleSlug, result.id)
      .run();
  }

  return new Response(
    JSON.stringify({
      ok: true,
      puzzle_slug: puzzleSlug || null,
      ...result
    }),
    {
      status: 200,
      headers: jsonHeaders
    }
  );
}
