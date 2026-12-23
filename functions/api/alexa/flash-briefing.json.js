/**
 * functions/api/alexa/flash-briefing.json.js
 * Endpoint público evergreen para Amazon Alexa Flash Briefing API:
 *   GET /api/alexa/flash-briefing.json
 * - Responde en JSON UTF-8 (<1s) sin autenticación, caché de borde 15 min.
 * - Rotación determinista por día del año UTC sobre entidades con audio_status = 'ready'.
 * - Plan B automático (Día 1): si hay 0 audios ready, rota sobre alexa_script o summary limpio (<= 450 chars) sin streamUrl.
 */

const R2_BASE = 'https://storage.thegreatpuzzleproject.com';
const CANONICAL_HOST = 'https://grafo.thegreatpuzzleproject.com';

const ALEXA_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=300, s-maxage=900',
  'Access-Control-Allow-Origin': '*'
};

function getUtcDateParts(now = new Date()) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  const mm = String(m + 1).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  const dateStr = `${y}-${mm}-${dd}`;
  const startOfYear = Date.UTC(y, 0, 0);
  const todayUtc = Date.UTC(y, m, d);
  const dayOfYear = Math.floor((todayUtc - startOfYear) / 86400000);
  return {
    dateStr,
    dayOfYear,
    updateDate: `${dateStr}T00:00:00.0Z`
  };
}

function resolveAudioUrl(key) {
  const clean = String(key || '').trim().replace(/^\/+/, '');
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${R2_BASE}/${clean}`;
}

function cleanPlainText(raw, maxLen = 450) {
  const plain = String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (plain.length <= maxLen) return plain;
  const sliced = plain.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const base = lastSpace > 120 ? sliced.slice(0, lastSpace) : sliced;
  return `${base.replace(/[.,;:\-\s]+$/, '')}.`;
}

export async function onRequestGet({ env }) {
  const db = env?.DB_BENTO_GRAPH;
  const { dateStr, dayOfYear, updateDate } = getUtcDateParts();

  if (!db) {
    return new Response(
      JSON.stringify({
        uid: `tgp-alexa-${dateStr}-fallback`,
        updateDate,
        titleText: 'The Great Puzzle Project',
        mainText:
          'Bienvenidos a The Great Puzzle Project, el archivo vivo de historia de las ideas y conexiones verificadas.',
        redirectionUrl: `${CANONICAL_HOST}/tgp-app/bento-hubs/`
      }),
      { status: 200, headers: ALEXA_HEADERS }
    );
  }

  try {
    // 1. Modo Audio: entidades con audio_status = 'ready' y audio_r2_key válido
    const readyRes = await db
      .prepare(
        `SELECT slug, label, audio_r2_key
         FROM bento_nodes
         WHERE status = 'grounded'
           AND audio_status = 'ready'
           AND audio_r2_key IS NOT NULL
           AND TRIM(audio_r2_key) != ''
           AND slug IS NOT NULL
           AND TRIM(slug) != ''
         ORDER BY COALESCE(is_notable, 0) DESC, slug ASC`
      )
      .all();

    const readyRows = (readyRes.results || []).filter((r) => resolveAudioUrl(r.audio_r2_key));
    if (readyRows.length > 0) {
      const picked = readyRows[dayOfYear % readyRows.length];
      const streamUrl = resolveAudioUrl(picked.audio_r2_key);
      const item = {
        uid: `tgp-alexa-${dateStr}-${picked.slug}`,
        updateDate,
        titleText: `TGP Entidad del Día: ${picked.label}`,
        mainText: '',
        streamUrl,
        redirectionUrl: `${CANONICAL_HOST}/entidad/${encodeURIComponent(picked.slug)}`
      };
      return new Response(JSON.stringify(item), { status: 200, headers: ALEXA_HEADERS });
    }

    // 2. Plan B automático (Día 1 — 0 audios ready): rotar sobre alexa_script o summary limpio
    const textRes = await db
      .prepare(
        `SELECT slug, label, alexa_script, summary
         FROM bento_nodes
         WHERE status = 'grounded'
           AND slug IS NOT NULL
           AND TRIM(slug) != ''
           AND (
             (alexa_script IS NOT NULL AND TRIM(alexa_script) != '')
             OR (summary IS NOT NULL AND TRIM(summary) != '')
           )
         ORDER BY
           CASE WHEN alexa_script IS NOT NULL AND TRIM(alexa_script) != '' THEN 0 ELSE 1 END,
           COALESCE(is_notable, 0) DESC,
           slug ASC`
      )
      .all();

    const textRows = textRes.results || [];
    if (textRows.length > 0) {
      const picked = textRows[dayOfYear % textRows.length];
      const rawText =
        picked.alexa_script && String(picked.alexa_script).trim()
          ? picked.alexa_script
          : `${picked.label}. ${picked.summary || ''}`;
      const item = {
        uid: `tgp-alexa-${dateStr}-${picked.slug}`,
        updateDate,
        titleText: `TGP Entidad del Día: ${picked.label}`,
        mainText: cleanPlainText(rawText, 450),
        redirectionUrl: `${CANONICAL_HOST}/entidad/${encodeURIComponent(picked.slug)}`
      };
      return new Response(JSON.stringify(item), { status: 200, headers: ALEXA_HEADERS });
    }

    // 3. Respaldo mínimo garantizado si la base aún no tuviera textos
    return new Response(
      JSON.stringify({
        uid: `tgp-alexa-${dateStr}-index`,
        updateDate,
        titleText: 'The Great Puzzle Project',
        mainText:
          'Explorá el Índice Evergreen de Entidades y las constelaciones verificadas en The Great Puzzle Project.',
        redirectionUrl: `${CANONICAL_HOST}/tgp-app/bento-hubs/`
      }),
      { status: 200, headers: ALEXA_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        uid: `tgp-alexa-${dateStr}-recovery`,
        updateDate,
        titleText: 'The Great Puzzle Project',
        mainText:
          'The Great Puzzle Project: explorá las fichas verificadas de autores, obras y conceptos en nuestra red editorial.',
        redirectionUrl: `${CANONICAL_HOST}/tgp-app/bento-hubs/`
      }),
      { status: 200, headers: ALEXA_HEADERS }
    );
  }
}
