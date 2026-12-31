/**
 * functions/api/v1/green-media/[[key]].js
 * Proxy privado autenticado (Cloudflare Zero Trust / Bearer) para previsualizar imágenes
 * de R2_GREEN_ASSETS dentro del drawer al 50% de Cabina TGP (incluso en borradores amarillos).
 */
import { isAuthorizedGrafoRequest, jsonResponse } from '../_utils.js';

export async function onRequestGet({ request, env, params }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse({ ok: false, error: 'Sesión no autorizada.' }, 401, true);
  }

  const bucket = env.R2_GREEN_ASSETS;
  if (!bucket) {
    return jsonResponse({ ok: false, error: 'Binding R2_GREEN_ASSETS no configurado.' }, 500, true);
  }

  const rawSegments = Array.isArray(params?.key) ? params.key : params?.key ? [params.key] : [];
  const objectKey = rawSegments.map((s) => decodeURIComponent(String(s || ''))).join('/').replace(/^\/+/, '');
  if (!objectKey || objectKey.includes('..')) {
    return jsonResponse({ ok: false, error: 'Clave de media inválida.' }, 400, true);
  }

  const obj = await bucket.get(objectKey);
  if (!obj) {
    return new Response('Not Found', { status: 404 });
  }

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'image/webp');
  }
  headers.set('Cache-Control', 'private, max-age=3600');
  return new Response(obj.body, { status: 200, headers });
}
