/**
 * functions/api/bento-graph/handlers/promote.js
 * POST /api/bento-graph/promote
 * Asciende un nodo o arista del Carril Vivero ('semilla_chat') a Oficial ('canonico').
 * Si se asciende una arista, promueve automáticamente en el mismo batch ambos nodos extremos
 * (source_id y target_id) si aún estaban en 'semilla_chat', evitando aristas oficiales huérfanas.
 */
import { isAuthorizedGrafoRequest } from '../../v1/_utils.js';

export async function handlePromote(request, env, jsonHeaders) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Método no permitido (usa POST).' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  if (!isAuthorizedGrafoRequest(request, env)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Unauthorized: requiere sesión Cloudflare Access o Bearer token.' }),
      { status: 401, headers: jsonHeaders }
    );
  }

  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }), {
      status: 500,
      headers: jsonHeaders
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Body JSON inválido.' }), {
      status: 400,
      headers: jsonHeaders
    });
  }

  const entityType = String(body?.entityType || '').trim().toLowerCase();
  const id = String(body?.id || '').trim();

  if (!id || (entityType !== 'node' && entityType !== 'edge')) {
    return new Response(
      JSON.stringify({ ok: false, error: "Parámetros inválidos: requiere { entityType: 'node' | 'edge', id }." }),
      { status: 400, headers: jsonHeaders }
    );
  }

  if (entityType === 'node') {
    const existing = await db
      .prepare('SELECT id, label, estatuto_grafo FROM bento_nodes WHERE id = ?1 LIMIT 1')
      .bind(id)
      .first();

    if (!existing) {
      return new Response(JSON.stringify({ ok: false, error: `Nodo no encontrado: ${id}` }), {
        status: 404,
        headers: jsonHeaders
      });
    }

    await db
      .prepare(
        `UPDATE bento_nodes
         SET estatuto_grafo = 'canonico',
             status = 'grounded',
             actualizado_en = datetime('now')
         WHERE id = ?1`
      )
      .bind(id)
      .run();

    return new Response(
      JSON.stringify({
        ok: true,
        entityType: 'node',
        id,
        estatuto_grafo: 'canonico',
        promotedNodeIds: [id]
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // entityType === 'edge': ascenso en cascada (arista + extremos si aún estaban en semilla_chat)
  const edgeRow = await db
    .prepare('SELECT id, source_id, target_id, estatuto_grafo FROM bento_edges WHERE id = ?1 LIMIT 1')
    .bind(id)
    .first();

  if (!edgeRow) {
    return new Response(JSON.stringify({ ok: false, error: `Arista no encontrada: ${id}` }), {
      status: 404,
      headers: jsonHeaders
    });
  }

  const stmts = [
    db
      .prepare(
        `UPDATE bento_edges
         SET estatuto_grafo = 'canonico',
             estado_revision = 'aprobado'
         WHERE id = ?1`
      )
      .bind(id),
    db
      .prepare(
        `UPDATE bento_nodes
         SET estatuto_grafo = 'canonico',
             status = 'grounded',
             actualizado_en = datetime('now')
         WHERE id IN (?1, ?2)
           AND COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat'`
      )
      .bind(edgeRow.source_id, edgeRow.target_id)
  ];

  await db.batch(stmts);

  return new Response(
    JSON.stringify({
      ok: true,
      entityType: 'edge',
      id,
      estatuto_grafo: 'canonico',
      promotedNodeIds: [edgeRow.source_id, edgeRow.target_id]
    }),
    { status: 200, headers: jsonHeaders }
  );
}
