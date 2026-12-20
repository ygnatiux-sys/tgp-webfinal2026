/**
 * GET / POST /api/v1/aduana
 * Cola de revisión de la Doble Aduana (nodos 'auto_soma_pending' y aristas 'pendiente').
 *  - GET: devuelve los elementos pendientes de aprobación (solo lectura).
 *  - POST: aprueba o rechaza lotes (protegido con Bearer COLAB_INGEST_TOKEN).
 */
import { jsonResponse } from './_utils.js';

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function onRequestGet({ env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500);
  }

  try {
    const [pendingNodes, pendingEdges] = await Promise.all([
      db
        .prepare(
          `SELECT id, slug, label, type, subtipo_entidad, wikidata_qid, epoch, year_start, year_end, created_at
           FROM bento_nodes
           WHERE status = 'auto_soma_pending'
           ORDER BY created_at DESC LIMIT 100`
        )
        .all(),
      db
        .prepare(
          `SELECT
             e.id, e.source_id, e.target_id, e.relation_type, e.sub_arista,
             e.relation_label, e.nivel_certeza, e.book_or_source_title AS fuente,
             GROUP_CONCAT(ep.puzzle_slug, ',') AS puzzles
           FROM bento_edges e
           LEFT JOIN bento_edge_puzzles ep ON ep.edge_id = e.id
           WHERE e.estado_revision = 'pendiente'
           GROUP BY e.id
           ORDER BY e.created_at DESC LIMIT 100`
        )
        .all()
    ]);

    return jsonResponse({
      ok: true,
      counts: {
        pending_nodes: (pendingNodes.results || []).length,
        pending_edges: (pendingEdges.results || []).length
      },
      pending_nodes: pendingNodes.results || [],
      pending_edges: pendingEdges.results || []
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Error consultando Aduana' }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500);
  }

  const expectedToken = env.COLAB_INGEST_TOKEN;
  if (!expectedToken) {
    return jsonResponse({ ok: false, error: 'COLAB_INGEST_TOKEN no configurado (fail-closed)' }, 503);
  }

  const authHeader = request.headers.get('authorization') || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!timingSafeEqual(provided, expectedToken)) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'JSON invalido' }, 400);
  }

  const action = body?.action === 'reject' ? 'reject' : 'approve';
  const nodeIds = Array.isArray(body?.node_ids) ? body.node_ids.filter(Boolean) : [];
  const edgeIds = Array.isArray(body?.edge_ids) ? body.edge_ids.filter(Boolean) : [];

  let updatedNodes = 0;
  let updatedEdges = 0;

  for (const id of nodeIds) {
    if (action === 'approve') {
      await db
        .prepare("UPDATE bento_nodes SET status = 'grounded', actualizado_en = datetime('now') WHERE id = ?1")
        .bind(id)
        .run();
    } else {
      await db
        .prepare("DELETE FROM bento_nodes WHERE id = ?1 AND status = 'auto_soma_pending'")
        .bind(id)
        .run();
    }
    updatedNodes++;
  }

  for (const id of edgeIds) {
    if (action === 'approve') {
      await db
        .prepare("UPDATE bento_edges SET estado_revision = 'aprobado' WHERE id = ?1")
        .bind(id)
        .run();
    } else {
      await db
        .prepare("DELETE FROM bento_edges WHERE id = ?1 AND estado_revision = 'pendiente'")
        .bind(id)
        .run();
    }
    updatedEdges++;
  }

  return jsonResponse({
    ok: true,
    action,
    updated_nodes: updatedNodes,
    updated_edges: updatedEdges
  });
}
