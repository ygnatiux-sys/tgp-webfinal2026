/**
 * functions/api/v1/liminal-bridges.js
 * Tarea separada (no bloqueante en la ingesta) para detectar puentes analógicos
 * entre Macro-Salas distantes usando Cloudflare Vectorize (score >= 0.78 + cero conexión previa).
 *
 * Respeta estrictamente el esqueleto chato de bento_edges (0 columnas SQL nuevas):
 * guarda { capa: 'liminal', expira_en: '+90 días', confianza: score } dentro de metadata_json.
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';
import { embedText768 } from '../../_shared/geminiModels.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestPost({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse({ ok: false, error: 'Sesión no autorizada.' }, 401, true);
  }

  const db = env.DB_BENTO_GRAPH;
  const vecIndex = env.VECTORIZE_GRAFO;
  if (!db) return jsonResponse({ ok: false, error: 'Base de datos no disponible.' }, 500, true);
  if (!vecIndex) return jsonResponse({ ok: false, error: 'Índice vectorial no vinculado.' }, 500, true);

  let body = {};
  try {
    body = await request.json();
  } catch {}

  const minScore = Math.max(0.7, Math.min(0.99, Number(body?.minScore || 0.78)));
  const maxNodesToScan = Math.min(25, Math.max(1, Number(body?.limit || 12)));
  const maxBridges = Math.min(20, Math.max(1, Number(body?.maxBridges || 8)));
  const dryRun = Boolean(body?.dryRun);

  const nodesRes = await db
    .prepare(
      `SELECT n.id, n.slug, n.label, n.type, n.epoch, n.summary, n.dominio,
              (SELECT GROUP_CONCAT(DISTINCT ep.puzzle_slug)
               FROM bento_edges e
               JOIN bento_edge_puzzles ep ON ep.edge_id = e.id
               WHERE e.source_id = n.id OR e.target_id = n.id) AS salas
       FROM bento_nodes n
       ORDER BY n.rowid DESC
       LIMIT ?1`
    )
    .bind(maxNodesToScan)
    .all();

  const sampleNodes = nodesRes?.results || [];
  const existingEdgesRes = await db.prepare(`SELECT source_id, target_id FROM bento_edges`).all();
  const connectedPairs = new Set();
  for (const e of existingEdgesRes?.results || []) {
    connectedPairs.add(`${e.source_id}|${e.target_id}`);
    connectedPairs.add(`${e.target_id}|${e.source_id}`);
  }

  const expiraEn = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
  const suggestions = [];
  const seenPairs = new Set();

  for (const node of sampleNodes) {
    if (suggestions.length >= maxBridges) break;
    const nodeSalas = new Set(
      String(node.salas || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && s !== 'semillero-transito')
    );
    if (nodeSalas.size === 0) continue;

    const text = `${node.label} (${node.type}${node.epoch ? `, ${node.epoch}` : ''}). ${node.summary || ''}`;
    const vec = await embedText768(env, text, 'RETRIEVAL_QUERY', 8000);
    if (!vec) continue;

    const qRes = await vecIndex.query(vec, {
      topK: 8,
      filter: { kind: 'node' },
      returnMetadata: 'all'
    });

    for (const match of qRes?.matches || []) {
      if (suggestions.length >= maxBridges) break;
      const score = Number(match?.score || 0);
      if (score < minScore) continue;

      const targetId = String(match?.metadata?.node_id || String(match?.id || '').replace(/^node:/, '')).trim();
      if (!targetId || targetId === node.id) continue;
      if (connectedPairs.has(`${node.id}|${targetId}`)) continue;

      const pairKey = [node.id, targetId].sort().join('|');
      if (seenPairs.has(pairKey)) continue;

      const targetSalas = String(match?.metadata?.salas || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && s !== 'semillero-transito');
      if (targetSalas.length === 0) continue;

      // Exigir Macro-Salas distantes (cero sala compartida)
      const sharesRoom = targetSalas.some((s) => nodeSalas.has(s));
      if (sharesRoom) continue;

      seenPairs.add(pairKey);
      const roundedScore = Math.round(score * 1000) / 1000;
      const edgeId = `edge-liminal-${String(node.slug || node.id).slice(0, 38)}-${String(match?.metadata?.slug || targetId).slice(0, 38)}`.slice(0, 120);
      const metaObj = {
        capa: 'liminal',
        expira_en: expiraEn,
        confianza: roundedScore,
        origen_salas: Array.from(nodeSalas),
        destino_salas: targetSalas
      };

      if (!dryRun) {
        await db
          .prepare(
            `INSERT OR IGNORE INTO bento_edges (
               id, source_id, target_id, layer, category, relation_type, sub_arista,
               relation_label, nivel_certeza, book_or_source_title, evidence_note,
               metadata_json, estado_revision, estatuto_grafo
             ) VALUES (
               ?1, ?2, ?3, 'analogica', 'ANALOGICA', 'RESUENA_CON', 'paralelo_mitico_simbolico',
               'resuena por afinidad temática entre salas distantes', 'hipotesis_alternativa',
               'Puente analógico sugerido (capa liminal)', ?4,
               ?5, 'pendiente', 'semilla_chat'
             )`
          )
          .bind(
            edgeId,
            node.id,
            targetId,
            `Similitud vectorial ${roundedScore} entre salas distintas; caduca automáticamente en 90 días si no se cura.`,
            JSON.stringify(metaObj)
          )
          .run();
      }

      suggestions.push({
        edgeId,
        source_id: node.id,
        source_label: node.label,
        target_id: targetId,
        target_label: match?.metadata?.label || targetId,
        confianza: roundedScore,
        expira_en: expiraEn
      });
    }
  }

  return jsonResponse(
    {
      ok: true,
      dryRun,
      scannedNodes: sampleNodes.length,
      bridgesCreated: suggestions.length,
      bridges: suggestions
    },
    200,
    true
  );
}
