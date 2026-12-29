/**
 * GET /api/v1/puzzles/:tema
 * Consulta SQL "Cuchillo" O(log N) por JOIN indexado sobre bento_edge_puzzles.
 * Respeta doble aduana: e.estado_revision = 'aprobado' y nodos s/t status = 'grounded'.
 * Query params: ?hipotesis=1 para incluir nivel_certeza = 'hipotesis_alternativa'.
 */
import {
  PRIVATE_JSON_HEADERS,
  SUB_ARISTA_VERBOS,
  isAuthorizedGrafoRequest,
  jsonResponse,
  resolveNodeImageUrl,
  safeJsonParse
} from '../_utils.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestPatch({ params, request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse(
      { ok: false, error: 'Unauthorized: cambio de visibilidad protegido por Cloudflare Access.' },
      401,
      true
    );
  }

  const tema = String(params?.tema || '').trim().toLowerCase();
  if (!tema || !/^[a-z0-9-]+$/.test(tema)) {
    return jsonResponse({ ok: false, error: 'Slug de puzzle invalido' }, 400, true);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const existing = await db
      .prepare('SELECT slug, titulo, estado FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1')
      .bind(tema)
      .first();

    let nextEstado = String(body?.estado || '').trim().toLowerCase();
    if (nextEstado !== 'borrador' && nextEstado !== 'publicado') {
      nextEstado = existing?.estado === 'publicado' ? 'borrador' : 'publicado';
    }

    await db
      .prepare(
        `INSERT INTO bento_puzzles_registry (slug, titulo, estado)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(slug) DO UPDATE SET
           estado = excluded.estado,
           updated_at = CURRENT_TIMESTAMP`
      )
      .bind(tema, existing?.titulo || tema, nextEstado)
      .run();

    return jsonResponse({ ok: true, slug: tema, estado: nextEstado }, 200, true);
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Update error' }, 500, true);
  }
}

