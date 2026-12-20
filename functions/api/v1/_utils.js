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

export function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: PUBLIC_JSON_HEADERS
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
