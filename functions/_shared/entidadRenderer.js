/**
 * functions/_shared/entidadRenderer.js
 * Renderizador SSR compartido GEO/SEO para /entidad/:slug (es), /en/entidad/:slug (en) y /pt/entidad/:slug (pt).
 * - Host público unificado: https://atlas.thegreatpuzzleproject.com (deja grafo.* blindado tras Zero Trust).
 * - Inyecta hreflang (es|en|pt|x-default), SpeakableSpecification, JSON-LD (Person/MusicComposition/Organization/Place/Thing)
 *   y AudioObject + Wavesurfer.js + Media Session API 100 % condicionales (solo si audio_status === 'ready').
 */
import { SUB_ARISTA_VERBOS, resolveNodeImageUrl, safeJsonParse } from '../api/v1/_utils.js';

const R2_BASE = 'https://storage.thegreatpuzzleproject.com';
const ATLAS_HOST = 'https://atlas.thegreatpuzzleproject.com';
const TGP_LOGO_PNG = 'https://thegreatpuzzleproject.com/favicon-puzzle.png';

const I18N = {
  es: {
    prefix: '',
    htmlLang: 'es',
    inLanguage: 'es',
    topLinkLabel: 'thegreatpuzzleproject.com ↗',
    notFoundTitle: 'Entidad no encontrada',
    notFoundBody: 'No encontramos una entidad publicada con el identificador',
    exploreAtlas: 'Explorar Puzzles del Atlas →',
    exploreGraph: 'Explorar conexiones en el Grafo →',
    connectionsTitle: 'Conexiones verificadas',
    audioLabel: 'Cápsula de voz · TGP',
    audioCapPrefix: 'Cápsula de audio',
    epochLabel: 'Época',
    chronoLabel: 'Cronología',
    territoryLabel: 'Territorio',
    noDates: 'Sin fechas cerradas',
    noPlace: 'Sin localizar',
    noEpoch: 'No especificada',
    sourcePrefix: 'Fuente',
    dossierBtn: 'Ver expediente completo y fuentes ▾',
    akaLabel: 'También conocido como',
    creditFallback: 'Archivo visual · The Great Puzzle Project',
    footerLeft: 'Índice Evergreen de Entidades · The Great Puzzle Project',
    footerRight: 'Atlas de Puzzles ↗',
    albumFallback: 'Índice Evergreen TGP',
    ogSuffix: 'Índice Evergreen TGP'
  },
  en: {
    prefix: '/en',
    htmlLang: 'en',
    inLanguage: 'en',
    topLinkLabel: 'thegreatpuzzleproject.com ↗',
    notFoundTitle: 'Entity not found',
    notFoundBody: 'We could not find a published entity with identifier',
    exploreAtlas: 'Explore Atlas Puzzles →',
    exploreGraph: 'Explore connections in the Graph →',
    connectionsTitle: 'Verified connections',
    audioLabel: 'Voice capsule · TGP',
    audioCapPrefix: 'Audio capsule',
    epochLabel: 'Era',
    chronoLabel: 'Chronology',
    territoryLabel: 'Territory',
    noDates: 'Undated',
    noPlace: 'Unlocated',
    noEpoch: 'Not specified',
    sourcePrefix: 'Source',
    dossierBtn: 'View full dossier and sources ▾',
    akaLabel: 'Also known as',
    creditFallback: 'Visual archive · The Great Puzzle Project',
    footerLeft: 'Evergreen Entity Index · The Great Puzzle Project',
    footerRight: 'Atlas Puzzles ↗',
    albumFallback: 'TGP Evergreen Index',
    ogSuffix: 'TGP Evergreen Index'
  },
  pt: {
    prefix: '/pt',
    htmlLang: 'pt-BR',
    inLanguage: 'pt',
    topLinkLabel: 'thegreatpuzzleproject.com ↗',
    notFoundTitle: 'Entidade não encontrada',
    notFoundBody: 'Não encontramos uma entidade publicada com o identificador',
    exploreAtlas: 'Explorar Puzzles do Atlas →',
    exploreGraph: 'Explorar conexões no Grafo →',
    connectionsTitle: 'Conexões verificadas',
    audioLabel: 'Cápsula de voz · TGP',
    audioCapPrefix: 'Cápsula de áudio',
    epochLabel: 'Época',
    chronoLabel: 'Cronologia',
    territoryLabel: 'Território',
    noDates: 'Sem datas fechadas',
    noPlace: 'Sem localização',
    noEpoch: 'Não especificada',
    sourcePrefix: 'Fonte',
    dossierBtn: 'Ver dossiê completo e fontes ▾',
    akaLabel: 'Também conhecido como',
    creditFallback: 'Arquivo visual · The Great Puzzle Project',
    footerLeft: 'Índice Evergreen de Entidades · The Great Puzzle Project',
    footerRight: 'Atlas de Puzzles ↗',
    albumFallback: 'Índice Evergreen TGP',
    ogSuffix: 'Índice Evergreen TGP'
  }
};

