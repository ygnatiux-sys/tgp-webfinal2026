/**
 * GET /api/v1/mesas/:slug
 * Ejecuta dinámicamente el recorte virtual (Zettelkasten) definido en `mesas_ensayo.filtros_json`
 * sobre `bento_nodes` y `bento_edges`, priorizando nodos con puentes inter-dominio.
 * Aislamiento de caché estricto: `Cache-Control: private, no-store` cuando está autenticado.
 */
import {
  SUB_ARISTA_VERBOS,
  isAuthorizedGrafoRequest,
  resolveNodeImageUrl,
  safeJsonParse
} from '../_utils.js';

function makeMesaDetailResponse(payload, status, isPrivate) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': isPrivate
        ? 'private, no-store'
        : 'public, max-age=120, s-maxage=600, stale-while-revalidate=1800'
    }
  });
}

function asCleanList(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map((x) => String(x || '').trim()).filter(Boolean);
}

export async function onRequestGet({ params, request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return makeMesaDetailResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }

  const slug = String(params?.slug || '').trim().toLowerCase();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return makeMesaDetailResponse({ ok: false, error: 'Slug de mesa invalido' }, 400, true);
  }

  const authorized = isAuthorizedGrafoRequest(request, env);

  try {
    const mesaRow = await db
      .prepare('SELECT slug, titulo, descripcion, filtros_json, estado, updated_at FROM mesas_ensayo WHERE slug = ?1 LIMIT 1')
      .bind(slug)
      .first();

    if (!mesaRow || (!authorized && mesaRow.estado !== 'publicado')) {
      return makeMesaDetailResponse({ ok: false, error: 'Mesa de ensayo no encontrada' }, 404, authorized);
    }

    const filtros = safeJsonParse(mesaRow.filtros_json, {});
    const dominios = asCleanList(filtros.dominios);
    const salas = asCleanList(filtros.salas);
    const capas = asCleanList(filtros.capas);
    const estatutos = asCleanList(filtros.estatutos);
    const soportes = asCleanList(filtros.soportes);

    const whereClauses = ["n.status = 'grounded'"];
    const binds = [];
    let paramIdx = 1;

    const addInClause = (col, values) => {
      if (values.length === 0) return;
      const ph = values.map(() => `?${paramIdx++}`).join(', ');
      whereClauses.push(`${col} IN (${ph})`);
      binds.push(...values);
    };

    addInClause('n.dominio', dominios);
    addInClause('n.capa_editorial', capas);
    addInClause('n.estatuto_epistemico', estatutos);
    addInClause('n.soporte_evidencia', soportes);

    if (salas.length > 0) {
      const ph = salas.map(() => `?${paramIdx++}`).join(', ');
      whereClauses.push(
        `n.id IN (
          SELECT e.source_id FROM bento_edges e JOIN bento_edge_puzzles ep ON ep.edge_id = e.id WHERE ep.puzzle_slug IN (${ph}) AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
          UNION
          SELECT e.target_id FROM bento_edges e JOIN bento_edge_puzzles ep ON ep.edge_id = e.id WHERE ep.puzzle_slug IN (${ph}) AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
        )`
      );
      binds.push(...salas, ...salas);
    }

    const nodesRes = await db
      .prepare(
        `SELECT
          n.id, n.slug, n.label, n.type, n.subtipo_entidad, n.wikidata_qid,
          n.primary_image_url, n.r2_thumb_key, n.summary, n.epoch, n.year_start, n.year_end,
          n.region, n.city_name, n.dominio, n.capa_editorial, n.estatuto_epistemico, n.soporte_evidencia
        FROM bento_nodes n
        WHERE ${whereClauses.join(' AND ')}
          AND COALESCE(n.estatuto_grafo, 'canonico') = 'canonico'
        ORDER BY COALESCE(n.year_start, 9999) ASC, n.label ASC`
      )
      .bind(...binds)
      .all();

    const rawNodes = nodesRes.results || [];
    if (rawNodes.length === 0) {
      return makeMesaDetailResponse(
        {
          ok: true,
          mesa: {
            slug: mesaRow.slug,
            titulo: mesaRow.titulo,
            descripcion: mesaRow.descripcion || '',
            filtros,
            estado: mesaRow.estado
          },
          stats: { total_nodes: 0, total_edges: 0, inter_domain_edges: 0, bridge_nodes: 0 },
          nodes: [],
          edges: []
        },
        200,
        authorized
      );
    }

    const nodeById = new Map();
    rawNodes.forEach((n) => nodeById.set(n.id, n));

    // Aristas internas del recorte (ambos extremos dentro del conjunto de nodos)
    const edgesRes = await db
      .prepare(
        `SELECT
          e.id, e.source_id, e.target_id, e.layer,
          e.relation_type AS conector_maestro, e.sub_arista, e.relation_label,
          e.nivel_certeza,
          COALESCE(NULLIF(TRIM(e.book_or_source_title), ''), e.evidence_book) AS fuente,
          e.evidence_note AS nota_breve
        FROM bento_edges e
        WHERE COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
          AND e.source_id IN (SELECT id FROM bento_nodes n WHERE ${whereClauses.join(' AND ')} AND COALESCE(n.estatuto_grafo, 'canonico') = 'canonico')
          AND e.target_id IN (SELECT id FROM bento_nodes n WHERE ${whereClauses.join(' AND ')} AND COALESCE(n.estatuto_grafo, 'canonico') = 'canonico')
        ORDER BY e.id ASC`
      )
      .bind(...binds)
      .all();

    const bridgeCountByNode = new Map();
    const degreeByNode = new Map();
    let interDomainEdges = 0;

    const edges = (edgesRes.results || [])
      .filter((e) => nodeById.has(e.source_id) && nodeById.has(e.target_id))
      .map((e) => {
        const src = nodeById.get(e.source_id);
        const tgt = nodeById.get(e.target_id);
        const isInterDomain = Boolean(src.dominio && tgt.dominio && src.dominio !== tgt.dominio);
        degreeByNode.set(e.source_id, (degreeByNode.get(e.source_id) || 0) + 1);
        degreeByNode.set(e.target_id, (degreeByNode.get(e.target_id) || 0) + 1);
        if (isInterDomain) {
          interDomainEdges += 1;
          bridgeCountByNode.set(e.source_id, (bridgeCountByNode.get(e.source_id) || 0) + 1);
          bridgeCountByNode.set(e.target_id, (bridgeCountByNode.get(e.target_id) || 0) + 1);
        }
        return {
          ...e,
          source_label: src.label,
          source_slug: src.slug,
          source_dominio: src.dominio,
          target_label: tgt.label,
          target_slug: tgt.slug,
          target_dominio: tgt.dominio,
          is_inter_domain: isInterDomain,
          verbo_llano: SUB_ARISTA_VERBOS[e.sub_arista] || e.relation_label
        };
      });

    // Sala principal publicada de cada nodo (opcional, para enlace rápido)
    const nodes = rawNodes
      .map((n) => ({
        id: n.id,
        slug: n.slug,
        label: n.label,
        type: n.type,
        subtipo_entidad: n.subtipo_entidad,
        wikidata_qid: n.wikidata_qid,
        summary: n.summary,
        epoch: n.epoch,
        year_start: n.year_start,
        year_end: n.year_end,
        region: n.region,
        city_name: n.city_name,
        dominio: n.dominio,
        capa_editorial: n.capa_editorial || 'archivo_historico',
        estatuto_epistemico: n.estatuto_epistemico || 'consenso_documentado',
        soporte_evidencia: n.soporte_evidencia || null,
        resolved_image_url: resolveNodeImageUrl(n),
        degree: degreeByNode.get(n.id) || 0,
        bridge_count: bridgeCountByNode.get(n.id) || 0
      }))
      .sort(
        (a, b) =>
          b.bridge_count - a.bridge_count ||
          b.degree - a.degree ||
          (a.year_start ?? 9999) - (b.year_start ?? 9999) ||
          a.label.localeCompare(b.label, 'es')
      );

    const bridgeNodesCount = nodes.filter((n) => n.bridge_count > 0).length;

    return makeMesaDetailResponse(
      {
        ok: true,
        mesa: {
          slug: mesaRow.slug,
          titulo: mesaRow.titulo,
          descripcion: mesaRow.descripcion || '',
          filtros,
          estado: mesaRow.estado
        },
        stats: {
          total_nodes: nodes.length,
          total_edges: edges.length,
          inter_domain_edges: interDomainEdges,
          bridge_nodes: bridgeNodesCount
        },
        nodes,
        edges
      },
      200,
      authorized
    );
  } catch (err) {
    return makeMesaDetailResponse({ ok: false, error: err?.message || 'Mesa detail error' }, 500, true);
  }
}
