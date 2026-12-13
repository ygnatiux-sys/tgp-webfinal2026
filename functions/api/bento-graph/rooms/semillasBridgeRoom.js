/**
 * functions/api/bento-graph/rooms/semillasBridgeRoom.js
 * Puente liviano de SOLO LECTURA para que grafo.thegreatpuzzleproject.com consulte
 * etiquetas/nodos de las 1.216 semillas del Carril 2 (gemini-3.1-pro-preview) a $0/mes.
 *
 * Lee desde el respaldo canónico en R2 (`tgp-storage/archivo-crudo/takeouts/semillas_tgp_pro31_1216.jsonl`)
 * ya conectado vía `env.R2_BENTO_MEDIA` (sin duplicar tablas en D1 ni exponer credenciales).
 */

const R2_SEEDS_KEY = 'archivo-crudo/takeouts/semillas_tgp_pro31_1216.jsonl';

let cachedSeeds = null;
let cachedAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

async function loadSeedsReadOnly(env) {
  const now = Date.now();
  if (cachedSeeds && now - cachedAt < CACHE_TTL_MS) {
    return cachedSeeds;
  }
  if (!env.R2_BENTO_MEDIA) return [];
  const obj = await env.R2_BENTO_MEDIA.get(R2_SEEDS_KEY);
  if (!obj) return [];

  const text = await obj.text();
  const parsed = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const s = JSON.parse(trimmed);
      parsed.push({
        folio: String(s.folio || ''),
        source: String(s.source || 'gemini'),
        anio: Number(s.anio || 2025),
        mes: Number(s.mes || 1),
        fecha_original: String(s.fecha_original || ''),
        origen_tipo: String(s.origen_tipo || 'pura'),
        titulo: String(s.titulo || ''),
        ejes_tgp: String(s.ejes_tgp || ''),
        modelo_curacion: String(s.modelo_curacion || 'gemini-3.1-pro-preview')
      });
    } catch {}
  }

  cachedSeeds = parsed;
  cachedAt = now;
  return parsed;
}

export async function findSeedByFolioReadOnly(env, targetFolio) {
  if (!targetFolio || !env.R2_BENTO_MEDIA) return null;
  const obj = await env.R2_BENTO_MEDIA.get(R2_SEEDS_KEY);
  if (!obj) return null;
  const text = await obj.text();
  const needle = String(targetFolio).trim();
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.includes(needle)) continue;
    try {
      const s = JSON.parse(trimmed);
      if (String(s.folio || '').trim() === needle) {
        return {
          folio: String(s.folio || ''),
          source: String(s.source || 'gemini'),
          anio: Number(s.anio || 2025),
          mes: Number(s.mes || 1),
          fecha_original: String(s.fecha_original || ''),
          origen_tipo: String(s.origen_tipo || 'pura'),
          titulo: String(s.titulo || ''),
          ejes_tgp: String(s.ejes_tgp || ''),
          ficha_md: String(s.ficha_md || ''),
          modelo_curacion: String(s.modelo_curacion || 'gemini-3.1-pro-preview')
        };
      }
    } catch {}
  }
  return null;
}

export async function handleSemillasBridge(request, env, jsonHeaders) {
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ ok: false, error: 'Solo lectura (GET)' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  const sourceFilter = (url.searchParams.get('source') || '').trim().toLowerCase();
  const anioFilter = Number(url.searchParams.get('anio') || '0');
  const limit = Math.min(Number(url.searchParams.get('limit') || '60'), 200);

  const all = await loadSeedsReadOnly(env);
  const filtered = all.filter((s) => {
    if (sourceFilter && s.source !== sourceFilter) return false;
    if (anioFilter && s.anio !== anioFilter) return false;
    if (q) {
      const hay = `${s.titulo} ${s.ejes_tgp} ${s.folio}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const bySource = { gemini: 0, chatgpt: 0 };
  for (const s of all) {
    if (s.source === 'chatgpt') bySource.chatgpt++;
    else bySource.gemini++;
  }

  return new Response(
    JSON.stringify({
      ok: true,
      read_only: true,
      total_universo: all.length,
      by_source: bySource,
      returned: Math.min(filtered.length, limit),
      semillas: filtered.slice(0, limit)
    }),
    { status: 200, headers: jsonHeaders }
  );
}
