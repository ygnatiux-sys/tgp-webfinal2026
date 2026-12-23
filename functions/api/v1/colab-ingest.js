/**
 * POST /api/v1/colab-ingest
 * Puente de ingesta desde Google Colab + Wikidata hacia Cloudflare D1 con Doble Aduana:
 *  - Nodos nuevos entran como status = 'auto_soma_pending' (preserva 'grounded' si ya existían).
 *  - Aristas nuevas entran SIEMPRE como estado_revision = 'pendiente' y exigen fuente obligatoria.
 *  - Autenticación obligatoria Bearer COLAB_INGEST_TOKEN (fail-closed si no está configurado).
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';
import { transmuteUrlToR2 } from '../bento-graph/shared/media.js';

const VALID_TYPES = new Set(['autor', 'obra', 'concepto', 'acontecimiento']);
const VALID_SUBTIPOS = new Set([
  'persona', 'obra', 'lugar', 'hecho', 'institucion', 'concepto_simbolo', 'periodo'
]);
const MAESTRO_TO_SUB = {
  SITUADO_EN: new Set(['marco_espacio_tiempo', 'pertenece_a']),
  DERIVA_DE: new Set(['autoria_o_fuente', 'genealogia_o_influencia']),
  DESMONTA_A: new Set(['refuta_o_corrige', 'rompe_o_polemiza']),
  MUTA_EN: new Set(['metamorfosis_soporte', 'reemplaza_o_retoma']),
  RESUENA_CON: new Set(['paralelo_mitico_simbolico', 'tecnica_convergente']),
  ENCARNA_HIPOTESIS: new Set(['simboliza', 'sintoma_de'])
};

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestPost({ request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }

  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Unauthorized: requiere sesión de Cloudflare Access en grafo.thegreatpuzzleproject.com o Bearer token.'
      },
      401,
      true
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'JSON invalido' }, 400);
  }

  const puzzleSlug = String(body?.puzzle_slug || '').trim().toLowerCase();
  if (!puzzleSlug || !/^[a-z0-9-]+$/.test(puzzleSlug)) {
    return jsonResponse({ ok: false, error: 'puzzle_slug requerido (ej. folclore, tango)' }, 400);
  }

  // Registro automático de nueva sala en estado privado ('borrador' / 'privada') si se solicita desde el modal web
  const createRoom = body?.create_room && typeof body.create_room === 'object' ? body.create_room : null;
  if (createRoom) {
    const roomTitle = String(createRoom.titulo || createRoom.label || puzzleSlug.replace(/-/g, ' ')).trim();
    const roomDesc = String(createRoom.descripcion || createRoom.description || '').trim();
    const roomCat = String(createRoom.categoria_hub || 'Historia de las Ideas').trim();
    try {
      await db
        .prepare(
          `INSERT OR IGNORE INTO bento_puzzles_registry (slug, titulo, descripcion, categoria_hub, estado)
           VALUES (?1, ?2, ?3, ?4, 'borrador')`
        )
        .bind(puzzleSlug, roomTitle, roomDesc, roomCat)
        .run();
      await db
        .prepare(
          `INSERT OR IGNORE INTO bento_salas (id, slug, titulo, subtitulo, descripcion_breve, destino_editorial_principal, acceso, orden)
           VALUES (?1, ?2, ?3, ?4, ?5, 'atlas', 'privada', 20)`
        )
        .bind(`sala-${puzzleSlug}`, puzzleSlug, roomTitle, roomCat, roomDesc)
        .run();
    } catch {
      // Si ya existía o falla opcionalmente bento_salas, continuamos sin romper la ingesta
    }
  }

  const nodes = Array.isArray(body?.nodes) ? body.nodes : [];
  const edges = Array.isArray(body?.edges) ? body.edges : [];
  if (nodes.length === 0 && edges.length === 0) {
    return jsonResponse({ ok: false, error: 'El lote debe incluir al menos 1 nodo o 1 arista' }, 400);
  }

  const errors = [];
  const resolvedIdByRef = new Map();
  const createdNodeIds = [];
  const createdEdgeIds = [];
  let nodesUpserted = 0;
  let edgesUpserted = 0;

  // 1. Upsert de nodos en Aduana ('auto_soma_pending' para nuevos; preserva 'grounded' si ya existía)
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] || {};
    const label = String(n.label || '').trim();
    const type = String(n.type || 'concepto').trim();
    const subtipo = String(n.subtipo_entidad || 'concepto_simbolo').trim();
    const qid = n.wikidata_qid ? String(n.wikidata_qid).trim().toUpperCase() : null;
    const slug = slugify(n.slug || label);

    if (!label || !slug) {
      errors.push(`Nodo[${i}]: falta label o slug valido`);
      continue;
    }
    if (!VALID_TYPES.has(type)) {
      errors.push(`Nodo[${i}] (${label}): type invalido '${type}'`);
      continue;
    }
    if (!VALID_SUBTIPOS.has(subtipo)) {
      errors.push(`Nodo[${i}] (${label}): subtipo_entidad invalido '${subtipo}'`);
      continue;
    }
    if (qid && !/^Q[0-9]+$/.test(qid)) {
      errors.push(`Nodo[${i}] (${label}): wikidata_qid invalido '${qid}'`);
      continue;
    }

    const candidateId = `node-colab-${slug}`;
    const entityKeyBase = qid || slug;
    const rawImg = n.primary_image_url ? String(n.primary_image_url).trim() : '';
    let r2Key = n.r2_thumb_key ? String(n.r2_thumb_key).trim().replace(/^\/+/, '') : null;

    if (!r2Key && rawImg && env?.R2_BENTO_MEDIA) {
      // Comprobar existencia previa en tgp-storage antes de subir
      for (const ext of ['webp', 'jpg', 'png']) {
        const candidateKey = `vault-media/entidades/${entityKeyBase}.${ext}`;
        const exists = await env.R2_BENTO_MEDIA.head(candidateKey);
        if (exists) {
          r2Key = candidateKey;
          break;
        }
      }
      if (!r2Key) {
        const uploaded = await transmuteUrlToR2(rawImg, entityKeyBase, 'vault-media/entidades', env);
        if (uploaded.startsWith('https://storage.thegreatpuzzleproject.com/')) {
          r2Key = uploaded.replace('https://storage.thegreatpuzzleproject.com/', '');
        }
      }
    }
    const finalImg = rawImg || (r2Key ? `https://storage.thegreatpuzzleproject.com/${r2Key}` : null);
    let enrichedDataJson = null;
    if (typeof n.enriched_data === 'string' && n.enriched_data.trim()) {
      try {
        JSON.parse(n.enriched_data);
        enrichedDataJson = n.enriched_data.trim();
      } catch {}
    } else if (n.enriched_data && typeof n.enriched_data === 'object') {
      try {
        enrichedDataJson = JSON.stringify(n.enriched_data);
      } catch {}
    }

    try {
      if (qid) {
        await db
          .prepare(
            `INSERT INTO bento_nodes (
              id, slug, label, type, subtipo_entidad, wikidata_qid,
              primary_image_url, r2_thumb_key, img_autor, img_licencia,
              summary, epoch, year_start, year_end,
              region, city_name, lat, lng, enriched_data, enriched_at, status, actualizado_en
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, CASE WHEN ?19 IS NOT NULL THEN datetime('now') ELSE NULL END, 'auto_soma_pending', datetime('now'))
            ON CONFLICT(wikidata_qid) DO UPDATE SET
              label = COALESCE(NULLIF(bento_nodes.label, ''), excluded.label),
              subtipo_entidad = COALESCE(bento_nodes.subtipo_entidad, excluded.subtipo_entidad),
              summary = COALESCE(NULLIF(bento_nodes.summary, ''), excluded.summary),
              primary_image_url = COALESCE(NULLIF(bento_nodes.primary_image_url, ''), excluded.primary_image_url),
              r2_thumb_key = COALESCE(NULLIF(bento_nodes.r2_thumb_key, ''), excluded.r2_thumb_key),
              img_autor = COALESCE(NULLIF(bento_nodes.img_autor, ''), excluded.img_autor),
              img_licencia = COALESCE(NULLIF(bento_nodes.img_licencia, ''), excluded.img_licencia),
              enriched_data = COALESCE(excluded.enriched_data, bento_nodes.enriched_data),
              enriched_at = CASE WHEN excluded.enriched_data IS NOT NULL THEN datetime('now') ELSE bento_nodes.enriched_at END,
              actualizado_en = datetime('now')`
          )
          .bind(
            candidateId, slug, label, type, subtipo, qid,
            finalImg, r2Key, n.img_autor || null, n.img_licencia || null,
            n.summary || null, n.epoch || null,
            Number.isFinite(n.year_start) ? n.year_start : null,
            Number.isFinite(n.year_end) ? n.year_end : null,
            n.region || null, n.city_name || null,
            Number.isFinite(n.lat) ? n.lat : null,
            Number.isFinite(n.lng) ? n.lng : null,
            enrichedDataJson
          )
          .run();

        const row = await db
          .prepare('SELECT id FROM bento_nodes WHERE wikidata_qid = ?1 LIMIT 1')
          .bind(qid)
          .first();
        if (row?.id) {
          resolvedIdByRef.set(qid, row.id);
          resolvedIdByRef.set(slug, row.id);
          createdNodeIds.push(row.id);
        }
      } else {
        await db
          .prepare(
            `INSERT INTO bento_nodes (
              id, slug, label, type, subtipo_entidad, wikidata_qid,
              primary_image_url, r2_thumb_key, img_autor, img_licencia,
              summary, epoch, year_start, year_end, enriched_data, enriched_at, status, actualizado_en
            ) VALUES (?1, ?2, ?3, ?4, ?5, NULL, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, CASE WHEN ?14 IS NOT NULL THEN datetime('now') ELSE NULL END, 'auto_soma_pending', datetime('now'))
            ON CONFLICT(slug) DO UPDATE SET
              summary = COALESCE(NULLIF(bento_nodes.summary, ''), excluded.summary),
              primary_image_url = COALESCE(NULLIF(bento_nodes.primary_image_url, ''), excluded.primary_image_url),
              r2_thumb_key = COALESCE(NULLIF(bento_nodes.r2_thumb_key, ''), excluded.r2_thumb_key),
              img_autor = COALESCE(NULLIF(bento_nodes.img_autor, ''), excluded.img_autor),
              img_licencia = COALESCE(NULLIF(bento_nodes.img_licencia, ''), excluded.img_licencia),
              enriched_data = COALESCE(excluded.enriched_data, bento_nodes.enriched_data),
              enriched_at = CASE WHEN excluded.enriched_data IS NOT NULL THEN datetime('now') ELSE bento_nodes.enriched_at END,
              actualizado_en = datetime('now')`
          )
          .bind(
            candidateId, slug, label, type, subtipo,
            finalImg, r2Key, n.img_autor || null, n.img_licencia || null,
            n.summary || null, n.epoch || null,
            Number.isFinite(n.year_start) ? n.year_start : null,
            Number.isFinite(n.year_end) ? n.year_end : null,
            enrichedDataJson
          )
          .run();
        const row = await db
          .prepare('SELECT id FROM bento_nodes WHERE slug = ?1 LIMIT 1')
          .bind(slug)
          .first();
        if (row?.id) {
          resolvedIdByRef.set(slug, row.id);
          createdNodeIds.push(row.id);
        }
      }
      nodesUpserted++;
    } catch (err) {
      errors.push(`Nodo[${i}] (${label}): ${err?.message || 'Error D1'}`);
    }
  }

  async function resolveNodeId(ref) {
    if (!ref) return null;
    const clean = String(ref).trim();
    if (resolvedIdByRef.has(clean)) return resolvedIdByRef.get(clean);
    const byQidOrSlug = await db
      .prepare('SELECT id FROM bento_nodes WHERE wikidata_qid = ?1 OR slug = ?2 OR id = ?3 LIMIT 1')
      .bind(clean.toUpperCase(), clean.toLowerCase(), clean)
      .first();
    if (byQidOrSlug?.id) {
      resolvedIdByRef.set(clean, byQidOrSlug.id);
      return byQidOrSlug.id;
    }
    return null;
  }

  // 2. Upsert de aristas SIEMPRE en Aduana ('pendiente') + vinculación a bento_edge_puzzles
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i] || {};
    const conector = String(e.relation_type || '').trim();
    const subArista = String(e.sub_arista || '').trim();
    const fuente = String(e.fuente || e.book_or_source_title || '').trim();
    const label = String(e.relation_label || '').trim();
    const certeza = ['verificado', 'interpretacion', 'hipotesis_alternativa'].includes(e.nivel_certeza)
      ? e.nivel_certeza
      : 'verificado';

    if (!MAESTRO_TO_SUB[conector]?.has(subArista)) {
      errors.push(`Arista[${i}]: sub_arista '${subArista}' no corresponde a '${conector}'`);
      continue;
    }
    if (!fuente) {
      errors.push(`Arista[${i}]: falta fuente bibliografica obligatoria`);
      continue;
    }
    if (!label) {
      errors.push(`Arista[${i}]: falta relation_label`);
      continue;
    }

    const srcId = await resolveNodeId(e.source_ref || e.source_qid || e.source_slug || e.source_id);
    const tgtId = await resolveNodeId(e.target_ref || e.target_qid || e.target_slug || e.target_id);
    if (!srcId || !tgtId) {
      errors.push(`Arista[${i}]: no se pudo resolver source/target en D1`);
      continue;
    }

    const edgeId = e.id || `edge-${puzzleSlug}-${slugify(srcId)}-${slugify(subArista)}-${slugify(tgtId)}`.slice(0, 96);
    const layer = ['RESUENA_CON', 'MUTA_EN', 'ENCARNA_HIPOTESIS'].includes(conector) ? 'analogica' : 'analitica';

    try {
      await db
        .prepare(
          `INSERT INTO bento_edges (
            id, source_id, target_id, layer, category,
            relation_type, sub_arista, relation_label, matiz_tecnico,
            nivel_certeza, estado_revision, anio_inicio, anio_fin,
            book_or_source_title, evidence_note
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'pendiente', ?11, ?12, ?13, ?14)
          ON CONFLICT(source_id, relation_type, COALESCE(sub_arista, ''), target_id, nivel_certeza)
          DO UPDATE SET
            layer = excluded.layer,
            category = excluded.category,
            relation_label = excluded.relation_label,
            book_or_source_title = excluded.book_or_source_title,
            evidence_note = COALESCE(excluded.evidence_note, bento_edges.evidence_note)`
        )
        .bind(
          edgeId, srcId, tgtId, layer, layer.toUpperCase(),
          conector, subArista, label, e.matiz_tecnico || null,
          certeza, e.anio_inicio ? String(e.anio_inicio) : null, e.anio_fin ? String(e.anio_fin) : null,
          fuente, e.nota_breve || e.evidence_note || null
        )
        .run();

      const actualEdge = await db
        .prepare(
          `SELECT id FROM bento_edges
           WHERE source_id = ?1 AND relation_type = ?2 AND COALESCE(sub_arista, '') = ?3
             AND target_id = ?4 AND nivel_certeza = ?5
           LIMIT 1`
        )
        .bind(srcId, conector, subArista, tgtId, certeza)
        .first();

      if (actualEdge?.id) {
        await db
          .prepare('INSERT OR IGNORE INTO bento_edge_puzzles (puzzle_slug, edge_id) VALUES (?1, ?2)')
          .bind(puzzleSlug, actualEdge.id)
          .run();
        createdEdgeIds.push(actualEdge.id);
      }
      edgesUpserted++;
    } catch (err) {
      errors.push(`Arista[${i}]: ${err?.message || 'Error D1'}`);
    }
  }

  return jsonResponse({
    ok: errors.length === 0,
    puzzle_slug: puzzleSlug,
    aduana: {
      nodes_upserted: nodesUpserted,
      edges_upserted: edgesUpserted,
      node_ids: Array.from(new Set(createdNodeIds)),
      edge_ids: Array.from(new Set(createdEdgeIds)),
      new_nodes_status: 'auto_soma_pending',
      new_edges_estado_revision: 'pendiente'
    },
    errors
  }, errors.length > 0 && nodesUpserted === 0 && edgesUpserted === 0 ? 400 : 200, true);
}
