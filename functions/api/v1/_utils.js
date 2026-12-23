/**
 * functions/api/v1/_utils.js
 * Utilidades compartidas de solo lectura para la API pública v1 de Atlas / Puzzles.
 */

export const PUBLIC_JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'cache-control': 'public, max-age=60, stale-while-revalidate=300'
};

export const PRIVATE_JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, PATCH, POST, OPTIONS',
  'access-control-allow-headers': 'Content-Type, Authorization',
  'cache-control': 'no-store'
};

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isAuthorizedGrafoRequest(request, env) {
  if (!request) return false;
  let hostname = '';
  try {
    hostname = new URL(request.url).hostname.toLowerCase();
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return true;
    }
  } catch {}

  if (hostname === 'grafo.thegreatpuzzleproject.com' || hostname === 'atlas.thegreatpuzzleproject.com') {
    const cfAccessJwt = (request.headers.get('cf-access-jwt-assertion') || '').trim();
    if (cfAccessJwt.length > 20) {
      return true;
    }
  }

  const expectedToken = (env?.COLAB_INGEST_TOKEN || env?.ADMIN_TOKEN || '').trim();
  const authHeader = request.headers.get('authorization') || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (expectedToken && provided && timingSafeEqual(provided, expectedToken)) {
    return true;
  }

  return false;
}

export const SUB_ARISTA_VERBOS = {
  pertenece_a: 'Integró / Perteneció a',
  marco_espacio_tiempo: 'Ocurrió / Situado en',
  autoria_o_fuente: 'Creado / Escrito por',
  genealogia_o_influencia: 'Deriva de / Influido por',
  refuta_o_corrige: 'Refuta o corrige a',
  rompe_o_polemiza: 'Rompió / Polemizó con',
  metamorfosis_soporte: 'Se transformó en',
  reemplaza_o_retoma: 'Reemplazó / Retomó',
  paralelo_mitico_simbolico: 'Paralelo simbólico con',
  tecnica_convergente: 'Técnica convergente con',
  simboliza: 'Simboliza',
  sintoma_de: 'Síntoma histórico de'
};

export function jsonResponse(payload, status = 200, isPrivate = false) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: isPrivate ? PRIVATE_JSON_HEADERS : PUBLIC_JSON_HEADERS
  });
}

export const R2_PUBLIC_BASE = 'https://storage.thegreatpuzzleproject.com';

export function resolveNodeImageUrl(node) {
  if (!node) return null;
  if (node.r2_thumb_key && String(node.r2_thumb_key).trim() !== '') {
    const cleanKey = String(node.r2_thumb_key).trim().replace(/^\/+/, '');
    return `${R2_PUBLIC_BASE}/${cleanKey}`;
  }
  return node.primary_image_url || null;
}

export function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
