/**
 * GET / POST /api/v1/mesas
 * Índice y creación/edición de Mesas de Ensayo (Zettelkasten) sobre D1 `mesas_ensayo`.
 * Aislamiento de caché estricto: `Cache-Control: private, no-store` cuando está autenticado.
 */
import {
  PRIVATE_JSON_HEADERS,
  isAuthorizedGrafoRequest,
  jsonResponse,
  safeJsonParse
} from '../_utils.js';

function makeMesasResponse(payload, status, isPrivate) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'Content-Type, Authorization',
      'cache-control': isPrivate
        ? 'private, no-store'
        : 'public, max-age=120, s-maxage=600, stale-while-revalidate=1800'
    }
  });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestGet({ request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }

  const authorized = isAuthorizedGrafoRequest(request, env);

  try {
    const query = authorized
      ? 'SELECT slug, titulo, descripcion, filtros_json, estado, created_at, updated_at FROM mesas_ensayo ORDER BY updated_at DESC, titulo ASC'
      : "SELECT slug, titulo, descripcion, filtros_json, estado, created_at, updated_at FROM mesas_ensayo WHERE estado = 'publicado' ORDER BY updated_at DESC, titulo ASC";

    const res = await db.prepare(query).all();
    const mesas = (res.results || []).map((row) => ({
      slug: row.slug,
      titulo: row.titulo,
      descripcion: row.descripcion || '',
      filtros: safeJsonParse(row.filtros_json, {}),
      estado: row.estado,
      created_at: row.created_at,
      updated_at: row.updated_at
    }));

    return makeMesasResponse({ ok: true, total: mesas.length, mesas }, 200, authorized);
  } catch (err) {
    return makeMesasResponse({ ok: false, error: err?.message || 'Query error' }, 500, true);
  }
}

export async function onRequestPost({ request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return makeMesasResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }
  if (!isAuthorizedGrafoRequest(request, env)) {
    return makeMesasResponse(
      { ok: false, error: 'Unauthorized: escritura de Mesas de Ensayo protegida por Cloudflare Access.' },
      401,
      true
    );
  }

  try {
    const body = await request.json();
    const slug = String(body?.slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const titulo = String(body?.titulo || '').trim();
    if (!slug || !titulo) {
      return makeMesasResponse({ ok: false, error: 'slug y titulo son obligatorios' }, 400, true);
    }

    const descripcion = String(body?.descripcion || '').trim();
    const filtros = body?.filtros && typeof body.filtros === 'object' ? body.filtros : {};
    const estado = body?.estado === 'publicado' ? 'publicado' : 'borrador';

    await db
      .prepare(
        `INSERT INTO mesas_ensayo (slug, titulo, descripcion, filtros_json, estado)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(slug) DO UPDATE SET
           titulo = excluded.titulo,
           descripcion = excluded.descripcion,
           filtros_json = excluded.filtros_json,
           estado = excluded.estado,
           updated_at = CURRENT_TIMESTAMP`
      )
      .bind(slug, titulo, descripcion, JSON.stringify(filtros), estado)
      .run();

    return makeMesasResponse({ ok: true, slug, titulo, estado, filtros }, 200, true);
  } catch (err) {
    return makeMesasResponse({ ok: false, error: err?.message || 'Save error' }, 500, true);
  }
}
