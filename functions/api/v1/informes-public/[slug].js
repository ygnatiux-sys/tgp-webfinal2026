/**
 * functions/api/v1/informes-public/[slug].js
 * API pública de solo lectura para informes compartibles (es_compartible = 1).
 * Nunca expone warnings internos, logs técnicos ni payload_crudo_r2_key.
 */
import { PUBLIC_JSON_HEADERS, jsonResponse, safeJsonParse } from '../_utils.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PUBLIC_JSON_HEADERS });
}

export async function onRequestGet({ params, env }) {
  const slug = String(params?.slug || '').trim();
  if (!slug) {
    return jsonResponse({ ok: false, error: 'Slug requerido.' }, 400, false);
  }

  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database unavailable.' }, 500, false);
  }

  const row = await db
    .prepare(
      `SELECT id, slug, titulo, sala_slug, semaforo, es_compartible, resumen_editorial,
              nodos_guardados, aristas_guardadas, entidades_json, created_at
       FROM ingesta_informes
       WHERE slug = ?1 AND es_compartible = 1
       LIMIT 1`
    )
    .bind(slug)
    .first();

  if (!row) {
    return jsonResponse({ ok: false, error: 'Informe no disponible.' }, 404, false);
  }

  const room = await db
    .prepare(`SELECT slug, titulo, estado, dominio FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1`)
    .bind(row.sala_slug)
    .first();

  return jsonResponse(
    {
      ok: true,
      informe: {
        slug: row.slug,
        titulo: row.titulo,
        sala_slug: row.sala_slug,
        sala_titulo: room?.titulo || row.sala_slug,
        sala_publicada: room?.estado === 'publicado',
        resumen_editorial: row.resumen_editorial || '',
        nodos_guardados: Number(row.nodos_guardados || 0),
        aristas_guardadas: Number(row.aristas_guardadas || 0),
        entidades: safeJsonParse(row.entidades_json, { primer_grado: [], segundo_grado: [] }),
        created_at: row.created_at
      }
    },
    200,
    false
  );
}
