/**
 * functions/api/bento-graph/rooms/tesinasRoom.js
 * ROOM AISLADO V6: Sistema "Atelier de Tesinas + GraphRAG Privado (D1/R2)"
 * Controlador modularizado delgado (<35 líneas).
 *
 * Módulos delegados:
 * - tesinasSeed.js: Esquema D1, índices de rendimiento y datos semilla.
 * - tesinasGrounding.js: Hidratación de Grounding D1/R2 y puentes trans-tesis.
 * - tesinasActions.js: Acciones POST (Crear tesis, Ingesta Flash, Actualizar, Compilar Pro).
 * - tesinasQuery.js: Consultas GET y armado del payload de las 3 columnas.
 */

import { ensureTesinasSchemaAndSeed, canonicalNodeSlug, formatIngCode } from './tesinasSeed.js';
import { handleTesinasQuery } from './tesinasQuery.js';
import { handleTesinasActions, PHASE_2_MASTER_COMPILER_PROMPT } from './tesinasActions.js';

export { canonicalNodeSlug, formatIngCode, ensureTesinasSchemaAndSeed, PHASE_2_MASTER_COMPILER_PROMPT };

export async function handleTesinasRoom(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  await ensureTesinasSchemaAndSeed(db);

  if (request.method === 'GET') {
    return handleTesinasQuery(request, env, jsonHeaders);
  }

  if (request.method === 'POST') {
    const body = await request.json();
    return handleTesinasActions(request, env, jsonHeaders, body);
  }

  return new Response(JSON.stringify({ ok: false, error: 'Método no soportado en tesinasRoom' }), {
    status: 405,
    headers: jsonHeaders
  });
}
