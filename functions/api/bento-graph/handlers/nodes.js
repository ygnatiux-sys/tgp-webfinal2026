/**
 * functions/api/bento-graph/handlers/nodes.js
 * Endpoints GET (grafo completo + hubs + 2 capas sinápticas) y POST (upsert nodo con Regla Cero Nodos Huérfanos)
 */
import { ensureSchema } from '../shared/schema.js';
import { ensureSalasSeed, safeParseLinks } from '../shared/salas.js';
import { ensureTesinasSchemaAndSeed } from '../rooms/tesinasRoom.js';
import { migrateLegacyConnector, upsertOrReinforceEdge } from '../shared/connectors.js';
import { transmuteUrlToR2 } from '../shared/media.js';

export async function handleNodes(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  if (db) {
    await ensureSchema(db);
    await ensureSalasSeed(db);
    await ensureTesinasSchemaAndSeed(db);
  }

  if (request.method === 'GET') {
    if (!db) {
      return new Response(JSON.stringify({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }), {
        status: 500,
        headers: jsonHeaders
      });
    }

    const url = new URL(request.url);
    const rawEstatuto = String(url.searchParams.get('estatuto') || 'canonico').trim().toLowerCase();
    const estatutoMode =
      rawEstatuto === 'semilla_chat' || rawEstatuto === 'todos' ? rawEstatuto : 'canonico';
    const includeLiminal = url.searchParams.get('incluir_liminal') === '1';
    const liminalGuard = includeLiminal
      ? ''
      : " AND COALESCE(json_extract(metadata_json, '$.capa'), '') != 'liminal'";

    let nodesQuery;
    let edgesQuery;
    if (estatutoMode === 'canonico') {
      nodesQuery =
        "SELECT *, COALESCE(estatuto_grafo, 'canonico') AS estatuto_grafo FROM bento_nodes WHERE status = 'grounded' AND COALESCE(estatuto_grafo, 'canonico') = 'canonico' AND id IN (SELECT node_id FROM bento_hub_nodes) ORDER BY created_at DESC";
      edgesQuery =
        `SELECT *, COALESCE(estatuto_grafo, 'canonico') AS estatuto_grafo FROM bento_edges WHERE COALESCE(estado_revision, 'aprobado') = 'aprobado' AND COALESCE(estatuto_grafo, 'canonico') = 'canonico' AND source_id IN (SELECT node_id FROM bento_hub_nodes) AND target_id IN (SELECT node_id FROM bento_hub_nodes)${liminalGuard} ORDER BY created_at DESC`;
    } else if (estatutoMode === 'semilla_chat') {
      edgesQuery =
        `SELECT *, COALESCE(estatuto_grafo, 'canonico') AS estatuto_grafo FROM bento_edges WHERE COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat'${liminalGuard} ORDER BY created_at DESC`;
      nodesQuery =
        "SELECT *, COALESCE(estatuto_grafo, 'canonico') AS estatuto_grafo FROM bento_nodes WHERE COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat' OR id IN (SELECT source_id FROM bento_edges WHERE COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat' UNION SELECT target_id FROM bento_edges WHERE COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat') ORDER BY created_at DESC";
    } else {
      nodesQuery =
        "SELECT *, COALESCE(estatuto_grafo, 'canonico') AS estatuto_grafo FROM bento_nodes WHERE (status = 'grounded' AND id IN (SELECT node_id FROM bento_hub_nodes)) OR COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat' OR id IN (SELECT source_id FROM bento_edges WHERE COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat' UNION SELECT target_id FROM bento_edges WHERE COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat') ORDER BY created_at DESC";
      edgesQuery =
        `SELECT *, COALESCE(estatuto_grafo, 'canonico') AS estatuto_grafo FROM bento_edges WHERE ((COALESCE(estado_revision, 'aprobado') = 'aprobado' AND source_id IN (SELECT node_id FROM bento_hub_nodes) AND target_id IN (SELECT node_id FROM bento_hub_nodes)) OR COALESCE(estatuto_grafo, 'canonico') = 'semilla_chat')${liminalGuard} ORDER BY created_at DESC`;
    }

    const [salasR, hubsR, nodesR, linksR, edgesR, reportsR] = await Promise.all([
      db.prepare('SELECT * FROM bento_salas ORDER BY orden ASC, created_at ASC').all(),
      db.prepare('SELECT * FROM bento_hubs ORDER BY created_at ASC').all(),
      db.prepare(nodesQuery).all(),
      db.prepare('SELECT * FROM bento_hub_nodes').all(),
      db.prepare(edgesQuery).all(),
      db.prepare('SELECT * FROM bento_reports ORDER BY created_at DESC LIMIT 50').all()
    ]);

    const salas = (salasR.results || []).map((s) => ({
      ...s,
      ecosystem_links: safeParseLinks(s.ecosystem_links_json)
    }));
    const rawHubs = (hubsR.results || []).map((h) => ({
      ...h,
      sala_slug: h.sala_slug || 'transmision-y-hermetismo',
      acceso: h.acceso || 'miembros',
      ecosystem_links: safeParseLinks(h.ecosystem_links_json)
    }));
    const rawNodes = nodesR.results || [];

    const hubMap = new Map();
    for (const l of linksR.results || []) {
      const arr = hubMap.get(l.node_id) || [];
      arr.push(l.hub_id);
      hubMap.set(l.node_id, arr);
    }

    const nodes = rawNodes.map((n) => {
      let ragBooksPreview = [];
      if (n.rag_books_preview_json) {
        try {
          ragBooksPreview = JSON.parse(n.rag_books_preview_json);
        } catch {}
      }
      const estatuto = n.estatuto_grafo || 'canonico';
      return {
        ...n,
        estatuto_grafo: estatuto,
        ...(estatutoMode === 'semilla_chat' && estatuto === 'canonico' ? { is_vivero_anchor: true } : {}),
        hub_ids: hubMap.get(n.id) || [],
        ecosystem_links: safeParseLinks(n.ecosystem_links_json),
        rag_books_count: Number(n.rag_books_count || 0),
        rag_books_preview: Array.isArray(ragBooksPreview) ? ragBooksPreview : []
      };
    });

    const edges = (edgesR.results || []).map((e) => {
      const norm = migrateLegacyConnector(e.relation_type, e.layer || e.category, e.relation_label);
      let metaLegacy = e.legacy_relation_type || null;
      if (!metaLegacy && e.metadata_json) {
        try {
          const parsed = JSON.parse(e.metadata_json);
          if (parsed?.legacy_relation_type) metaLegacy = parsed.legacy_relation_type;
        } catch {}
      }
      return {
        ...e,
        estatuto_grafo: e.estatuto_grafo || 'canonico',
        layer: e.layer === 'analogica' || norm.layer === 'analogica' ? 'analogica' : 'analitica',
        category: norm.category,
        relation_type: norm.relationType,
        legacy_relation_type: metaLegacy || norm.legacyRelationType || null,
        weight: Number(e.weight) > 0 ? Number(e.weight) : 1.0,
        evidence_count: Math.max(1, Number(e.evidence_count || 1)),
        evidence_refs_json: e.evidence_refs_json || '[]',
        book_or_source_title: e.book_or_source_title || e.evidence_book || ''
      };
    });

    return new Response(
      JSON.stringify({
        ok: true,
        estatuto: estatutoMode,
        salas,
        hubs: rawHubs,
        nodes,
        edges,
        reports: reportsR.results || []
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (request.method === 'POST') {
    if (!db) {
      return new Response(JSON.stringify({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }), {
        status: 500,
        headers: jsonHeaders
      });
    }

    const body = await request.json();
    if (body.action === 'upsert-hub') {
      const id = body.id || `hub-${Date.now().toString(36)}`;
      const cover = await transmuteUrlToR2(body.cover_image_url || '', id, 'bento-graph/hubs', env);
      const salaSlug = body.sala_slug || 'transmision-y-hermetismo';
      const acceso = body.acceso || 'miembros';
      const ecoLinks = JSON.stringify(Array.isArray(body.ecosystem_links) ? body.ecosystem_links : []);
      await db
        .prepare(
          `INSERT INTO bento_hubs (id, title, era, description, cover_image_url, parent_hub_id, sala_slug, acceso, ecosystem_links_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title=excluded.title, era=excluded.era, description=excluded.description,
             cover_image_url=excluded.cover_image_url, sala_slug=excluded.sala_slug,
             acceso=excluded.acceso, ecosystem_links_json=excluded.ecosystem_links_json`
        )
        .bind(id, body.title, body.era || '', body.description || '', cover, body.parent_hub_id || null, salaSlug, acceso, ecoLinks)
        .run();
      return new Response(JSON.stringify({ ok: true, id }), { status: 200, headers: jsonHeaders });
    }

    const id =
      body.id ||
      `node-${(body.label || 'item').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;

    // ── REGLA DE CERO NODOS HUÉRFANOS ──
    const isFoundationalSeed = Boolean(body.is_foundational_seed);
    const initialBridges = Array.isArray(body.initial_bridges)
      ? body.initial_bridges.filter((b) => b && b.target_id && b.target_id !== id)
      : [];

    const existingEdgesRow = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM bento_edges WHERE source_id = ? OR target_id = ?`)
      .bind(id, id)
      .first();
    const existingEdgeCount = Number(existingEdgesRow?.cnt || 0);
    const uniqueTargets = new Set(initialBridges.map((b) => `${b.target_id}:${b.relation_type || ''}`));

    if (!isFoundationalSeed && existingEdgeCount + uniqueTargets.size < 2) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: 'ORPHAN_NODE_BLOCKED',
          error:
            'Regla Cero Nodos Huérfanos: tendé al menos 2 puentes hacia nodos existentes antes de consolidar esta entidad (o marcá explícitamente "Nodo semilla fundacional").'
        }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const rawImgs = Array.isArray(body.images_array) ? body.images_array : [];
    const r2Imgs = [];
    for (let i = 0; i < rawImgs.length; i++) {
      r2Imgs.push(await transmuteUrlToR2(rawImgs[i], `${id}-${i + 1}`, 'bento-graph/nodes', env));
    }

    const topicsJson = Array.isArray(body.topics)
      ? JSON.stringify(body.topics)
      : typeof body.topics_json === 'string'
        ? body.topics_json
        : '[]';

    let nodeType = body.type || 'autor';
    if (!body.type && /ciudades|sitios|escuela|movimiento|liga|reino|imperio|corpus/i.test(body.label || '')) {
      nodeType = 'concepto';
    }

    let finalLat = body.lat ?? null;
    let finalLng = body.lng ?? null;
    let finalCity = body.city_name || null;
    let finalRegion = body.region || null;

    if (finalLat == null || finalLng == null) {
      const normText = `${body.label || ''} ${finalCity || ''} ${finalRegion || ''}`.toLowerCase();
      if (/maya|yucat|peten|mesoam|posclasic|postclasic|chiap|usumacint|tikal|calakmul|palenque|uxmal|chichen/.test(normText)) {
        finalLat = 20.6294;
        finalLng = -89.4606;
        if (!finalCity) finalCity = 'Mayapán';
        if (!finalRegion) finalRegion = 'Península de Yucatán';
      }
    }

    const metaObj =
      typeof body.metadata === 'object' && body.metadata !== null
        ? { ...body.metadata }
        : {};
    if (isFoundationalSeed) {
      metaObj.is_foundational_seed = true;
    }

    await db
      .prepare(
        `INSERT INTO bento_nodes (id, label, type, google_kg_id, wikidata_qid, primary_image_url, images_array_json, summary, epoch, year_start, year_end, decade, region, city_name, lat, lng, topics_json, status, metadata_json, external_sync_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET label=excluded.label, type=excluded.type, primary_image_url=COALESCE(NULLIF(excluded.primary_image_url,''), bento_nodes.primary_image_url), images_array_json=CASE WHEN excluded.images_array_json != '[]' THEN excluded.images_array_json ELSE bento_nodes.images_array_json END, summary=COALESCE(NULLIF(excluded.summary,''), bento_nodes.summary), epoch=COALESCE(NULLIF(excluded.epoch,''), bento_nodes.epoch), year_start=COALESCE(excluded.year_start, bento_nodes.year_start), year_end=COALESCE(excluded.year_end, bento_nodes.year_end), decade=COALESCE(excluded.decade, bento_nodes.decade), region=COALESCE(excluded.region, bento_nodes.region), city_name=COALESCE(excluded.city_name, bento_nodes.city_name), lat=COALESCE(excluded.lat, bento_nodes.lat), lng=COALESCE(excluded.lng, bento_nodes.lng), topics_json=CASE WHEN excluded.topics_json != '[]' THEN excluded.topics_json ELSE bento_nodes.topics_json END, status=excluded.status, external_sync_id=COALESCE(excluded.external_sync_id, bento_nodes.external_sync_id)`
      )
      .bind(
        id,
        body.label,
        nodeType,
        body.google_kg_id || '',
        body.wikidata_qid || '',
        r2Imgs[0] || body.primary_image_url || '',
        JSON.stringify(r2Imgs.length ? r2Imgs : body.primary_image_url ? [body.primary_image_url] : []),
        body.summary || '',
        body.epoch || '',
        body.year_start || null,
        body.year_end || null,
        body.decade || null,
        finalRegion,
        finalCity,
        finalLat,
        finalLng,
        topicsJson,
        body.status || 'grounded',
        JSON.stringify(metaObj),
        body.external_sync_id || null
      )
      .run();

    const hubIds = Array.isArray(body.hub_ids) ? body.hub_ids : [];
    for (let i = 0; i < hubIds.length; i++) {
      await db
        .prepare(
          `INSERT INTO bento_hub_nodes (hub_id, node_id, is_primary_hub) VALUES (?, ?, ?)
           ON CONFLICT(hub_id, node_id) DO UPDATE SET is_primary_hub=excluded.is_primary_hub`
        )
        .bind(hubIds[i], id, i === 0 ? 1 : 0)
        .run();
    }

    const createdBridges = [];
    for (const br of initialBridges) {
      const src = br.direction === 'in' ? br.target_id : id;
      const tgt = br.direction === 'in' ? id : br.target_id;
      const savedEdge = await upsertOrReinforceEdge(db, {
        source_id: src,
        target_id: tgt,
        layer: br.layer,
        relation_type: br.relation_type || 'DERIVA_DE',
        relation_label: br.relation_label || br.relation_type || 'DERIVA_DE',
        weight: br.weight || 1.0,
        evidence_book: br.evidence_book || '',
        book_or_source_title: br.evidence_book || '',
        evidence_note: br.evidence_note || '',
        evidence_ref: br.evidence_ref || br.evidence_book || ''
      });
      createdBridges.push(savedEdge);
    }

    return new Response(
      JSON.stringify({ ok: true, id, syncedR2Images: r2Imgs, bridges: createdBridges }),
      { status: 200, headers: jsonHeaders }
    );
  }

  return new Response(JSON.stringify({ ok: false, error: 'Método no permitido' }), {
    status: 405,
    headers: jsonHeaders
  });
}
