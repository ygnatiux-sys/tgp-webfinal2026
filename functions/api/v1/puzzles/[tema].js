/**
 * GET /api/v1/puzzles/:tema
 * Consulta SQL "Cuchillo" O(log N) por JOIN indexado sobre bento_edge_puzzles.
 * Respeta doble aduana: e.estado_revision = 'aprobado' y nodos s/t status = 'grounded'.
 * Query params: ?hipotesis=1 para incluir nivel_certeza = 'hipotesis_alternativa'.
 */
import { SUB_ARISTA_VERBOS, jsonResponse, resolveNodeImageUrl, safeJsonParse } from '../_utils.js';

export async function onRequestGet({ params, request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500);
  }

  const tema = String(params?.tema || '').trim().toLowerCase();
  if (!tema || !/^[a-z0-9-]+$/.test(tema)) {
    return jsonResponse({ ok: false, error: 'Slug de puzzle invalido' }, 400);
  }

  const url = new URL(request.url);
  const incluirAlternativas = url.searchParams.get('hipotesis') === '1' ? 1 : 0;

  try {
    const edgesRes = await db
      .prepare(
        `SELECT
          e.id,
          e.source_id,
          e.target_id,
          e.layer,
          e.relation_type AS conector_maestro,
          e.sub_arista,
          e.relation_label,
          e.matiz_tecnico,
          e.nivel_certeza,
          e.anio_inicio,
          e.anio_fin,
          COALESCE(NULLIF(TRIM(e.book_or_source_title), ''), e.evidence_book) AS fuente,
          e.evidence_note AS nota_breve
        FROM bento_edge_puzzles ep
        JOIN bento_edges e ON e.id = ep.edge_id
        JOIN bento_nodes ns ON ns.id = e.source_id
        JOIN bento_nodes nt ON nt.id = e.target_id
        WHERE ep.puzzle_slug = ?1
          AND e.estado_revision = 'aprobado'
          AND ns.status = 'grounded'
          AND nt.status = 'grounded'
          AND (?2 = 1 OR e.nivel_certeza IN ('verificado', 'interpretacion'))
        ORDER BY COALESCE(e.anio_inicio, '9999') ASC, e.id ASC`
      )
      .bind(tema, incluirAlternativas)
      .all();

    const rawEdges = edgesRes.results || [];
    if (rawEdges.length === 0) {
      return jsonResponse({ ok: false, error: `Puzzle '${tema}' sin aristas aprobadas`, puzzle: tema }, 404);
    }

    const nodeIds = Array.from(new Set(rawEdges.flatMap((e) => [e.source_id, e.target_id])));
    const placeholders = nodeIds.map((_, idx) => `?${idx + 1}`).join(', ');
    const nodesRes = await db
      .prepare(
        `SELECT
          id, slug, label, type, subtipo_entidad, wikidata_qid,
          primary_image_url, r2_thumb_key, img_autor, img_licencia,
          summary, epoch, year_start, year_end, region, city_name, lat, lng,
          topics_json, alias_json
        FROM bento_nodes
        WHERE status = 'grounded' AND id IN (${placeholders})
        ORDER BY COALESCE(year_start, 9999) ASC, label ASC`
      )
      .bind(...nodeIds)
      .all();

    const nodes = (nodesRes.results || []).map((n) => ({
      ...n,
      resolved_image_url: resolveNodeImageUrl(n),
      topics: safeJsonParse(n.topics_json, []),
      aliases: safeJsonParse(n.alias_json, [])
    }));

    const edges = rawEdges.map((e) => ({
      ...e,
      verbo_llano: SUB_ARISTA_VERBOS[e.sub_arista] || e.relation_label
    }));

    return jsonResponse({
      ok: true,
      puzzle: tema,
      incluir_hipotesis_alternativa: incluirAlternativas === 1,
      stats: {
        total_nodes: nodes.length,
        total_edges: edges.length,
        conector_counts: edges.reduce((acc, e) => {
          acc[e.conector_maestro] = (acc[e.conector_maestro] || 0) + 1;
          return acc;
        }, {})
      },
      nodes,
      edges
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Query error' }, 500);
  }
}
