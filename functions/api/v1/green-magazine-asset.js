/**
 * functions/api/v1/green-magazine-asset.js
 * Proxy privado autenticado (Cloudflare Zero Trust / Bearer) para inspeccionar y descargar
 * binarios originales sin recomprimir del lote de revista (`magazine-pool/...`) en R2_GREEN_ASSETS.
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestGet({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse({ ok: false, error: 'Sesión no autorizada.' }, 401, true);
  }

  const bucket = env.R2_GREEN_ASSETS;
  if (!bucket) {
    return jsonResponse({ ok: false, error: 'Binding R2_GREEN_ASSETS no configurado.' }, 500, true);
  }

  const url = new URL(request.url);
  const rawKey = String(url.searchParams.get('key') || '').trim().replace(/^\/+/, '');
  const allowedPrefix =
    rawKey.startsWith('magazine-pool/') ||
    rawKey.startsWith('magazine-editions/') ||
    rawKey.startsWith('revistas/') ||
    rawKey.startsWith('parks/') ||
    rawKey.startsWith('regions/') ||
    rawKey.startsWith('nodes/');
  if (!rawKey || !allowedPrefix || rawKey.includes('..') || rawKey.includes('\\')) {
    return jsonResponse(
      { ok: false, error: 'Clave inválida: se requiere prefijo magazine-pool/, magazine-editions/, revistas/, parks/, regions/ o nodes/ sin secuencias de ruta.' },
      400,
      true
    );
  }

  const obj = await bucket.get(rawKey);
  if (!obj) {
    return jsonResponse({ ok: false, error: 'Archivo no encontrado en R2_GREEN_ASSETS.' }, 404, true);
  }

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  if (!headers.has('Content-Type')) {
    if (rawKey.endsWith('.json')) headers.set('Content-Type', 'application/json; charset=utf-8');
    else if (rawKey.endsWith('.png')) headers.set('Content-Type', 'image/png');
    else if (rawKey.endsWith('.webp')) headers.set('Content-Type', 'image/webp');
    else headers.set('Content-Type', 'image/jpeg');
  }
  headers.set('Cache-Control', 'private, max-age=3600');

  if (url.searchParams.get('download') === '1') {
    const filename = rawKey.split('/').pop() || 'magazine-asset.jpg';
    headers.set('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);
  }

  return new Response(obj.body, { status: 200, headers });
}