const SUBTIPO_LABELS = {
  persona: { es: 'Persona', en: 'Person', pt: 'Pessoa' },
  autor: { es: 'Autor', en: 'Author', pt: 'Autor' },
  obra: { es: 'Obra', en: 'Work', pt: 'Obra' },
  lugar: { es: 'Lugar', en: 'Place', pt: 'Lugar' },
  hecho: { es: 'Acontecimiento', en: 'Event', pt: 'Acontecimento' },
  acontecimiento: { es: 'Acontecimiento', en: 'Event', pt: 'Acontecimento' },
  institucion: { es: 'Institución', en: 'Organization', pt: 'Instituição' },
  concepto_simbolo: { es: 'Concepto / Símbolo', en: 'Concept / Symbol', pt: 'Conceito / Símbolo' },
  concepto: { es: 'Concepto', en: 'Concept', pt: 'Conceito' },
  periodo: { es: 'Período', en: 'Period', pt: 'Período' }
};

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

function formatChronology(start, end, lang) {
  const bc = lang === 'en' ? ' BCE' : ' a.C.';
  const fmt = (y) => (y < 0 ? `${Math.abs(y)}${bc}` : `${y}`);
  if (Number.isFinite(start) && Number.isFinite(end)) return `${fmt(start)} – ${fmt(end)}`;
  if (Number.isFinite(start)) return `c. ${fmt(start)}`;
  if (Number.isFinite(end)) return `† ${fmt(end)}`;
  return I18N[lang].noDates;
}

