/**
 * GET /api/v1/entidad/:slug
 * Ficha canónica de una entidad (status = 'grounded') + sus vínculos aprobados y Puzzles.
 */
import { SUB_ARISTA_VERBOS, jsonResponse, resolveNodeImageUrl, safeJsonParse } from '../_utils.js';

export async function onRequestGet({ params, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500);
  }

  const slug = String(params?.slug || '').trim().toLowerCase();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return jsonResponse({ ok: false, error: 'Slug de entidad invalido' }, 400);
  }

  try {
    const node = await db
      .prepare(
        `SELECT
          id, slug, label, type, subtipo_entidad, wikidata_qid,
          primary_image_url, r2_thumb_key, img_autor, img_licencia,
          summary, epoch, year_start, year_end, decade, region, city_name, lat, lng,
          topics_json, alias_json, ecosystem_links_json,
          enriched_data, enriched_at
        FROM bento_nodes
        WHERE slug = ?1 AND status = 'grounded' AND COALESCE(estatuto_grafo, 'canonico') = 'canonico'
        LIMIT 1`
      )
      .bind(slug)
      .first();

    if (!node) {
      return jsonResponse({ ok: false, error: `Entidad '${slug}' no encontrada o pendiente de revision` }, 404);
    }

    const [linksRes, puzzlesRes] = await Promise.all([
      db
        .prepare(
          `SELECT
            e.id, e.source_id, e.target_id, e.layer,
            e.relation_type AS conector_maestro,
            e.sub_arista, e.relation_label, e.matiz_tecnico, e.nivel_certeza,
            e.anio_inicio, e.anio_fin,
            COALESCE(NULLIF(TRIM(e.book_or_source_title), ''), e.evidence_book) AS fuente,
            e.evidence_note AS nota_breve,
            ns.slug AS source_slug, ns.label AS source_label, ns.subtipo_entidad AS source_subtipo,
            ns.primary_image_url AS source_primary_image_url, ns.r2_thumb_key AS source_r2_thumb_key,
            nt.slug AS target_slug, nt.label AS target_label, nt.subtipo_entidad AS target_subtipo,
            nt.primary_image_url AS target_primary_image_url, nt.r2_thumb_key AS target_r2_thumb_key
          FROM bento_edges e
          JOIN bento_nodes ns ON ns.id = e.source_id
          JOIN bento_nodes nt ON nt.id = e.target_id
          WHERE (e.source_id = ?1 OR e.target_id = ?1)
            AND e.estado_revision = 'aprobado'
            AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
            AND ns.status = 'grounded'
            AND COALESCE(ns.estatuto_grafo, 'canonico') = 'canonico'
            AND nt.status = 'grounded'
            AND COALESCE(nt.estatuto_grafo, 'canonico') = 'canonico'
          ORDER BY COALESCE(e.anio_inicio, '9999') ASC, e.id ASC`
        )
        .bind(node.id)
        .all(),
      db
        .prepare(
          `SELECT DISTINCT ep.puzzle_slug
          FROM bento_edge_puzzles ep
          JOIN bento_edges e ON e.id = ep.edge_id
          WHERE (e.source_id = ?1 OR e.target_id = ?1)
            AND e.estado_revision = 'aprobado'
            AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
          ORDER BY ep.puzzle_slug ASC`
        )
        .bind(node.id)
        .all()
    ]);

    const connections = (linksRes.results || []).map((e) => {
      const isOutgoing = e.source_id === node.id;
      return {
        id: e.id,
        direction: isOutgoing ? 'outgoing' : 'incoming',
        layer: e.layer,
        conector_maestro: e.conector_maestro,
        sub_arista: e.sub_arista,
        verbo_llano: SUB_ARISTA_VERBOS[e.sub_arista] || e.relation_label,
        relation_label: e.relation_label,
        matiz_tecnico: e.matiz_tecnico,
        nivel_certeza: e.nivel_certeza,
        anio_inicio: e.anio_inicio,
        anio_fin: e.anio_fin,
        fuente: e.fuente,
        nota_breve: e.nota_breve,
        other: isOutgoing
          ? {
              id: e.target_id,
              slug: e.target_slug,
              label: e.target_label,
              subtipo_entidad: e.target_subtipo,
              r2_thumb_key: e.target_r2_thumb_key,
              primary_image_url: e.target_primary_image_url,
              resolved_image_url: resolveNodeImageUrl({
                r2_thumb_key: e.target_r2_thumb_key,
                primary_image_url: e.target_primary_image_url
              })
            }
          : {
              id: e.source_id,
              slug: e.source_slug,
              label: e.source_label,
              subtipo_entidad: e.source_subtipo,
              r2_thumb_key: e.source_r2_thumb_key,
              primary_image_url: e.source_primary_image_url,
              resolved_image_url: resolveNodeImageUrl({
                r2_thumb_key: e.source_r2_thumb_key,
                primary_image_url: e.source_primary_image_url
              })
            }
      };
    });

    return jsonResponse({
      ok: true,
      entidad: {
        id: node.id,
        slug: node.slug,
        label: node.label,
        type: node.type,
        subtipo_entidad: node.subtipo_entidad,
        wikidata_qid: node.wikidata_qid,
        primary_image_url: node.primary_image_url,
        r2_thumb_key: node.r2_thumb_key,
        resolved_image_url: resolveNodeImageUrl(node),
        img_autor: node.img_autor,
        img_licencia: node.img_licencia,
        summary: node.summary,
        epoch: node.epoch,
        year_start: node.year_start,
        year_end: node.year_end,
        decade: node.decade,
        region: node.region,
        city_name: node.city_name,
        lat: node.lat,
        lng: node.lng,
        topics: safeJsonParse(node.topics_json, []),
        aliases: safeJsonParse(node.alias_json, []),
        ecosystem_links: safeJsonParse(node.ecosystem_links_json, []),
        enriched_data: safeJsonParse(node.enriched_data, null),
        enriched_at: node.enriched_at || null
      },
      puzzles: (puzzlesRes.results || []).map((p) => p.puzzle_slug),
      connections
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Query error' }, 500);
  }
}
