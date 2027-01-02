/**
 * functions/api/v1/green-magazines.js
 * Listado privado de revistas coleccionables guardadas en DB_GREEN.green_magazines.
 * Protegido con isAuthorizedGrafoRequest. Filtrable por collection_type, park_scope y country.
 */

import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse({ ok: false, error: 'Sesión no autorizada.' }, 401, true);
  }

  const db = env.DB_GREEN;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Binding DB_GREEN no configurado.' }, 500, true);
  }

  const url = new URL(request.url);
  const collectionType = (url.searchParams.get('collection_type') || '').trim().toLowerCase();
  const parkScope = (url.searchParams.get('park_scope') || '').trim().toLowerCase();
  const country = (url.searchParams.get('country') || '').trim().toLowerCase();
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50) || 50));

  const where = [];
  const binds = [];
  if (collectionType && ['biomas', 'parques', 'unesco', 'regiones'].includes(collectionType)) {
    binds.push(collectionType);
    where.push(`collection_type = ?${binds.length}`);
  }
  if (parkScope && ['nacionales', 'provinciales', 'locales'].includes(parkScope)) {
    binds.push(parkScope);
    where.push(`park_scope = ?${binds.length}`);
  }
  if (country) {
    binds.push(country);
    where.push(`LOWER(country) = ?${binds.length}`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const sql = `
    SELECT id, slug, country, collection_type, park_scope, wwf_biome_code,
           title_es, subtitle_es, public_hub_es, volume_number, isbn_code,
           status, r2_folder, cover_r2_key, center_spread_r2_key,
           pages_count, photos_count, created_at, updated_at
    FROM green_magazines
    ${whereSql}
    ORDER BY updated_at DESC
    LIMIT ?${binds.length + 1}
  `;

  try {
    const res = await db.prepare(sql).bind(...binds, limit).all();
    const items = res?.results || [];
    return jsonResponse(
      {
        ok: true,
        destino: 'green',
        count: items.length,
        magazines: items
      },
      200,
      true
    );
  } catch (err) {
    return jsonResponse(
      { ok: false, error: `Error consultando green_magazines: ${err?.message || err}` },
      500,
      true
    );
  }
}
