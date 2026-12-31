/**
 * functions/api/v1/green-authorize.js
 * Comando `ok-autorizo` para promover un dossier de The Green Puzzle y sus nodos/aristas
 * vinculados a 1 salto desde 'amarillo' -> 'verde' en DB_GREEN (tgreenp-db).
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestPost({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse({ ok: false, error: 'Sesión no autorizada.' }, 401, true);
  }

  const db = env.DB_GREEN;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Binding DB_GREEN no configurado.' }, 500, true);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Body JSON inválido.' }, 400, true);
  }

  const slug = String(body?.slug || '').trim().toLowerCase();
  if (!slug) {
    return jsonResponse({ ok: false, error: 'Falta slug del dossier a autorizar.' }, 400, true);
  }

  const dossierRes = await db
    .prepare(
      `UPDATE green_dossiers
       SET publish_state = 'verde',
           authorized_at = datetime('now'),
           updated_at = datetime('now')
       WHERE slug = ?1`
    )
    .bind(slug)
    .run();
  const promotedDossiers = Number(dossierRes?.meta?.changes || 0);

  let promotedNodes = 0;
  let promotedEdges = 0;

  const primaryNode = await db
    .prepare(`SELECT id FROM nodes WHERE slug = ?1 LIMIT 1`)
    .bind(slug)
    .first();

  if (primaryNode?.id) {
    const pid = primaryNode.id;

    // Promover nodos en 'amarillo': el principal + vecinos a 1 salto
    const nRes = await db
      .prepare(
        `UPDATE nodes
         SET publish_state = 'verde', updated_at = datetime('now')
         WHERE publish_state = 'amarillo'
           AND (
             id = ?1
             OR id IN (SELECT target_id FROM edges WHERE source_id = ?1)
             OR id IN (SELECT source_id FROM edges WHERE target_id = ?1)
           )`
      )
      .bind(pid)
      .run();
    promotedNodes = Number(nRes?.meta?.changes || 0);

    // Promover aristas en 'amarillo' incidentes al nodo principal
    const eRes = await db
      .prepare(
        `UPDATE edges
         SET publish_state = 'verde'
         WHERE publish_state = 'amarillo'
           AND (source_id = ?1 OR target_id = ?1)`
      )
      .bind(pid)
      .run();
    promotedEdges = Number(eRes?.meta?.changes || 0);
  }

  await db
    .prepare(
      `UPDATE green_ingesta_informes
       SET semaforo = 'verde', authorized_at = datetime('now')
       WHERE slug = ?1`
    )
    .bind(slug)
    .run();

  return jsonResponse(
    {
      ok: true,
      slug,
      promoted_dossiers: promotedDossiers,
      promoted_nodes: promotedNodes,
      promoted_edges: promotedEdges
    },
    200,
    true
  );
}
