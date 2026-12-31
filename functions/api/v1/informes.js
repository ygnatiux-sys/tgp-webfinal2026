/**
 * functions/api/v1/informes.js
 * API privada (Cloudflare Zero Trust / Bearer) para:
 *  - GET  /api/v1/informes                          -> lista todos los informes de ingesta_informes (filtros ?semaforo=&sala=)
 *  - GET  /api/v1/informes?slug=<slug>              -> detalle completo de un informe (incluye warnings_json y entidades_json)
 *  - GET  /api/v1/informes?action=r2-blueprints     -> lista archivos .md atrapados en R2_PRIVATE_VAULT/blueprints/pendientes/
 *  - GET  /api/v1/informes?action=r2-blueprint-read&key=... -> lee el contenido .md de un blueprint pendiente para rescatarlo
 *  - PATCH /api/v1/informes                         -> actualiza es_compartible (0 | 1) de un informe
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse, safeJsonParse } from './_utils.js';
import { onRequestPost as buzonIngestPost } from './buzon-ingest.js';

const BLUEPRINTS_PREFIX = 'blueprints/pendientes/';

function mapInformeRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    titulo: row.titulo,
    sala_slug: row.sala_slug,
    semaforo: row.semaforo,
    es_compartible: Number(row.es_compartible) === 1,
    resumen_editorial: row.resumen_editorial || '',
    nodos_esperados: Number(row.nodos_esperados || 0),
    nodos_guardados: Number(row.nodos_guardados || 0),
    aristas_esperadas: Number(row.aristas_esperadas || 0),
    aristas_guardadas: Number(row.aristas_guardadas || 0),
    entidades: safeJsonParse(row.entidades_json, { primer_grado: [], segundo_grado: [] }),
    warnings: safeJsonParse(row.warnings_json, []),
    tema_sugerido: row.tema_sugerido || null,
    medios_licencia: safeJsonParse(row.medios_licencia_json, []),
    payload_crudo_r2_key: row.payload_crudo_r2_key || null,
    created_at: row.created_at
  };
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestGet({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse(
      { ok: false, error: 'Unauthorized: requiere sesión Cloudflare Zero Trust o Bearer token.' },
      401,
      true
    );
  }

  const url = new URL(request.url);
  const destino = (url.searchParams.get('destino') || '').trim().toLowerCase();
  const action = (url.searchParams.get('action') || '').trim().toLowerCase();

  // 0. DESTINO SECUNDARIO GREEN (aislado en DB_GREEN, sin tocar DB_BENTO_GRAPH)
  if (destino === 'green') {
    const greenDb = env.DB_GREEN;
    if (!greenDb) {
      return jsonResponse({ ok: false, error: 'Binding DB_GREEN no configurado.' }, 500, true);
    }
    const semaforo = (url.searchParams.get('semaforo') || '').trim().toLowerCase();
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') || 100) || 100));
    const where = [];
    const binds = [];
    if (semaforo === 'verde' || semaforo === 'amarillo') {
      binds.push(semaforo);
      where.push(`semaforo = ?${binds.length}`);
    }
    binds.push(limit);
    const sql = `SELECT id, slug, country, kind, title_es, source_url, semaforo, yellow_reasons_json, nodes_added, edges_added, dossier_path, created_at, authorized_at FROM green_ingesta_informes ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT ?${binds.length}`;
    const res = await greenDb.prepare(sql).bind(...binds).all();
    const informes = (res?.results || []).map((r) => ({
      id: r.id,
      slug: r.slug,
      country: r.country,
      kind: r.kind,
      title_es: r.title_es,
      source_url: r.source_url || null,
      semaforo: r.semaforo,
      yellow_reasons: safeJsonParse(r.yellow_reasons_json, []),
      nodes_added: Number(r.nodes_added || 0),
      edges_added: Number(r.edges_added || 0),
      dossier_path: r.dossier_path,
      created_at: r.created_at,
      authorized_at: r.authorized_at || null
    }));
    return jsonResponse({ ok: true, destino: 'green', count: informes.length, informes }, 200, true);
  }

  // 1. RESCATE R2: Listar blueprints pendientes
  if (action === 'r2-blueprints') {
    const bucket = env.R2_PRIVATE_VAULT;
    if (!bucket) {
      return jsonResponse({ ok: false, error: 'Binding R2_PRIVATE_VAULT no configurado.' }, 500, true);
    }

    const items = [];
    let cursor = undefined;
    let guard = 0;
    do {
      const listed = await bucket.list({
        prefix: BLUEPRINTS_PREFIX,
        limit: 200,
        ...(cursor ? { cursor } : {})
      });
      for (const obj of listed?.objects || []) {
        if (!obj.key || obj.key.endsWith('/')) continue;
        if (!obj.key.toLowerCase().endsWith('.md') && !obj.key.toLowerCase().endsWith('.json')) continue;
        items.push({
          key: obj.key,
          filename: obj.key.slice(BLUEPRINTS_PREFIX.length),
          size: Number(obj.size || 0),
          uploaded: obj.uploaded ? new Date(obj.uploaded).toISOString() : null
        });
      }
      cursor = listed?.truncated ? listed.cursor : undefined;
      guard++;
    } while (cursor && guard < 10);

    items.sort((a, b) => String(b.uploaded || '').localeCompare(String(a.uploaded || '')));
    return jsonResponse({ ok: true, count: items.length, prefix: BLUEPRINTS_PREFIX, items }, 200, true);
  }

  // 2. RESCATE R2: Leer contenido de un blueprint específico
  if (action === 'r2-blueprint-read') {
    const bucket = env.R2_PRIVATE_VAULT;
    if (!bucket) {
      return jsonResponse({ ok: false, error: 'Binding R2_PRIVATE_VAULT no configurado.' }, 500, true);
    }
    const key = (url.searchParams.get('key') || '').trim();
    if (!key || !key.startsWith(BLUEPRINTS_PREFIX) || key.includes('..')) {
      return jsonResponse({ ok: false, error: 'Clave R2 inválida o fuera de blueprints/pendientes/.' }, 400, true);
    }
    const obj = await bucket.get(key);
    if (!obj) {
      return jsonResponse({ ok: false, error: 'Blueprint no encontrado en R2.' }, 404, true);
    }
    const content = await obj.text();
    return jsonResponse(
      {
        ok: true,
        key,
        filename: key.slice(BLUEPRINTS_PREFIX.length),
        size: Number(obj.size || content.length),
        uploaded: obj.uploaded ? new Date(obj.uploaded).toISOString() : null,
        content
      },
      200,
      true
    );
  }

  // 3. D1: Detalle o listado de ingesta_informes
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Binding DB_BENTO_GRAPH no configurado.' }, 500, true);
  }

  const slug = (url.searchParams.get('slug') || '').trim();
  if (slug) {
    const row = await db
      .prepare(`SELECT * FROM ingesta_informes WHERE slug = ?1 OR id = ?1 LIMIT 1`)
      .bind(slug)
      .first();
    if (!row) {
      return jsonResponse({ ok: false, error: 'Informe no encontrado.' }, 404, true);
    }
    const room = await db
      .prepare(`SELECT slug, titulo, estado, dominio FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1`)
      .bind(row.sala_slug)
      .first();
    return jsonResponse({ ok: true, informe: mapInformeRow(row), sala: room || null }, 200, true);
  }

  const semaforo = (url.searchParams.get('semaforo') || '').trim().toLowerCase();
  const sala = (url.searchParams.get('sala') || '').trim().toLowerCase();
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') || 100) || 100));

  const where = [];
  const binds = [];
  if (semaforo === 'verde' || semaforo === 'amarillo' || semaforo === 'rojo') {
    binds.push(semaforo);
    where.push(`semaforo = ?${binds.length}`);
  }
  if (sala) {
    binds.push(sala);
    where.push(`sala_slug = ?${binds.length}`);
  }
  binds.push(limit);

  const sql = `SELECT * FROM ingesta_informes ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT ?${binds.length}`;
  const res = await db.prepare(sql).bind(...binds).all();
  const informes = (res?.results || []).map(mapInformeRow);

  const roomsRes = await db
    .prepare(`SELECT slug, titulo, estado, dominio FROM bento_puzzles_registry ORDER BY titulo ASC`)
    .all();

  return jsonResponse(
    {
      ok: true,
      count: informes.length,
      informes,
      rooms: roomsRes?.results || []
    },
    200,
    true
  );
}

export async function onRequestPatch({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse(
      { ok: false, error: 'Unauthorized: requiere sesión Cloudflare Zero Trust o Bearer token.' },
      401,
      true
    );
  }
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Binding DB_BENTO_GRAPH no configurado.' }, 500, true);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Body JSON inválido.' }, 400, true);
  }

  const slug = String(body?.slug || body?.id || '').trim();
  if (!slug) {
    return jsonResponse({ ok: false, error: 'Falta slug o id del informe.' }, 400, true);
  }
  const nextShare = body?.es_compartible ? 1 : 0;

  const updated = await db
    .prepare(`UPDATE ingesta_informes SET es_compartible = ?1 WHERE slug = ?2 OR id = ?2`)
    .bind(nextShare, slug)
    .run();

  if (!updated?.meta?.changes) {
    return jsonResponse({ ok: false, error: 'Informe no encontrado.' }, 404, true);
  }

  const row = await db
    .prepare(`SELECT * FROM ingesta_informes WHERE slug = ?1 OR id = ?1 LIMIT 1`)
    .bind(slug)
    .first();

  return jsonResponse({ ok: true, informe: mapInformeRow(row) }, 200, true);
}

export async function onRequestPost({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse({ ok: false, error: 'Sesión no autorizada.' }, 401, true);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Solicitud inválida.' }, 400, true);
  }

  const action = String(body?.action || '').trim().toLowerCase();

  // Cruce manual condicional con Turso (SOLO si cruzar_turso === true explícito)
  if (action === 'cruzar-turso') {
    if (body?.cruzar_turso !== true) {
      return jsonResponse({ ok: false, error: 'El cruce con la biblioteca personal requiere cruzar_turso: true explícito.' }, 400, true);
    }
    const rawUrl = String(env?.TURSO_DATABASE_URL || '').trim();
    const token = String(env?.TURSO_AUTH_TOKEN || '').trim();
    if (!rawUrl || !token) {
      return jsonResponse({ ok: false, error: 'Biblioteca personal no configurada en este entorno.' }, 503, true);
    }
    const queryText = String(body?.query || body?.titulo || '').trim().slice(0, 120);
    if (!queryText) {
      return jsonResponse({ ok: false, error: 'Falta texto de consulta para cruzar.' }, 400, true);
    }
    const httpUrl = rawUrl.replace(/^libsql:\/\//i, 'https://').replace(/\/$/, '') + '/v2/pipeline';
    const likePattern = `%${queryText.split(/\s+/).slice(0, 4).join('%')}%`;
    try {
      const r = await fetch(httpUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              type: 'execute',
              stmt: {
                sql: 'SELECT titulo, autor, resumen FROM libros WHERE titulo LIKE ? OR resumen LIKE ? LIMIT 5',
                args: [
                  { type: 'text', value: likePattern },
                  { type: 'text', value: likePattern }
                ]
              }
            }
          ]
        })
      });
      const data = await r.json().catch(() => null);
      const rows = data?.results?.[0]?.response?.result?.rows || [];
      return jsonResponse({ ok: true, action: 'cruzar-turso', hitsCount: rows.length, rows }, 200, true);
    } catch {
      return jsonResponse({ ok: false, error: 'No se pudo consultar la biblioteca personal.' }, 502, true);
    }
  }

  if (action !== 'publish-blueprint') {
    return jsonResponse({ ok: false, error: 'Acción no soportada.' }, 400, true);
  }

  const bucket = env.R2_PRIVATE_VAULT;
  if (!bucket) {
    return jsonResponse({ ok: false, error: 'Almacenamiento de pendientes no disponible.' }, 500, true);
  }

  const key = String(body?.key || '').trim();
  if (!key || !key.startsWith(BLUEPRINTS_PREFIX) || key.includes('..')) {
    return jsonResponse({ ok: false, error: 'Elemento pendiente inválido.' }, 400, true);
  }

  const obj = await bucket.get(key);
  if (!obj) {
    return jsonResponse({ ok: false, error: 'El pendiente ya no existe en la cola.' }, 404, true);
  }

  const content = await obj.text();
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const cfJwt = request.headers.get('cf-access-jwt-assertion');
  const auth = request.headers.get('authorization');
  if (cfJwt) headers.set('cf-access-jwt-assertion', cfJwt);
  if (auth) headers.set('authorization', auth);

  const syntheticReq = new Request(new URL('/api/v1/buzon-ingest', request.url).toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'publish_auto',
      rawText: content,
      createRoomIfMissing: true
    })
  });

  const ingestRes = await buzonIngestPost({ request: syntheticReq, env });
  const ingestData = await ingestRes.json().catch(() => ({ ok: false, error: 'Error procesando el pendiente.' }));

  if (!ingestRes.ok || !ingestData?.ok || ingestData?.informe?.semaforo === 'rojo') {
    return jsonResponse(
      {
        ok: false,
        error: ingestData?.error || 'No se pudo publicar el pendiente en el Grafo.',
        informe: ingestData?.informe || null
      },
      ingestRes.status >= 400 ? ingestRes.status : 500,
      true
    );
  }

  let deletedFromQueue = false;
  try {
    await bucket.delete(key);
    deletedFromQueue = true;
  } catch {}

  return jsonResponse(
    {
      ok: true,
      action: 'publish-blueprint',
      key,
      deletedFromQueue,
      informe: ingestData.informe
    },
    200,
    true
  );
}
