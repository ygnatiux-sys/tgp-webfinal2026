/**
 * functions/api/v1/green-graph.js
 * Endpoint privado de lectura para visualizar el grafo completo de The Green Puzzle (DB_GREEN),
 * conservando 100 % de los campos de filtro del Atlas (continent, country_es, category, biome_id,
 * vibe_theme, elevation_m y publish_state) y el resumen de green_dossiers.
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse, safeJsonParse } from './_utils.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestGet({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse({ ok: false, error: 'Sesión no autorizada.' }, 401, true);
  }

  const db = env.DB_GREEN;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Binding DB_GREEN no configurado.' }, 500, true);
  }

  const [nodesRes, edgesRes, dossiersRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, slug, wikidata_id, unesco_id, title_es, title_en,
                continent, country_es, country_en, category, biome_id, vibe_theme,
                lat, lng, elevation_m, summary_es, hero_image_url, publish_state, updated_at
         FROM nodes
         ORDER BY country_es ASC, title_es ASC`
      )
      .all(),
    db
      .prepare(
        `SELECT id, source_id, target_id, relation_type, label_es, label_en, weight, publish_state
         FROM edges`
      )
      .all(),
    db
      .prepare(
        `SELECT slug, country, kind, title_es, publish_state, yellow_reasons_json, hero_r2_key, updated_at
         FROM green_dossiers
         ORDER BY updated_at DESC`
      )
      .all()
  ]);

  const dossiers = (dossiersRes?.results || []).map((d) => ({
    slug: d.slug,
    country: d.country,
    kind: d.kind,
    title_es: d.title_es,
    publish_state: d.publish_state,
    yellow_reasons: safeJsonParse(d.yellow_reasons_json, []),
    hero_r2_key: d.hero_r2_key || null,
    updated_at: d.updated_at
  }));

  return jsonResponse(
    {
      ok: true,
      destino: 'green',
      counts: {
        nodes: (nodesRes?.results || []).length,
        edges: (edgesRes?.results || []).length,
        dossiers: dossiers.length
      },
      nodes: nodesRes?.results || [],
      edges: edgesRes?.results || [],
      dossiers
    },
    200,
    true
  );
}
