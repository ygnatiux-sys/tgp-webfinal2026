/**
 * functions/api/v1/green-graph.js
 * Endpoint privado de lectura para The Green Puzzle (DB_GREEN):
 *  - GET /api/v1/green-graph              -> grafo completo (nodes, edges, dossiers resumen)
 *  - GET /api/v1/green-graph?slug=<slug>  -> detalle completo de un dossier + nodos y aristas a 1 salto (para preview al 50%)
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

  const url = new URL(request.url);
  const slugParam = (url.searchParams.get('slug') || '').trim().toLowerCase();

  if (slugParam) {
    const [dossierRow, primaryNode, mediaAssetsRes, magazineRow] = await Promise.all([
      db
        .prepare(
          `SELECT id, slug, country, kind, title_es, title_en, wikidata_id, biome_id, vibe_theme,
                  summary_md, dossier_json, hero_r2_key, gallery_json, source_url, license,
                  publish_state, yellow_reasons_json, created_at, updated_at, authorized_at,
                  entity_kind, wwf_biome_code, editorial_hook_es, magazine_pool_json, magazine_edition_json
           FROM green_dossiers
           WHERE slug = ?1
           LIMIT 1`
        )
        .bind(slugParam)
        .first(),
      db
        .prepare(
          `SELECT id, slug, wikidata_id, unesco_id, title_es, title_en,
                  continent, country_es, country_en, category, biome_id, vibe_theme,
                  lat, lng, elevation_m, summary_es, hero_image_url, image_credit, publish_state, updated_at,
                  entity_kind, wwf_biome_code, ecoregion_id, iucn_category, scientific_name,
                  editorial_hook_es, editorial_hook_en, magazine_pool_json
           FROM nodes
           WHERE slug = ?1
           LIMIT 1`
        )
        .bind(slugParam)
        .first(),
      db
        .prepare(
          `SELECT slot, r2_key, vectorized_at
           FROM green_media_assets
           WHERE slug = ?1`
        )
        .bind(slugParam)
        .all(),
      db
        .prepare(
          `SELECT id, slug, country, collection_type, park_scope, wwf_biome_code,
                  title_es, subtitle_es, public_hub_es, volume_number, isbn_code,
                  status, r2_folder, cover_r2_key, center_spread_r2_key,
                  pages_count, photos_count, edition_json, updated_at
           FROM green_magazines
           WHERE slug = ?1
           LIMIT 1`
        )
        .bind(slugParam)
        .first()
        .catch(() => null)
    ]);

    if (!dossierRow && !primaryNode) {
      return jsonResponse({ ok: false, error: 'Dossier o nodo no encontrado en DB_GREEN.' }, 404, true);
    }

    let edges = [];
    let relatedNodes = primaryNode ? [primaryNode] : [];

    if (primaryNode?.id) {
      const pid = primaryNode.id;
      const [edgesRes, neighborsRes] = await Promise.all([
        db
          .prepare(
            `SELECT id, source_id, target_id, relation_type, label_es, label_en, weight, publish_state
             FROM edges
             WHERE source_id = ?1 OR target_id = ?1`
          )
          .bind(pid)
          .all(),
        db
          .prepare(
            `SELECT id, slug, wikidata_id, title_es, title_en, continent, country_es, category,
                    biome_id, vibe_theme, lat, lng, elevation_m, summary_es, publish_state
             FROM nodes
             WHERE id = ?1
                OR id IN (SELECT target_id FROM edges WHERE source_id = ?1)
                OR id IN (SELECT source_id FROM edges WHERE target_id = ?1)`
          )
          .bind(pid)
          .all()
      ]);
      edges = edgesRes?.results || [];
      relatedNodes = neighborsRes?.results || relatedNodes;
    }

    const singleCountrySlug = String(dossierRow?.country || primaryNode?.country_es || 'argentina')
      .trim()
      .toLowerCase();
    const singleEk = String(dossierRow?.entity_kind || primaryNode?.entity_kind || '').trim().toLowerCase();
    const singleKind = String(dossierRow?.kind || '').trim().toLowerCase();
    const singleSection =
      singleEk === 'protected_area' || (!singleEk && singleKind === 'parque')
        ? 'parques'
        : singleEk === 'biome' || (!singleEk && singleKind === 'bioma')
          ? 'biomas'
          : 'regiones';
    const singleDossierPath = `/es/${singleSection}/${encodeURIComponent(singleCountrySlug)}/${encodeURIComponent(
      dossierRow?.slug || slugParam
    )}`;

    const dossier = dossierRow
      ? {
          id: dossierRow.id,
          slug: dossierRow.slug,
          country: dossierRow.country,
          kind: dossierRow.kind,
          entity_kind: dossierRow.entity_kind || primaryNode?.entity_kind || 'protected_area',
          wwf_biome_code: dossierRow.wwf_biome_code || primaryNode?.wwf_biome_code || null,
          editorial_hook_es: dossierRow.editorial_hook_es || primaryNode?.editorial_hook_es || null,
          title_es: dossierRow.title_es,
          title_en: dossierRow.title_en,
          wikidata_id: dossierRow.wikidata_id || null,
          biome_id: dossierRow.biome_id || null,
          vibe_theme: dossierRow.vibe_theme || null,
          summary_md: dossierRow.summary_md || '',
          dossier: safeJsonParse(dossierRow.dossier_json, {}),
          hero_r2_key: dossierRow.hero_r2_key || null,
          gallery: safeJsonParse(dossierRow.gallery_json, []),
          magazine_pool: safeJsonParse(dossierRow.magazine_pool_json || primaryNode?.magazine_pool_json, []),
          magazine_edition: safeJsonParse(magazineRow?.edition_json || dossierRow.magazine_edition_json, null),
          magazine_edition_json: magazineRow?.edition_json || dossierRow.magazine_edition_json || null,
          r2_folder: magazineRow?.r2_folder || null,
          isbn_code: magazineRow?.isbn_code || null,
          collection_type: magazineRow?.collection_type || null,
          park_scope: magazineRow?.park_scope || null,
          magazine_status: magazineRow?.status || null,
          dossier_path: singleDossierPath,
          source_url: dossierRow.source_url || null,
          license: dossierRow.license || 'CC BY-SA 4.0',
          publish_state: dossierRow.publish_state,
          yellow_reasons: safeJsonParse(dossierRow.yellow_reasons_json, []),
          created_at: dossierRow.created_at,
          updated_at: dossierRow.updated_at,
          authorized_at: dossierRow.authorized_at || null
        }
      : null;

    const primaryOut = primaryNode
      ? {
          ...primaryNode,
          magazine_pool: safeJsonParse(primaryNode.magazine_pool_json, [])
        }
      : null;

    const POOL_SLOTS = new Set(['01', '02', '03', '04', '05']);
    const allMediaRows = mediaAssetsRes?.results || [];
    const mediaRows = allMediaRows.filter((r) => POOL_SLOTS.has(String(r.slot || '')));
    const heroRow = allMediaRows.find((r) => String(r.slot || '') === 'hero');
    const poolFallback = safeJsonParse(dossierRow?.magazine_pool_json || primaryNode?.magazine_pool_json, []);
    const r2PoolCount = mediaRows.length > 0 ? mediaRows.filter((r) => Boolean(r.r2_key)).length : poolFallback.length;
    const d1PoolCount = mediaRows.length;
    const ragPoolCount = mediaRows.filter((r) => Boolean(r.vectorized_at)).length;

    return jsonResponse(
      {
        ok: true,
        destino: 'green',
        slug: slugParam,
        dossier,
        primary_node: primaryOut,
        nodes: relatedNodes,
        edges,
        media_rag_stats: {
          r2_count: r2PoolCount,
          d1_count: d1PoolCount,
          rag_count: ragPoolCount,
          hero_vectorized: Boolean(heroRow?.vectorized_at)
        }
      },
      200,
      true
    );
  }

  const [nodesRes, edgesRes, dossiersRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, slug, wikidata_id, unesco_id, title_es, title_en,
                continent, country_es, country_en, category, biome_id, vibe_theme,
                lat, lng, elevation_m, summary_es, hero_image_url, image_credit, publish_state, updated_at,
                entity_kind, wwf_biome_code, ecoregion_id, iucn_category, scientific_name,
                editorial_hook_es, editorial_hook_en, magazine_pool_json
         FROM nodes
         ORDER BY country_es ASC, title_es ASC`
      )
      .all(),
    db
      .prepare(
        `SELECT id, source_id, target_id, relation_type, label_es, label_en, weight, publish_state,
                semantic_relation, public_hook_es, public_hook_en, evidence_source
         FROM edges`
      )
      .all(),
    db
      .prepare(
        `SELECT slug, country, kind, title_es, publish_state, yellow_reasons_json, hero_r2_key, source_url, license, updated_at,
                entity_kind, wwf_biome_code, editorial_hook_es, magazine_pool_json
         FROM green_dossiers
         ORDER BY updated_at DESC`
      )
      .all()
  ]);

  const dossiers = (dossiersRes?.results || []).map((d) => {
    const countrySlug = String(d.country || 'argentina').trim().toLowerCase();
    const kind = String(d.kind || 'parque').trim().toLowerCase();
    const ek = String(d.entity_kind || '').trim().toLowerCase();
    const section =
      ek === 'protected_area' || (!ek && kind === 'parque')
        ? 'parques'
        : ek === 'biome' || (!ek && kind === 'bioma')
          ? 'biomas'
          : 'regiones';
    const dossier_path = `/es/${section}/${encodeURIComponent(countrySlug)}/${encodeURIComponent(d.slug)}`;
    return {
      slug: d.slug,
      country: d.country,
      kind,
      entity_kind: d.entity_kind || 'protected_area',
      wwf_biome_code: d.wwf_biome_code || null,
      editorial_hook_es: d.editorial_hook_es || null,
      title_es: d.title_es,
      publish_state: d.publish_state,
      yellow_reasons: safeJsonParse(d.yellow_reasons_json, []),
      hero_r2_key: d.hero_r2_key || null,
      magazine_pool: safeJsonParse(d.magazine_pool_json, []),
      source_url: d.source_url || null,
      license: d.license || 'CC BY-SA 4.0',
      dossier_path,
      updated_at: d.updated_at
    };
  });

  const dossierBySlug = new Map(dossiers.map((d) => [d.slug, d]));
  const enrichedNodes = (nodesRes?.results || []).map((n) => {
    const d = dossierBySlug.get(n.slug);
    const nodePool = safeJsonParse(n.magazine_pool_json, []);
    return {
      ...n,
      image_credit: n.image_credit || null,
      entity_kind: n.entity_kind || d?.entity_kind || 'protected_area',
      wwf_biome_code: n.wwf_biome_code || d?.wwf_biome_code || null,
      editorial_hook_es: n.editorial_hook_es || d?.editorial_hook_es || null,
      magazine_pool: nodePool.length > 0 ? nodePool : d?.magazine_pool || [],
      hero_r2_key: d?.hero_r2_key || null,
      source_url: d?.source_url || null,
      license: d?.license || null,
      yellow_reasons: d?.yellow_reasons || [],
      kind: d?.kind || null,
      dossier_path: d?.dossier_path || null
    };
  });

  return jsonResponse(
    {
      ok: true,
      destino: 'green',
      counts: {
        nodes: enrichedNodes.length,
        edges: (edgesRes?.results || []).length,
        dossiers: dossiers.length
      },
      nodes: enrichedNodes,
      edges: edgesRes?.results || [],
      dossiers
    },
    200,
    true
  );
}