function formatDurationClock(sec) {
  const n = Math.max(0, Math.round(Number(sec || 0)));
  const m = Math.floor(n / 60);
  const s = String(n % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function resolveSchemaType(node) {
  const key = String(node.subtipo_entidad || node.type || '').toLowerCase();
  const hay = `${node.label || ''} ${node.summary || ''} ${node.topics_json || ''}`.toLowerCase();
  if (key === 'persona' || key === 'autor') return 'Person';
  if (key === 'obra') {
    if (/tango|canción|cancion|composición|composicion|milonga|valsa|música|musica|nonino|cumparsita/.test(hay)) {
      return 'MusicComposition';
    }
    return 'CreativeWork';
  }
  if (key === 'lugar') return 'Place';
  if (key === 'hecho' || key === 'acontecimiento') return 'Event';
  if (key === 'institucion') return 'Organization';
  return 'Thing';
}

function resolveWikidataUrl(node) {
  if (node.wikidata_url && /^https?:\/\//i.test(node.wikidata_url)) {
    return node.wikidata_url.trim();
  }
  if (node.wikidata_qid && /^Q[0-9]+$/i.test(String(node.wikidata_qid).trim())) {
    return `https://www.wikidata.org/wiki/${String(node.wikidata_qid).trim().toUpperCase()}`;
  }
  return null;
}

function resolveAudioUrl(key) {
  const clean = String(key || '').trim().replace(/^\/+/, '');
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${R2_BASE}/${clean}`;
}

const INLINE_CSS = `
:root{--bg:#131314;--panel:#18181c;--panel2:#121216;--border:rgba(255,255,255,.1);--ink:#f5f5f7;--muted:#9aa0a6;--slate:#8bb4e0;--action:#2997ff;--action-hover:#52aaff;--slate-bg:rgba(139,180,224,.12);--slate-border:rgba(139,180,224,.32)}
*{box-sizing:border-box}html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;line-height:1.6}
a{color:var(--slate);text-decoration:none}a:hover{color:var(--action-hover);text-decoration:underline}
.wrap{max-width:1040px;margin:0 auto;padding:24px 18px 64px}
.topbar{display:flex;align-items:center;justify-content:space-between;gap:14px;padding-bottom:18px;margin-bottom:26px;border-bottom:1px solid var(--border)}
.brand{display:flex;align-items:center;gap:10px;color:var(--ink);font-family:'Inter',system-ui,sans-serif;font-size:12.5px;font-weight:600;letter-spacing:.04em;text-decoration:none}
.brand img{width:28px;height:28px;border-radius:6px;object-fit:contain;border:1px solid var(--border);background:#121216}
.top-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.lang-sw{display:inline-flex;gap:4px}
.lang-sw a{font-family:'Inter',system-ui,sans-serif;font-size:10.5px;font-weight:600;padding:4px 8px;border-radius:999px;border:1px solid var(--border);color:var(--muted);text-decoration:none;text-transform:uppercase}
.lang-sw a.active{border-color:var(--slate-border);background:var(--slate-bg);color:var(--slate)}
.top-link{font-family:'Inter',system-ui,sans-serif;font-size:12px;font-weight:500;color:var(--slate);padding:6px 12px;border-radius:999px;border:1px solid var(--slate-border);background:var(--slate-bg);text-decoration:none}
.top-link:hover{background:rgba(139,180,224,.2);text-decoration:none}
.card{display:grid;grid-template-columns:320px 1fr;gap:28px;background:var(--panel);border:1px solid var(--border);border-radius:26px;padding:26px;box-shadow:0 28px 68px rgba(0,0,0,.58)}
.media-col{display:flex;flex-direction:column;gap:10px}
.portrait{position:relative;width:100%;aspect-ratio:4/5;border-radius:18px;overflow:hidden;border:1px solid var(--border);background:linear-gradient(145deg,#1d1d24,#121216);display:flex;align-items:center;justify-content:center}
.portrait img{width:100%;height:100%;object-fit:cover;object-position:50% 22%;display:block;filter:grayscale(100%) contrast(1.06) brightness(.97)}
.portrait::after{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 44%,transparent 42%,rgba(12,12,16,.48) 80%,rgba(12,12,16,.82) 100%)}
.monogram{font-family:'Gloock',Georgia,serif;font-size:56px;color:rgba(255,255,255,.14);letter-spacing:.04em}
.credit{font-family:'Inter',system-ui,sans-serif;font-size:11px;color:var(--muted);line-height:1.45}
.eyebrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-family:'Inter',system-ui,sans-serif;font-size:11px;font-weight:500;text-transform:uppercase;letter-spacing:.15em;color:var(--slate);margin-bottom:10px}
.pill-wd{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;border:1px solid var(--slate-border);background:var(--slate-bg);color:var(--slate);font-family:'Inter',system-ui,sans-serif;font-size:10.5px;letter-spacing:.06em;text-decoration:none}
.pill-wd:hover{background:rgba(139,180,224,.22);text-decoration:none}
h1{font-family:'Gloock',Georgia,serif;font-weight:400;font-size:clamp(30px,4.2vw,44px);line-height:1.08;margin:0 0 14px;color:#ffffff}
.script-box{background:var(--panel2);border-left:2px solid var(--slate);border-radius:0 12px 12px 0;padding:13px 16px;margin:0 0 16px;font-size:14.5px;color:#e3e5eb}
.summary{margin:0 0 18px;font-size:14.5px;color:rgba(255,255,255,.76)}
.audio-bar{display:flex;align-items:center;gap:12px;background:#121216;border:1px solid var(--slate-border);border-radius:14px;padding:11px 14px;margin:0 0 20px}
.play-btn{width:40px;height:40px;border-radius:50%;border:0;background:var(--slate);color:#0b192c;font-weight:700;font-size:15px;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center}
.play-btn:hover{background:var(--action-hover)}
.wave-wrap{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.wave-el{width:100%;min-height:34px}
.audio-meta{display:flex;align-items:center;justify-content:space-between;font-family:'Inter',system-ui,sans-serif;font-size:11px;color:var(--muted)}
.rate-btn{background:rgba(255,255,255,.06);border:1px solid var(--border);color:var(--ink);border-radius:8px;padding:4px 8px;font-family:'Inter',system-ui,sans-serif;font-size:11px;font-weight:600;cursor:pointer;flex-shrink:0}
.native-fallback{width:100%;height:34px;filter:invert(.9) hue-rotate(180deg);display:none}
.meta-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 18px}
.meta-cell{background:var(--panel2);border:1px solid var(--border);border-radius:12px;padding:10px 12px}
.meta-k{font-family:'Inter',system-ui,sans-serif;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.14em;color:var(--muted);margin-bottom:3px}
.meta-v{font-family:'Inter',system-ui,sans-serif;font-size:13px;font-weight:500;color:var(--ink)}
.pills{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.pill-hub{font-family:'Inter',system-ui,sans-serif;font-size:11.5px;padding:5px 11px;border-radius:999px;border:1px solid var(--slate-border);background:var(--slate-bg);color:var(--slate);text-decoration:none;text-transform:capitalize}
.pill-hub:hover{background:rgba(139,180,224,.22);text-decoration:none}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:6px}
.cta-graph{display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border-radius:12px;background:var(--slate-bg);border:1px solid var(--slate-border);color:var(--slate);font-family:'Inter',system-ui,sans-serif;font-size:12.5px;font-weight:600;text-decoration:none}
.cta-graph:hover{background:rgba(139,180,224,.22);color:#ffffff;text-decoration:none}
details.dossier{margin-top:20px;border:1px solid var(--slate-border);border-radius:14px;background:rgba(41,151,255,.05);padding:12px 15px}
details.dossier summary{cursor:pointer;font-family:'Inter',system-ui,sans-serif;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.12em;color:var(--action);list-style:none}
details.dossier summary:hover{color:var(--action-hover)}
details.dossier summary::-webkit-details-marker{display:none}
.dossier-body{margin-top:12px;padding-top:12px;border-top:1px solid var(--border);font-size:13px;color:rgba(255,255,255,.78);display:grid;gap:8px}
.neighbors{margin-top:28px}
.neighbors h2{font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-weight:600;font-size:20px;margin:0 0 14px;color:#f5f5f7}
.n-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.n-card{display:block;background:var(--panel);border:1px solid var(--border);border-radius:14px;padding:13px 15px;text-decoration:none;transition:border-color .2s}
.n-card:hover{border-color:var(--slate-border);text-decoration:none}
.n-rel{font-family:'Inter',system-ui,sans-serif;font-size:10.5px;font-weight:600;text-transform:uppercase;letter-spacing:.1em;color:var(--slate);margin-bottom:4px}
.n-name{font-size:15px;font-weight:600;color:var(--ink);margin-bottom:4px}
.n-src{font-family:'Inter',system-ui,sans-serif;font-size:11.5px;color:var(--muted)}
.foot{margin-top:42px;padding-top:18px;border-top:1px solid var(--border);display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-family:'Inter',system-ui,sans-serif;font-size:11.5px;color:var(--muted)}
@media(max-width:780px){.card{grid-template-columns:1fr;padding:18px}.portrait{max-height:360px;aspect-ratio:16/11}.meta-grid{grid-template-columns:1fr}}
`.trim();

function renderNotFoundHtml(slug, t) {
  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escHtml(t.notFoundTitle)} · The Great Puzzle Project</title>
<meta name="robots" content="noindex" />
<style>${INLINE_CSS}</style>
</head>
<body>
<div class="wrap">
  <header class="topbar">
    <a class="brand" href="https://thegreatpuzzleproject.com"><img src="${TGP_LOGO_PNG}" alt="TGP" /><span>The Great Puzzle Project</span></a>
    <a class="top-link" href="https://thegreatpuzzleproject.com">${t.topLinkLabel}</a>
  </header>
  <div class="card" style="grid-template-columns:1fr">
    <div>
      <div class="eyebrow">${escHtml(t.ogSuffix)} · 404</div>
      <h1>${escHtml(t.notFoundTitle)}</h1>
      <p class="summary">${escHtml(t.notFoundBody)} <code>${escHtml(slug)}</code>.</p>
      <a class="cta-graph" href="${ATLAS_HOST}/puzzles/">${escHtml(t.exploreAtlas)}</a>
    </div>
  </div>
</div>
</body>
</html>`;
}

export async function renderEntidadPage({ params, request, env, lang = 'es' }) {
  const safeLang = I18N[lang] ? lang : 'es';
  const t = I18N[safeLang];
  const db = env?.DB_BENTO_GRAPH;
  const slug = String(params?.slug || '').trim().toLowerCase();

  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return new Response(renderNotFoundHtml(slug, t), {
      status: 400,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }

  if (!db) {
    return new Response('Database binding DB_BENTO_GRAPH missing', { status: 500 });
  }

  try {
    const node = await db
      .prepare(
        `SELECT
          id, slug, label, type, subtipo_entidad, wikidata_qid, wikidata_url,
          primary_image_url, r2_thumb_key, img_autor, img_licencia,
          summary, epoch, year_start, year_end, decade, region, city_name,
          topics_json, alias_json, ecosystem_links_json, enriched_data,
          alexa_script, audio_r2_key, audio_duration_sec, audio_status
        FROM bento_nodes
        WHERE slug = ?1 AND status = 'grounded'
        LIMIT 1`
      )
      .bind(slug)
      .first();

    if (!node) {
      return new Response(renderNotFoundHtml(slug, t), {
        status: 404,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      });
    }

    const [linksRes, puzzlesRes, transRes] = await Promise.all([
      db
        .prepare(
          `SELECT
            e.id, e.source_id, e.target_id, e.relation_type, e.sub_arista, e.relation_label,
            COALESCE(NULLIF(TRIM(e.book_or_source_title), ''), e.evidence_book) AS fuente,
            ns.slug AS source_slug, ns.label AS source_label,
            nt.slug AS target_slug, nt.label AS target_label
          FROM bento_edges e
          JOIN bento_nodes ns ON ns.id = e.source_id
          JOIN bento_nodes nt ON nt.id = e.target_id
          WHERE (e.source_id = ?1 OR e.target_id = ?1)
            AND e.estado_revision = 'aprobado'
            AND ns.status = 'grounded'
            AND nt.status = 'grounded'
          ORDER BY COALESCE(e.anio_inicio, '9999') ASC, e.id ASC
          LIMIT 24`
        )
        .bind(node.id)
        .all(),
      db
        .prepare(
          `SELECT DISTINCT ep.puzzle_slug, r.titulo AS puzzle_titulo
          FROM bento_edge_puzzles ep
          JOIN bento_edges e ON e.id = ep.edge_id
          LEFT JOIN bento_puzzles_registry r ON r.slug = ep.puzzle_slug
          WHERE (e.source_id = ?1 OR e.target_id = ?1)
            AND e.estado_revision = 'aprobado'
          ORDER BY ep.puzzle_slug ASC`
        )
        .bind(node.id)
        .all(),
      db
        .prepare(
          `SELECT lang, title, summary, alexa_script, audio_r2_key, audio_duration_sec, audio_status
           FROM bento_node_translations
           WHERE node_id = ?1`
        )
        .bind(node.id)
        .all()
        .catch(() => ({ results: [] }))
    ]);

    const translations = transRes.results || [];
    const activeTr = safeLang === 'es' ? null : translations.find((tr) => tr.lang === safeLang) || null;
    const availableLangs = ['es'];
    for (const tr of translations) {
      if ((tr.lang === 'en' || tr.lang === 'pt') && !availableLangs.includes(tr.lang)) {
        availableLangs.push(tr.lang);
      }
    }

    const displayTitle = activeTr?.title || node.label;
    const displayScript = safeLang === 'es' ? node.alexa_script : activeTr?.alexa_script || node.alexa_script;
    const displaySummary = safeLang === 'es' ? node.summary : activeTr?.summary || node.summary;
    const audioStatus = safeLang === 'es' ? node.audio_status : activeTr?.audio_status || 'pending';
    const audioKey = safeLang === 'es' ? node.audio_r2_key : activeTr?.audio_r2_key || null;
    const audioDuration = safeLang === 'es' ? node.audio_duration_sec : activeTr?.audio_duration_sec || null;

    const imgUrl = resolveNodeImageUrl(node);
    const wikidataUrl = resolveWikidataUrl(node);
    const audioUrl = audioStatus === 'ready' ? resolveAudioUrl(audioKey) : null;
    const hasReadyAudio = Boolean(audioStatus === 'ready' && audioUrl);

    const puzzles = (puzzlesRes.results || []).map((p) => ({
      slug: p.puzzle_slug,
      titulo: p.puzzle_titulo || p.puzzle_slug.replace(/-/g, ' ')
    }));
    const primaryPuzzle = puzzles[0] || null;
    const albumTitle = primaryPuzzle ? primaryPuzzle.titulo : t.albumFallback;

    const neighbors = (linksRes.results || []).map((e) => {
      const isOut = e.source_id === node.id;
      return {
        slug: isOut ? e.target_slug : e.source_slug,
        label: isOut ? e.target_label : e.source_label,
        verbo: SUB_ARISTA_VERBOS[e.sub_arista] || e.relation_label || e.relation_type,
        fuente: e.fuente || ''
      };
    });

    const enriched = safeJsonParse(node.enriched_data, null);
    const aliases = safeJsonParse(node.alias_json, []);
    const ecoLinks = safeJsonParse(node.ecosystem_links_json, []);
    const subtipoEntry = SUBTIPO_LABELS[String(node.subtipo_entidad || node.type || '').toLowerCase()];
    const subtipoLabel = subtipoEntry ? subtipoEntry[safeLang] || subtipoEntry.es : 'Entity';
    const chronology = formatChronology(node.year_start, node.year_end, safeLang);
    const territory = [node.city_name, node.region].filter(Boolean).join(' · ') || t.noPlace;

    const canonicalUrl = `${ATLAS_HOST}${t.prefix}/entidad/${encodeURIComponent(node.slug)}`;
    const metaDesc = (displayScript || displaySummary || `${displayTitle} · The Great Puzzle Project`).slice(0, 160);
    const graphExploreUrl = primaryPuzzle
      ? `${ATLAS_HOST}/puzzles/${encodeURIComponent(primaryPuzzle.slug)}?nodo=${encodeURIComponent(node.slug)}`
      : `${ATLAS_HOST}/puzzles/`;

    const hreflangLinks = availableLangs
      .map((l) => {
        const pfx = l === 'es' ? '' : `/${l}`;
        return `<link rel="alternate" hreflang="${l}" href="${ATLAS_HOST}${pfx}/entidad/${encodeURIComponent(node.slug)}" />`;
      })
      .concat(`<link rel="alternate" hreflang="x-default" href="${ATLAS_HOST}/entidad/${encodeURIComponent(node.slug)}" />`)
      .join('\n');

    const langSwitcherHtml =
      availableLangs.length > 1
        ? `<nav class="lang-sw" aria-label="Idioma">${availableLangs
            .map((l) => {
              const pfx = l === 'es' ? '' : `/${l}`;
              return `<a href="${pfx}/entidad/${encodeURIComponent(node.slug)}" class="${l === safeLang ? 'active' : ''}">${l}</a>`;
            })
            .join('')}</nav>`
        : '';

    // JSON-LD (Schema.org + sameAs + SpeakableSpecification + AudioObject condicional)
    const entityLd = {
      '@type': resolveSchemaType(node),
      '@id': `${canonicalUrl}#entity`,
      name: displayTitle,
      description: displayScript || displaySummary || metaDesc,
      url: canonicalUrl
    };
    if (imgUrl) entityLd.image = imgUrl;
    if (wikidataUrl) entityLd.sameAs = [wikidataUrl];
    if (Array.isArray(aliases) && aliases.length > 0) entityLd.alternateName = aliases;

    const webPageLd = {
      '@type': 'WebPage',
      '@id': `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name: `${displayTitle} · The Great Puzzle Project`,
      inLanguage: t.inLanguage,
      about: { '@id': `${canonicalUrl}#entity` },
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['h1', '.script-box']
      }
    };

    const graphNodes = [entityLd, webPageLd];
    if (hasReadyAudio) {
      const audioLd = {
        '@type': 'AudioObject',
        '@id': `${canonicalUrl}#audio`,
        name: `${t.audioCapPrefix}: ${displayTitle}`,
        description: displayScript || metaDesc,
        contentUrl: audioUrl,
        encodingFormat: 'audio/mpeg',
        inLanguage: t.inLanguage,
        publisher: {
          '@type': 'Organization',
          name: 'The Great Puzzle Project',
          url: 'https://thegreatpuzzleproject.com'
        }
      };
      if (Number.isFinite(audioDuration) && audioDuration > 0) {
        audioLd.duration = `PT${Math.round(audioDuration)}S`;
      }
      entityLd.associatedMedia = { '@id': `${canonicalUrl}#audio` };
      graphNodes.push(audioLd);
    }

    const jsonLdPayload = {
      '@context': 'https://schema.org',
      '@graph': graphNodes
    };

    const audioBlockHtml = hasReadyAudio
      ? `
      <div class="audio-bar" id="tgp-audio-box" data-audio-url="${escHtml(audioUrl)}" data-title="${escHtml(displayTitle)}" data-album="${escHtml(albumTitle)}" data-artwork="${escHtml(imgUrl || TGP_LOGO_PNG)}">
        <button type="button" class="play-btn" id="tgp-play-btn" aria-label="Play">▶</button>
        <div class="wave-wrap">
          <div id="tgp-waveform" class="wave-el"></div>
          <audio id="tgp-audio-el" class="native-fallback" controls preload="metadata" crossorigin="anonymous" src="${escHtml(audioUrl)}"></audio>
          <div class="audio-meta">
            <span>${escHtml(t.audioLabel)}</span>
            <span id="tgp-audio-time">0:00 / ${escHtml(formatDurationClock(audioDuration || 0))}</span>
          </div>
        </div>
        <button type="button" class="rate-btn" id="tgp-rate-btn" aria-label="Playback rate">1x</button>
      </div>`
      : '';

    const audioScriptHtml = hasReadyAudio
      ? `
<script type="module">
const box = document.getElementById('tgp-audio-box');
const audioEl = document.getElementById('tgp-audio-el');
const playBtn = document.getElementById('tgp-play-btn');
const rateBtn = document.getElementById('tgp-rate-btn');
const timeEl = document.getElementById('tgp-audio-time');
const waveEl = document.getElementById('tgp-waveform');
const fmt = (s) => { const n = Math.max(0, Math.floor(s || 0)); return Math.floor(n/60) + ':' + String(n%60).padStart(2,'0'); };

function bindMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const art = box.dataset.artwork;
  const artwork = [];
  if (art) artwork.push({ src: art, sizes: '512x512' });
  artwork.push({ src: '${TGP_LOGO_PNG}', sizes: '192x192', type: 'image/png' });
  navigator.mediaSession.metadata = new MediaMetadata({
    title: box.dataset.title || 'TGP Entity',
    artist: 'The Great Puzzle Project',
    album: box.dataset.album || '${t.albumFallback}',
    artwork
  });
  navigator.mediaSession.setActionHandler('play', () => audioEl.play());
  navigator.mediaSession.setActionHandler('pause', () => audioEl.pause());
  navigator.mediaSession.setActionHandler('seekbackward', () => { audioEl.currentTime = Math.max(0, audioEl.currentTime - 10); });
  navigator.mediaSession.setActionHandler('seekforward', () => { audioEl.currentTime = Math.min(audioEl.duration || 0, audioEl.currentTime + 10); });
}

let rate = 1;
rateBtn.addEventListener('click', () => {
  rate = rate === 1 ? 1.25 : 1;
  audioEl.playbackRate = rate;
  rateBtn.textContent = rate + 'x';
});

audioEl.addEventListener('play', () => { playBtn.textContent = '❚❚'; bindMediaSession(); });
audioEl.addEventListener('pause', () => { playBtn.textContent = '▶'; });
audioEl.addEventListener('timeupdate', () => { timeEl.textContent = fmt(audioEl.currentTime) + ' / ' + fmt(audioEl.duration); });
audioEl.addEventListener('loadedmetadata', () => { timeEl.textContent = '0:00 / ' + fmt(audioEl.duration); });

function enableFallback() {
  waveEl.style.display = 'none';
  audioEl.style.display = 'block';
  playBtn.onclick = () => (audioEl.paused ? audioEl.play() : audioEl.pause());
}

try {
  const { default: WaveSurfer } = await import('https://unpkg.com/wavesurfer.js@7/dist/wavesurfer.esm.js');
  const ws = WaveSurfer.create({
    container: waveEl,
    media: audioEl,
    waveColor: 'rgba(245,245,247,0.28)',
    progressColor: '#8bb4e0',
    cursorColor: '#2997ff',
    barWidth: 2,
    barGap: 2,
    barRadius: 2,
    height: 34
  });
  playBtn.onclick = () => ws.playPause();
  ws.on('error', enableFallback);
} catch {
  enableFallback();
}
</script>`
      : '';

    const datosDuros = enriched?.datos_duros && typeof enriched.datos_duros === 'object' ? Object.entries(enriched.datos_duros) : [];
    const dossierHtml =
      datosDuros.length > 0 || (Array.isArray(aliases) && aliases.length > 0) || (Array.isArray(ecoLinks) && ecoLinks.length > 0) || enriched?.extracto_wiki_es
        ? `
        <details class="dossier">
          <summary>${escHtml(t.dossierBtn)}</summary>
          <div class="dossier-body">
            ${enriched?.extracto_wiki_es ? `<p style="margin:0">${escHtml(enriched.extracto_wiki_es)}</p>` : ''}
            ${aliases.length ? `<div><strong>${escHtml(t.akaLabel)}:</strong> ${escHtml(aliases.join(', '))}</div>` : ''}
            ${datosDuros
              .map(
                ([k, v]) =>
                  `<div><strong>${escHtml(k)}:</strong> ${escHtml(Array.isArray(v) ? v.join(', ') : String(v))}</div>`
              )
              .join('')}
            ${ecoLinks
              .filter((l) => l?.url)
              .map((l) => `<div><a href="${escHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escHtml(l.titulo || l.url)} ↗</a></div>`)
              .join('')}
          </div>
        </details>`
        : '';

    const neighborsHtml =
      neighbors.length > 0
        ? `
        <section class="neighbors" aria-label="${escHtml(t.connectionsTitle)}">
          <h2>${escHtml(t.connectionsTitle)} (${neighbors.length})</h2>
          <div class="n-grid">
            ${neighbors
              .map(
                (nb) => `
              <a class="n-card" href="${t.prefix}/entidad/${encodeURIComponent(nb.slug)}">
                <div class="n-rel">${escHtml(nb.verbo)}</div>
                <div class="n-name">${escHtml(nb.label)}</div>
                ${nb.fuente ? `<div class="n-src">${escHtml(t.sourcePrefix)}: ${escHtml(nb.fuente)}</div>` : ''}
              </a>`
              )
              .join('')}
          </div>
        </section>`
        : '';

    const html = `<!doctype html>
<html lang="${t.htmlLang}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escHtml(displayTitle)} · The Great Puzzle Project</title>
<meta name="description" content="${escHtml(metaDesc)}" />
<link rel="canonical" href="${escHtml(canonicalUrl)}" />
${hreflangLinks}
<meta property="og:type" content="${resolveSchemaType(node) === 'Person' ? 'profile' : 'article'}" />
<meta property="og:site_name" content="The Great Puzzle Project" />
<meta property="og:title" content="${escHtml(displayTitle)} · ${escHtml(t.ogSuffix)}" />
<meta property="og:description" content="${escHtml(metaDesc)}" />
<meta property="og:url" content="${escHtml(canonicalUrl)}" />
${imgUrl ? `<meta property="og:image" content="${escHtml(imgUrl)}" />` : `<meta property="og:image" content="${TGP_LOGO_PNG}" />`}
<meta name="twitter:card" content="summary_large_image" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Gloock&family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>${INLINE_CSS}</style>
<script type="application/ld+json">${safeJsonLd(jsonLdPayload)}</script>
</head>
<body>
<div class="wrap">
  <header class="topbar">
    <a class="brand" href="https://thegreatpuzzleproject.com">
      <img src="${TGP_LOGO_PNG}" alt="Logo The Great Puzzle Project" width="28" height="28" />
      <span>The Great Puzzle Project</span>
    </a>
    <div class="top-right">
      ${langSwitcherHtml}
      <a class="top-link" href="https://thegreatpuzzleproject.com">${t.topLinkLabel}</a>
    </div>
  </header>

  <main class="card">
    <div class="media-col">
      <div class="portrait">
        ${
          imgUrl
            ? `<img src="${escHtml(imgUrl)}" alt="${escHtml(displayTitle)}" loading="eager" decoding="async" />`
            : `<span class="monogram">${escHtml(String(displayTitle || 'TG').slice(0, 2).toUpperCase())}</span>`
        }
      </div>
      ${
        node.img_autor || node.img_licencia
          ? `<div class="credit">${escHtml([node.img_autor, node.img_licencia].filter(Boolean).join(' · '))}</div>`
          : `<div class="credit">${escHtml(t.creditFallback)}</div>`
      }
    </div>

    <div>
      <div class="eyebrow">
        <span>${escHtml(subtipoLabel)}</span>
        ${node.epoch ? `<span>· ${escHtml(node.epoch)}</span>` : ''}
        ${
          wikidataUrl
            ? `<a class="pill-wd" href="${escHtml(wikidataUrl)}" target="_blank" rel="noopener noreferrer">Wikidata ${escHtml(node.wikidata_qid || '↗')}</a>`
            : ''
        }
      </div>

      <h1>${escHtml(displayTitle)}</h1>

      ${displayScript ? `<div class="script-box">${escHtml(displayScript)}</div>` : ''}
      ${displaySummary ? `<p class="summary">${escHtml(displaySummary)}</p>` : ''}

      ${audioBlockHtml}

      <div class="meta-grid">
        <div class="meta-cell"><div class="meta-k">${escHtml(t.epochLabel)}</div><div class="meta-v">${escHtml(node.epoch || t.noEpoch)}</div></div>
        <div class="meta-cell"><div class="meta-k">${escHtml(t.chronoLabel)}</div><div class="meta-v">${escHtml(chronology)}</div></div>
        <div class="meta-cell"><div class="meta-k">${escHtml(t.territoryLabel)}</div><div class="meta-v">${escHtml(territory)}</div></div>
      </div>

      ${
        puzzles.length > 0
          ? `<div class="pills">${puzzles
              .map((p) => `<a class="pill-hub" href="${ATLAS_HOST}/puzzles/${encodeURIComponent(p.slug)}">${escHtml(p.titulo)}</a>`)
              .join('')}</div>`
          : ''
      }

      <div class="actions">
        <a class="cta-graph" href="${escHtml(graphExploreUrl)}">${escHtml(t.exploreGraph)}</a>
      </div>

      ${dossierHtml}
    </div>
  </main>

  ${neighborsHtml}

  <footer class="foot">
    <span>${escHtml(t.footerLeft)}</span>
    <a href="${ATLAS_HOST}/puzzles/">${escHtml(t.footerRight)}</a>
  </footer>
</div>
${audioScriptHtml}
</body>
</html>`;

    const reqUrl = new URL(request.url);
    const noCache = reqUrl.searchParams.get('nocache') === '1';

    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': noCache
          ? 'no-store'
          : 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'
      }
    });
  } catch (err) {
    return new Response(`Error interno: ${err?.message || 'D1 error'}`, { status: 500 });
  }
}