export async function onRequestGet({ params, request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500);
  }

  const tema = String(params?.tema || '').trim().toLowerCase();
  if (!tema || !/^[a-z0-9-]+$/.test(tema)) {
    return jsonResponse({ ok: false, error: 'Slug de puzzle invalido' }, 400);
  }

  const authorized = isAuthorizedGrafoRequest(request, env);
  const url = new URL(request.url);
  const incluirAlternativas = url.searchParams.get('hipotesis') === '1' ? 1 : 0;
  const rawEstatuto = String(url.searchParams.get('estatuto') || 'canonico').trim().toLowerCase();
  const estatutoMode = authorized && (rawEstatuto === 'todos' || rawEstatuto === 'semilla_chat') ? rawEstatuto : 'canonico';
  const incluirLiminal = authorized && url.searchParams.get('incluir_liminal') === '1';
  const liminalClause = incluirLiminal
    ? ''
    : " AND COALESCE(json_extract(e.metadata_json, '$.capa'), '') != 'liminal'";
  const edgeEstatutoClause =
    estatutoMode === 'todos'
      ? ''
      : estatutoMode === 'semilla_chat'
        ? " AND COALESCE(e.estatuto_grafo, 'canonico') = 'semilla_chat'"
        : " AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'";
  const nodeEstatutoClause =
    estatutoMode === 'canonico'
      ? " AND COALESCE(ns.estatuto_grafo, 'canonico') = 'canonico' AND COALESCE(nt.estatuto_grafo, 'canonico') = 'canonico'"
      : '';
  const selectNodeEstatutoClause =
    estatutoMode === 'canonico'
      ? " AND COALESCE(estatuto_grafo, 'canonico') = 'canonico'"
      : '';

  try {
    const regRow = await db
      .prepare(
        'SELECT slug, titulo, descripcion, categoria_hub, dominio, estado FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1'
      )
      .bind(tema)
      .first();

    const estado = regRow?.estado || 'borrador';
    if (!authorized && estado !== 'publicado') {
      return jsonResponse({ ok: false, error: 'Puzzle no encontrado' }, 404);
    }
    const edgesRes = await db
      .prepare(
        `SELECT
          e.id,
          e.source_id,
          e.target_id,
          e.layer,
          e.relation_type AS conector_maestro,
          e.sub_arista,
          e.weight,
          e.relation_label,
          e.matiz_tecnico,
          e.nivel_certeza,
          e.anio_inicio,
          e.anio_fin,
          COALESCE(NULLIF(TRIM(e.book_or_source_title), ''), e.evidence_book) AS fuente,
          e.evidence_note AS nota_breve,
          COALESCE(e.estatuto_grafo, 'canonico') AS estatuto_grafo
        FROM bento_edge_puzzles ep
        JOIN bento_edges e ON e.id = ep.edge_id
        JOIN bento_nodes ns ON ns.id = e.source_id
        JOIN bento_nodes nt ON nt.id = e.target_id
        WHERE ep.puzzle_slug = ?1
          AND (e.estado_revision = 'aprobado' OR COALESCE(e.estatuto_grafo, 'canonico') = 'semilla_chat')${edgeEstatutoClause}${liminalClause}
          AND (ns.status = 'grounded' OR COALESCE(ns.estatuto_grafo, 'canonico') = 'semilla_chat')
          AND (nt.status = 'grounded' OR COALESCE(nt.estatuto_grafo, 'canonico') = 'semilla_chat')${nodeEstatutoClause}
          AND (?2 = 1 OR e.nivel_certeza IN ('verificado', 'interpretacion'))
        ORDER BY COALESCE(e.anio_inicio, '9999') ASC, e.id ASC`
      )
      .bind(tema, incluirAlternativas)
      .all();

    const rawEdges = edgesRes.results || [];
    if (rawEdges.length === 0) {
      if (!authorized) {
        return jsonResponse({ ok: false, error: 'Puzzle no encontrado' }, 404);
      }
      return jsonResponse(
        {
          ok: true,
          puzzle: tema,
          meta: regRow || { slug: tema, titulo: tema, descripcion: null, categoria_hub: null, estado },
          incluir_hipotesis_alternativa: incluirAlternativas === 1,
          stats: { total_nodes: 0, total_edges: 0, conector_counts: {} },
          nodes: [],
          edges: []
        },
        200,
        true
      );
    }

    const nodeIds = Array.from(new Set(rawEdges.flatMap((e) => [e.source_id, e.target_id])));
    const placeholders = nodeIds.map((_, idx) => `?${idx + 1}`).join(', ');
    const nodesRes = await db
      .prepare(
        `SELECT
          id, slug, label, type, subtipo_entidad, wikidata_qid,
          primary_image_url, r2_thumb_key, img_autor, img_licencia,
          summary, epoch, year_start, year_end, region, city_name, lat, lng,
          dominio, capa_editorial, estatuto_epistemico, soporte_evidencia,
          metadata_json,
          COALESCE(estatuto_grafo, 'canonico') AS estatuto_grafo,
          topics_json, alias_json, rag_books_count, rag_books_preview_json,
          galeria_json, textos_primarios_json
        FROM bento_nodes
        WHERE (status = 'grounded' OR COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat')${selectNodeEstatutoClause}
          AND id IN (${placeholders})
        ORDER BY COALESCE(year_start, 9999) ASC, label ASC`
      )
      .bind(...nodeIds)
      .all();

    const nodes = (nodesRes.results || []).map((n) => {
      const baseNode = {
        id: n.id,
        slug: n.slug,
        label: n.label,
        type: n.type,
        subtipo_entidad: n.subtipo_entidad,
        wikidata_qid: n.wikidata_qid,
        primary_image_url: n.primary_image_url,
        r2_thumb_key: n.r2_thumb_key,
        img_autor: n.img_autor,
        img_licencia: n.img_licencia,
        summary: n.summary,
        epoch: n.epoch,
        year_start: n.year_start,
        year_end: n.year_end,
        region: n.region,
        city_name: n.city_name,
        lat: n.lat,
        lng: n.lng,
        dominio: n.dominio || null,
        capa_editorial: n.capa_editorial || 'archivo_historico',
        estatuto_epistemico: n.estatuto_epistemico || 'consenso_documentado',
        soporte_evidencia: n.soporte_evidencia || null,
        metadata: safeJsonParse(n.metadata_json, {}),
        resolved_image_url: resolveNodeImageUrl(n),
        topics: safeJsonParse(n.topics_json, []),
        aliases: safeJsonParse(n.alias_json, []),
        galeria: safeJsonParse(n.galeria_json, []),
        textos_primarios: safeJsonParse(n.textos_primarios_json, [])
      };
      if (authorized) {
        baseNode.rag_books_count = Number(n.rag_books_count || 0);
        baseNode.rag_books_preview = safeJsonParse(n.rag_books_preview_json, []);
      }
      return baseNode;
    });

    const edges = rawEdges.map((e) => ({
      ...e,
      verbo_llano: SUB_ARISTA_VERBOS[e.sub_arista] || e.relation_label
    }));

    return jsonResponse(
      {
        ok: true,
        puzzle: tema,
        meta: regRow || { slug: tema, titulo: tema, descripcion: null, categoria_hub: null, estado },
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
      },
      200,
      authorized
    );
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Query error' }, 500, authorized);
  }
}
