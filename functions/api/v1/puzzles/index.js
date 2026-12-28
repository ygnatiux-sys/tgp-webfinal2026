/**
 * GET /api/v1/puzzles
 * Lista los Puzzles temáticos:
 * - Tráfico público (atlas.*): únicamente estado = 'publicado' con aristas aprobadas.
 * - Tráfico autorizado (grafo.* con Access / localhost / Bearer): todos (publicados + borradores con 0 aristas).
 */
import { isAuthorizedGrafoRequest, jsonResponse } from '../_utils.js';

export async function onRequestGet({ request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500);
  }

  const authorized = isAuthorizedGrafoRequest(request, env);

  try {
    if (!authorized) {
      const res = await db
        .prepare(
          `SELECT
            r.slug AS slug,
            r.titulo AS titulo,
            r.descripcion AS descripcion,
            r.categoria_hub AS categoria_hub,
            r.estado AS estado,
            COUNT(DISTINCT ep.edge_id) AS total_edges
          FROM bento_puzzles_registry r
          JOIN bento_edge_puzzles ep ON ep.puzzle_slug = r.slug
          JOIN bento_edges e ON e.id = ep.edge_id
          JOIN bento_nodes ns ON ns.id = e.source_id
          JOIN bento_nodes nt ON nt.id = e.target_id
          WHERE r.estado = 'publicado'
            AND e.estado_revision = 'aprobado'
            AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
            AND ns.status = 'grounded'
            AND COALESCE(ns.estatuto_grafo, 'canonico') = 'canonico'
            AND nt.status = 'grounded'
            AND COALESCE(nt.estatuto_grafo, 'canonico') = 'canonico'
          GROUP BY r.slug
          ORDER BY r.slug ASC`
        )
        .all();

      return jsonResponse({
        ok: true,
        puzzles: res.results || []
      });
    }

    const res = await db
      .prepare(
        `SELECT
          r.slug AS slug,
          r.titulo AS titulo,
          r.descripcion AS descripcion,
          r.categoria_hub AS categoria_hub,
          r.estado AS estado,
          COUNT(DISTINCT CASE
            WHEN e.id IS NOT NULL AND ns.id IS NOT NULL AND nt.id IS NOT NULL
            THEN ep.edge_id
          END) AS total_edges
        FROM bento_puzzles_registry r
        LEFT JOIN bento_edge_puzzles ep ON ep.puzzle_slug = r.slug
        LEFT JOIN bento_edges e ON e.id = ep.edge_id AND e.estado_revision = 'aprobado' AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
        LEFT JOIN bento_nodes ns ON ns.id = e.source_id AND ns.status = 'grounded' AND COALESCE(ns.estatuto_grafo, 'canonico') = 'canonico'
        LEFT JOIN bento_nodes nt ON nt.id = e.target_id AND nt.status = 'grounded' AND COALESCE(nt.estatuto_grafo, 'canonico') = 'canonico'
        GROUP BY r.slug
        ORDER BY CASE WHEN r.estado = 'publicado' THEN 0 ELSE 1 END, r.slug ASC`
      )
      .all();

    return jsonResponse(
      {
        ok: true,
        puzzles: res.results || []
      },
      200,
      true
    );
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Query error' }, 500, authorized);
  }
}
