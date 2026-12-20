/**
 * GET /api/v1/puzzles
 * Lista los Puzzles temáticos disponibles con aristas aprobadas y nodos grounded.
 */
import { jsonResponse } from '../_utils.js';

export async function onRequestGet({ env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500);
  }

  try {
    const res = await db
      .prepare(
        `SELECT
          ep.puzzle_slug AS slug,
          COUNT(DISTINCT ep.edge_id) AS total_edges
        FROM bento_edge_puzzles ep
        JOIN bento_edges e ON e.id = ep.edge_id
        JOIN bento_nodes ns ON ns.id = e.source_id
        JOIN bento_nodes nt ON nt.id = e.target_id
        WHERE e.estado_revision = 'aprobado'
          AND ns.status = 'grounded'
          AND nt.status = 'grounded'
        GROUP BY ep.puzzle_slug
        ORDER BY ep.puzzle_slug ASC`
      )
      .all();

    return jsonResponse({
      ok: true,
      puzzles: res.results || []
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Query error' }, 500);
  }
}
