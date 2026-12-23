/**
 * functions/_shared/alexaFeed.js
 * Helper compartido para los feeds evergreen de Amazon Alexa Flash Briefing (es | en | pt).
 * - Host público unificado en https://atlas.thegreatpuzzleproject.com.
 * - Fecha UTC fija a T00:00:00.0Z (nunca futura).
 * - Plan B automático de texto limpio cuando hay 0 audios ready en ese idioma.
 */

const R2_BASE = 'https://storage.thegreatpuzzleproject.com';
const ATLAS_HOST = 'https://atlas.thegreatpuzzleproject.com';

const ALEXA_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=300, s-maxage=900',
  'Access-Control-Allow-Origin': '*'
};

const FEED_LABELS = {
  es: {
    titlePrefix: 'TGP Entidad del Día',
    prefix: '',
    fallbackText:
      'Bienvenidos a The Great Puzzle Project, el archivo vivo de historia de las ideas y conexiones verificadas.'
  },
  en: {
    titlePrefix: 'TGP Entity of the Day',
    prefix: '/en',
    fallbackText:
      'Welcome to The Great Puzzle Project, a living archive of the history of ideas and verified connections.'
  },
  pt: {
    titlePrefix: 'TGP Entidade do Dia',
    prefix: '/pt',
    fallbackText:
      'Bem-vindo ao The Great Puzzle Project, o arquivo vivo de história das ideias e conexões verificadas.'
  }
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

export async function handleAlexaFeed({ env, lang = 'es' }) {
  const safeLang = FEED_LABELS[lang] ? lang : 'es';
  const cfg = FEED_LABELS[safeLang];
  const db = env?.DB_BENTO_GRAPH;
  const { dateStr, dayOfYear, updateDate } = getUtcDateParts();

  if (!db) {
    return new Response(
      JSON.stringify({
        uid: `tgp-alexa-${safeLang}-${dateStr}-fallback`,
        updateDate,
        titleText: 'The Great Puzzle Project',
        mainText: cfg.fallbackText,
        redirectionUrl: `${ATLAS_HOST}/puzzles/`
      }),
      { status: 200, headers: ALEXA_HEADERS }
    );
  }

  try {
    if (safeLang === 'es') {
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
        return new Response(
          JSON.stringify({
            uid: `tgp-alexa-${dateStr}-${picked.slug}`,
            updateDate,
            titleText: `${cfg.titlePrefix}: ${picked.label}`,
            mainText: '',
            streamUrl: resolveAudioUrl(picked.audio_r2_key),
            redirectionUrl: `${ATLAS_HOST}/entidad/${encodeURIComponent(picked.slug)}`
          }),
          { status: 200, headers: ALEXA_HEADERS }
        );
      }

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
        return new Response(
          JSON.stringify({
            uid: `tgp-alexa-${dateStr}-${picked.slug}`,
            updateDate,
            titleText: `${cfg.titlePrefix}: ${picked.label}`,
            mainText: cleanPlainText(rawText, 450),
            redirectionUrl: `${ATLAS_HOST}/entidad/${encodeURIComponent(picked.slug)}`
          }),
          { status: 200, headers: ALEXA_HEADERS }
        );
      }
    } else {
      // EN / PT desde bento_node_translations
      const readyRes = await db
        .prepare(
          `SELECT n.slug, COALESCE(NULLIF(TRIM(t.title), ''), n.label) AS label, t.audio_r2_key
           FROM bento_node_translations t
           JOIN bento_nodes n ON n.id = t.node_id
           WHERE t.lang = ?1
             AND n.status = 'grounded'
             AND t.audio_status = 'ready'
             AND t.audio_r2_key IS NOT NULL
             AND TRIM(t.audio_r2_key) != ''
           ORDER BY COALESCE(n.is_notable, 0) DESC, n.slug ASC`
        )
        .bind(safeLang)
        .all();

      const readyRows = (readyRes.results || []).filter((r) => resolveAudioUrl(r.audio_r2_key));
      if (readyRows.length > 0) {
        const picked = readyRows[dayOfYear % readyRows.length];
        return new Response(
          JSON.stringify({
            uid: `tgp-alexa-${safeLang}-${dateStr}-${picked.slug}`,
            updateDate,
            titleText: `${cfg.titlePrefix}: ${picked.label}`,
            mainText: '',
            streamUrl: resolveAudioUrl(picked.audio_r2_key),
            redirectionUrl: `${ATLAS_HOST}${cfg.prefix}/entidad/${encodeURIComponent(picked.slug)}`
          }),
          { status: 200, headers: ALEXA_HEADERS }
        );
      }

      const textRes = await db
        .prepare(
          `SELECT n.slug, COALESCE(NULLIF(TRIM(t.title), ''), n.label) AS label, t.alexa_script, t.summary
           FROM bento_node_translations t
           JOIN bento_nodes n ON n.id = t.node_id
           WHERE t.lang = ?1
             AND n.status = 'grounded'
             AND (
               (t.alexa_script IS NOT NULL AND TRIM(t.alexa_script) != '')
               OR (t.summary IS NOT NULL AND TRIM(t.summary) != '')
             )
           ORDER BY COALESCE(n.is_notable, 0) DESC, n.slug ASC`
        )
        .bind(safeLang)
        .all();

      const textRows = textRes.results || [];
      if (textRows.length > 0) {
        const picked = textRows[dayOfYear % textRows.length];
        const rawText =
          picked.alexa_script && String(picked.alexa_script).trim()
            ? picked.alexa_script
            : `${picked.label}. ${picked.summary || ''}`;
        return new Response(
          JSON.stringify({
            uid: `tgp-alexa-${safeLang}-${dateStr}-${picked.slug}`,
            updateDate,
            titleText: `${cfg.titlePrefix}: ${picked.label}`,
            mainText: cleanPlainText(rawText, 450),
            redirectionUrl: `${ATLAS_HOST}${cfg.prefix}/entidad/${encodeURIComponent(picked.slug)}`
          }),
          { status: 200, headers: ALEXA_HEADERS }
        );
      }
    }

    return new Response(
      JSON.stringify({
        uid: `tgp-alexa-${safeLang}-${dateStr}-index`,
        updateDate,
        titleText: 'The Great Puzzle Project',
        mainText: cfg.fallbackText,
        redirectionUrl: `${ATLAS_HOST}/puzzles/`
      }),
      { status: 200, headers: ALEXA_HEADERS }
    );
  } catch {
    return new Response(
      JSON.stringify({
        uid: `tgp-alexa-${safeLang}-${dateStr}-recovery`,
        updateDate,
        titleText: 'The Great Puzzle Project',
        mainText: cfg.fallbackText,
        redirectionUrl: `${ATLAS_HOST}/puzzles/`
      }),
      { status: 200, headers: ALEXA_HEADERS }
    );
  }
}
