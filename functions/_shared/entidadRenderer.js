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
const TGP_LOGO_PNG = 'https://atlas.thegreatpuzzleproject.com/favicon-puzzle.png';

const I18N = {
  es: {
    prefix: '',
    htmlLang: 'es',
    inLanguage: 'es',
    backToAtlas: '← Volver al Atlas',
    topLinkLabel: 'thegreatpuzzleproject.com ↗',
    notFoundTitle: 'Entidad no encontrada',
    notFoundBody: 'No encontramos una entidad publicada con el identificador',
    exploreAtlas: 'Explorar Salas del Atlas →',
    exploreGraph: 'Explorar en la sala del Atlas →',
    connectionsTitle: 'Conexiones verificadas',
    outgoingTitle: 'Relaciones salientes',
    outgoingSub: 'Vínculos, obras y proyecciones que parten desde esta ficha',
    incomingTitle: 'Relaciones entrantes',
    incomingSub: 'Influencias, derivaciones y antecedentes que convergen en esta ficha',
    audioLabel: 'Cápsula de voz · TGP',
    audioCapPrefix: 'Cápsula de audio',
    epochLabel: 'Época',
    chronoLabel: 'Cronología',
    territoryLabel: 'Territorio',
    puzzlesLabel: 'Puzzles:',
    noDates: 'Sin fechas cerradas',
    noPlace: 'Sin localizar',
    noEpoch: 'No especificada',
    sourcePrefix: 'Fuente',
    dossierOpen: 'Desplegar expediente biográfico',
    dossierClose: 'Contraer expediente biográfico',
    recordsWord: 'registros',
    extRefsTitle: 'Archivos y referencias externas',
    akaLabel: 'También conocido como',
    creditFallback: 'Archivo visual · The Great Puzzle Project',
    footerLeft: 'Índice Evergreen de Entidades · The Great Puzzle Project',
    footerRight: 'Atlas de Salas ↗',
    albumFallback: 'Índice Evergreen TGP',
    ogSuffix: 'Índice Evergreen TGP'
  },
  en: {
    prefix: '/en',
    htmlLang: 'en',
    inLanguage: 'en',
    backToAtlas: '← Back to Atlas',
    topLinkLabel: 'thegreatpuzzleproject.com ↗',
    notFoundTitle: 'Entity not found',
    notFoundBody: 'We could not find a published entity with identifier',
    exploreAtlas: 'Explore Atlas Rooms →',
    exploreGraph: 'Open in Atlas room →',
    connectionsTitle: 'Verified connections',
    outgoingTitle: 'Outgoing relations',
    outgoingSub: 'Links, works, and projections originating from this entity',
    incomingTitle: 'Incoming relations',
    incomingSub: 'Influences, derivations, and antecedents converging on this entity',
    audioLabel: 'Voice capsule · TGP',
    audioCapPrefix: 'Audio capsule',
    epochLabel: 'Era',
    chronoLabel: 'Chronology',
    territoryLabel: 'Territory',
    puzzlesLabel: 'Puzzles:',
    noDates: 'Undated',
    noPlace: 'Unlocated',
    noEpoch: 'Not specified',
    sourcePrefix: 'Source',
    dossierOpen: 'Expand biographical dossier',
    dossierClose: 'Collapse biographical dossier',
    recordsWord: 'records',
    extRefsTitle: 'Archives and external references',
    akaLabel: 'Also known as',
    creditFallback: 'Visual archive · The Great Puzzle Project',
    footerLeft: 'Evergreen Entity Index · The Great Puzzle Project',
    footerRight: 'Atlas Rooms ↗',
    albumFallback: 'TGP Evergreen Index',
    ogSuffix: 'TGP Evergreen Index'
  },
  pt: {
    prefix: '/pt',
    htmlLang: 'pt-BR',
    inLanguage: 'pt',
    backToAtlas: '← Voltar ao Atlas',
    topLinkLabel: 'thegreatpuzzleproject.com ↗',
    notFoundTitle: 'Entidade não encontrada',
    notFoundBody: 'Não encontramos uma entidade publicada com o identificador',
    exploreAtlas: 'Explorar Salas do Atlas →',
    exploreGraph: 'Abrir na sala do Atlas →',
    connectionsTitle: 'Conexões verificadas',
    outgoingTitle: 'Relações de saída',
    outgoingSub: 'Vínculos, obras e projeções que partem desta ficha',
    incomingTitle: 'Relações de entrada',
    incomingSub: 'Influências, derivações e antecedentes que convergem para esta ficha',
    audioLabel: 'Cápsula de voz · TGP',
    audioCapPrefix: 'Cápsula de áudio',
    epochLabel: 'Época',
    chronoLabel: 'Cronologia',
    territoryLabel: 'Território',
    puzzlesLabel: 'Puzzles:',
    noDates: 'Sem datas fechadas',
    noPlace: 'Sem localização',
    noEpoch: 'Não especificada',
    sourcePrefix: 'Fonte',
    dossierOpen: 'Expandir dossiê biográfico',
    dossierClose: 'Recolher dossiê biográfico',
    recordsWord: 'registros',
    extRefsTitle: 'Arquivos e referências externas',
    akaLabel: 'Também conhecido como',
    creditFallback: 'Arquivo visual · The Great Puzzle Project',
    footerLeft: 'Índice Evergreen de Entidades · The Great Puzzle Project',
    footerRight: 'Atlas de Salas ↗',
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

function resolveSchemaType(node, metaObj = null) {
  const sem = String(metaObj?.subtipo_sem || '').toLowerCase();
  const key = String(node.subtipo_entidad || node.type || '').toLowerCase();
  const hay = `${node.label || ''} ${node.summary || ''} ${node.topics_json || ''}`.toLowerCase();
  if (
    sem === 'artefacto' ||
    node.soporte_evidencia === 'pieza_de_museo' ||
    /\b(artefactos?|dagas?|hachas?|puntas?|brazaletes?|cuentas?|estelas?|colgantes?|estatuas?|vasijas?|monedas?)\b/i.test(node.label || '')
  ) {
    return 'VisualArtwork';
  }
  if (key === 'persona' || key === 'autor' || sem === 'persona') return 'Person';
  if (key === 'lugar' || sem === 'yacimiento') return 'Place';
  if (key === 'obra' || sem === 'texto_fuente') {
    if (/tango|canción|cancion|composición|composicion|milonga|valsa|música|musica|nonino|cumparsita/.test(hay)) {
      return 'MusicComposition';
    }
    return 'CreativeWork';
  }
  if (key === 'hecho' || key === 'acontecimiento' || sem === 'hecho') return 'Event';
  if (key === 'institucion' || sem === 'institucion') return 'Organization';
  if (key === 'concepto_simbolo' || key === 'concepto' || key === 'periodo' || sem === 'concepto') {
    return 'DefinedTerm';
  }
  return 'DefinedTerm';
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

const EXT_LINK_LABELS = {
  wikipedia_es: 'Wikipedia (ES)',
  wikipedia_en: 'Wikipedia (EN)',
  wikipedia_pt: 'Wikipedia (PT)',
  wikidata: 'Wikidata',
  sitio_oficial: 'Sitio oficial',
  official_website: 'Sitio oficial',
  commons: 'Wikimedia Commons',
  wikimedia_commons: 'Wikimedia Commons',
  loc: 'Library of Congress',
  library_of_congress: 'Library of Congress',
  bnf: 'BnF (Francia)',
  discogs: 'Discogs',
  spotify: 'Spotify',
  viaf: 'VIAF',
  musicbrainz: 'MusicBrainz',
  imdb: 'IMDb'
};

function formatDossierKey(k) {
  return String(k || '')
    .replace(/_/g, ' ')
    .replace(/\bfecha\s+/i, '')
    .trim();
}

function extractExternalLinks(enriched, ecoLinks, wikidataUrl) {
  const out = [];
  const seen = new Set();
  const push = (label, url) => {
    const cleanUrl = String(url || '').trim();
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl) || seen.has(cleanUrl)) return;
    seen.add(cleanUrl);
    out.push({ label: String(label || cleanUrl).trim(), url: cleanUrl });
  };

  const rawExt = enriched?.enlaces_externos;
  if (Array.isArray(rawExt)) {
    for (const item of rawExt) {
      if (item && typeof item === 'object' && item.url) {
        push(item.label || item.titulo || item.name || item.url, item.url);
      }
    }
  } else if (rawExt && typeof rawExt === 'object') {
    for (const [k, v] of Object.entries(rawExt)) {
      if (typeof v === 'string' && v.trim()) {
        const pretty = EXT_LINK_LABELS[k.toLowerCase()] || k.replace(/_/g, ' ');
        push(pretty, v);
      } else if (v && typeof v === 'object' && v.url) {
        push(v.label || v.titulo || EXT_LINK_LABELS[k.toLowerCase()] || k, v.url);
      }
    }
  }

  if (wikidataUrl) push('Wikidata', wikidataUrl);

  if (Array.isArray(ecoLinks)) {
    for (const l of ecoLinks) {
      if (l?.url) push(l.titulo || l.label || l.url, l.url);
    }
  }
  return out;
}

const INLINE_CSS = `
:root{
  --bg:#1b1c20;
  --surface:#24262c;
  --surface-stage:#202227;
  --surface-hover:#2a2d35;
  --border:rgba(255,255,255,.10);
  --border-strong:rgba(255,255,255,.17);
  --ink:#e6e4de;
  --ink-soft:rgba(230,228,222,.82);
  --muted:#9fa4ae;
  --muted-dim:#828894;
  --amber:#8bb4e0;
  --amber-soft:rgba(139,180,224,.14);
  --amber-border:rgba(139,180,224,.38);
  --blue:#8bb4e0;
  --blue-hover:#a8c7fa;
  --blue-soft:rgba(139,180,224,.14);
  --blue-border:rgba(139,180,224,.38);
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;line-height:1.58}
a{color:inherit;text-decoration:none}
.wrap{max-width:1480px;margin:0 auto;padding:24px 20px 72px}

/* 3-Column Post Layout on Desktop (>=1280px) */
.post-grid{display:grid;grid-template-columns:220px minmax(0,1fr) 240px;gap:22px;align-items:start}
.post-grid.no-left{grid-template-columns:minmax(0,1fr) 240px}
.post-grid.no-right{grid-template-columns:220px minmax(0,1fr)}
.post-grid.no-left.no-right{grid-template-columns:minmax(0,1fr)}
.rail-left{grid-column:1}
.post-center{grid-column:2;min-width:0}
.rail-right{grid-column:3}
.post-grid.no-left .post-center{grid-column:1}
.post-grid.no-left .rail-right{grid-column:2}
.rail-col{position:sticky;top:24px;display:flex;flex-direction:column;gap:12px;opacity:.46;transition:opacity .35s ease .22s}
.rail-col:hover,.rail-col:focus-within{opacity:1;transition-delay:0s}
.rail-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px;border-bottom:1px solid var(--border)}
.rail-title{font-family:'Inter',system-ui,sans-serif;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.15em;color:var(--blue)}
.rail-nav{display:inline-flex;gap:4px}
.rail-btn{width:22px;height:22px;border-radius:50%;border:1px solid var(--border-strong);background:var(--surface);color:var(--ink);font-size:12px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .15s,border-color .15s}
.rail-btn:hover{background:var(--surface-hover);border-color:var(--blue-border)}
.rail-stage{transition:opacity .32s ease}
.rail-stage.fading{opacity:0}
.rail-stack{display:flex;flex-direction:column;gap:10px}
.rail-mini{display:flex;flex-direction:column;gap:4px;padding:12px 13px;border-radius:14px;background:var(--surface);border:1px solid var(--border);transition:border-color .2s,background .2s,transform .2s}
.rail-mini:hover{border-color:var(--blue-border);background:var(--surface-hover);transform:translateY(-1px)}
.rail-mini-k{font-family:'Inter',system-ui,sans-serif;font-size:9.5px;font-weight:600;text-transform:uppercase;letter-spacing:.12em;color:var(--blue)}
.rail-mini-t{font-family:'Gloock',Georgia,serif;font-size:15.5px;line-height:1.22;color:var(--ink)}
.rail-mini-m{font-family:'Inter',system-ui,sans-serif;font-size:10.5px;color:var(--muted)}
.rail-bio{display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--border);border-radius:16px;overflow:hidden;transition:border-color .2s,background .2s}
.rail-bio:hover{border-color:var(--blue-border);background:var(--surface-hover)}
.rail-bio-img{height:150px;background:var(--surface-stage);overflow:hidden;display:flex;align-items:center;justify-content:center}
.rail-bio-img img{width:100%;height:100%;object-fit:cover;object-position:50% 20%}
.rail-bio-body{padding:12px 14px;display:flex;flex-direction:column;gap:5px}
.rail-bio-note{font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:12px;line-height:1.45;color:var(--ink-soft);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:0}
.rail-hint{font-family:'Inter',system-ui,sans-serif;font-size:10px;color:var(--muted-dim);text-align:center}

.topbar{display:flex;align-items:center;justify-content:space-between;gap:14px;padding-bottom:18px;margin-bottom:28px;border-bottom:1px solid var(--border)}
.top-left{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.back-btn{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;border:1px solid var(--border-strong);background:var(--surface);color:var(--ink);font-family:'Inter',system-ui,sans-serif;font-size:12px;font-weight:500;transition:background .2s,border-color .2s}
.back-btn:hover{background:var(--surface-hover);border-color:var(--amber-border);color:#fff}
.brand{display:flex;align-items:center;gap:8px;color:var(--muted);font-family:'Inter',system-ui,sans-serif;font-size:11.5px;font-weight:500;letter-spacing:.08em;text-transform:uppercase}
.brand img{width:22px;height:22px;border-radius:5px;object-fit:contain;border:1px solid var(--border);background:var(--surface-stage)}
.brand:hover{color:var(--ink)}
.top-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.lang-sw{display:inline-flex;gap:4px}
.lang-sw a{font-family:'Inter',system-ui,sans-serif;font-size:10.5px;font-weight:600;padding:4px 9px;border-radius:999px;border:1px solid var(--border);color:var(--muted);text-transform:uppercase;transition:border-color .2s,color .2s}
.lang-sw a.active{border-color:var(--amber-border);background:var(--amber-soft);color:var(--amber)}
.top-link{font-family:'Inter',system-ui,sans-serif;font-size:11.5px;font-weight:500;color:var(--muted);padding:6px 12px;border-radius:999px;border:1px solid var(--border);background:transparent;transition:border-color .2s,color .2s}
.top-link:hover{border-color:var(--border-strong);color:var(--ink)}

/* Adaptive Hero Material You Graphite Card */
.card{display:grid;grid-template-columns:50% 50%;background:var(--surface);border:1px solid var(--border);border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.42);transition:grid-template-columns .25s ease}
.card.orient-portrait{grid-template-columns:48% 52%}
.card.orient-landscape{grid-template-columns:58% 42%}
.card.orient-square{grid-template-columns:50% 50%}
.media-col{background:var(--surface-stage);border-right:1px solid var(--border);padding:22px 22px 18px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;min-width:0}
.portrait-stage{flex:1;display:flex;align-items:center;justify-content:center;min-height:0}
.portrait{position:relative;width:100%;height:100%;min-height:500px;max-height:680px;aspect-ratio:3/4;border-radius:16px;overflow:hidden;border:1px solid rgba(255,255,255,.08);background:#1b1c20;display:flex;align-items:center;justify-content:center;box-shadow:0 16px 36px rgba(0,0,0,.35)}
.card.orient-landscape .portrait{aspect-ratio:4/3;height:auto;min-height:360px;max-height:500px}
.card.orient-square .portrait{aspect-ratio:1/1;height:auto;min-height:420px;max-height:560px}
.portrait img{width:100%;height:100%;object-fit:cover;object-position:50% 14%;display:block;transition:opacity .38s ease}
.portrait img.fading{opacity:.18}
.portrait::after{content:'';position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .35s ease}
.portrait[data-tone="bw"]::after{opacity:1;background:radial-gradient(ellipse at 50% 45%,transparent 56%,rgba(10,11,14,.46) 100%)}
.portrait[data-tone="sepia"]::after{opacity:1;background:radial-gradient(ellipse at 50% 45%,transparent 56%,rgba(48,32,16,.46) 100%)}
.monogram{font-family:'Gloock',Georgia,serif;font-size:62px;color:rgba(255,255,255,.14);letter-spacing:.04em}
.credit{font-family:'Inter',system-ui,sans-serif;font-size:11px;color:var(--muted-dim);line-height:1.4}

/* Compact Horizontal Filmstrip + Dual Mode under Hero Portrait */
.hero-pass{position:absolute;top:50%;transform:translateY(-50%);z-index:4;width:30px;height:30px;border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(27,28,32,.72);color:#fff;font-size:16px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;opacity:0;transition:opacity .2s,background .2s;backdrop-filter:blur(6px)}
.portrait:hover .hero-pass{opacity:1}
.hero-pass:hover{background:rgba(27,28,32,.92);border-color:var(--blue)}
.hero-pass.prev{left:10px}
.hero-pass.next{right:10px}
.hero-reset{position:absolute;top:10px;right:10px;z-index:4;padding:4px 9px;border-radius:999px;border:1px solid rgba(255,255,255,.22);background:rgba(27,28,32,.78);color:#e6e4de;font-family:'Inter',system-ui,sans-serif;font-size:10px;cursor:pointer;display:none;backdrop-filter:blur(6px)}
.hero-reset.show{display:inline-flex;align-items:center;gap:4px}
.gal-strip-wrap{display:flex;flex-direction:column;gap:7px;padding-top:6px;border-top:1px solid var(--border)}
.gal-strip-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-family:'Inter',system-ui,sans-serif;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.12em;color:var(--muted)}
.gal-mode-row{display:inline-flex;align-items:center;gap:4px}
.gal-mode-btn{padding:3px 8px;border-radius:999px;border:1px solid var(--border-strong);background:var(--surface);color:var(--muted);font-family:'Inter',system-ui,sans-serif;font-size:9.5px;font-weight:600;cursor:pointer;transition:background .15s,color .15s,border-color .15s}
.gal-mode-btn.active,.gal-mode-btn:hover{border-color:var(--blue-border);background:var(--blue-soft);color:var(--blue-hover)}
.gal-strip-nav{display:inline-flex;gap:4px}
.gal-strip-btn{width:22px;height:22px;border-radius:50%;border:1px solid var(--border-strong);background:var(--surface);color:var(--ink);font-size:12px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .15s,border-color .15s}
.gal-strip-btn:hover{background:var(--surface-hover);border-color:var(--blue-border)}
.gal-strip{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;scroll-behavior:smooth;padding:2px 0;scrollbar-width:none}
.gal-strip::-webkit-scrollbar{display:none}
.gal-thumb{flex:0 0 64px;height:48px;border-radius:9px;overflow:hidden;border:1px solid var(--border-strong);background:#1b1c20;padding:0;cursor:pointer;scroll-snap-align:start;transition:border-color .2s,transform .2s}
.gal-thumb:hover,.gal-thumb.active{border-color:var(--blue);transform:translateY(-1px)}
.gal-thumb img{width:100%;height:100%;object-fit:cover;display:block}

.info-col{padding:38px 44px 36px;display:flex;flex-direction:column}
.eyebrow-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.eyebrow{display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px;font-family:'Inter',system-ui,sans-serif;font-size:11px;font-weight:500;text-transform:uppercase;letter-spacing:.15em;color:var(--muted)}
.eyebrow-dot{width:6px;height:6px;border-radius:50%;background:var(--amber);flex-shrink:0}
.pill-wd{display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:999px;border:1px solid var(--border-strong);background:rgba(255,255,255,.025);color:rgba(242,243,245,.74);font-family:'Inter',system-ui,sans-serif;font-size:10.5px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;transition:border-color .2s,color .2s,background .2s}
.pill-wd:hover{border-color:var(--amber-border);background:var(--amber-soft);color:#fff}

h1{font-family:'Gloock',Georgia,serif;font-weight:400;font-size:clamp(34px,4.2vw,48px);line-height:1.06;letter-spacing:-.01em;margin:0 0 14px;color:#FFFFFF}
.dek{margin:0 0 22px;font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:16px;font-weight:400;line-height:1.58;color:var(--ink-soft)}
.script-box{border-left:2px solid var(--amber);padding:2px 0 2px 15px;margin:0 0 22px;font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:15.5px;line-height:1.6;color:rgba(242,243,245,.86)}

/* Sober Graphite Audio Bar (Conditional) */
.audio-bar{display:flex;align-items:center;gap:12px;background:var(--surface-stage);border:1px solid var(--border-strong);border-radius:14px;padding:11px 14px;margin:0 0 22px}
.play-btn{width:38px;height:38px;border-radius:50%;border:0;background:var(--amber);color:#11161f;font-weight:700;font-size:14px;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:opacity .2s}
.play-btn:hover{opacity:.88}
.wave-wrap{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.wave-el{width:100%;min-height:32px}
.audio-meta{display:flex;align-items:center;justify-content:space-between;font-family:'Inter',system-ui,sans-serif;font-size:11px;color:var(--muted)}
.rate-btn{background:rgba(255,255,255,.05);border:1px solid var(--border);color:var(--ink);border-radius:8px;padding:4px 8px;font-family:'Inter',system-ui,sans-serif;font-size:11px;font-weight:600;cursor:pointer;flex-shrink:0}
.native-fallback{width:100%;height:34px;filter:invert(.9) hue-rotate(180deg);display:none}

.rule{border:0;border-top:1px solid var(--border);margin:20px 0}

/* Clean Borderless Metadata Grid */
.meta-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 24px}
.meta-k{font-family:'Inter',system-ui,sans-serif;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.14em;color:var(--muted-dim);margin-bottom:5px}
.meta-v{font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:14.5px;font-weight:500;color:var(--ink);line-height:1.4}

/* Puzzles Row */
.puzzles-row{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.puzzles-label{font-family:'Inter',system-ui,sans-serif;font-size:10.5px;font-weight:600;text-transform:uppercase;letter-spacing:.14em;color:var(--muted-dim)}
.pill-hub{display:inline-flex;align-items:center;gap:7px;font-family:'Inter',system-ui,sans-serif;font-size:12.5px;font-weight:500;padding:5px 13px;border-radius:999px;border:1px solid var(--border-strong);background:rgba(255,255,255,.03);color:var(--ink);transition:border-color .2s,background .2s}
.pill-hub:hover{border-color:var(--amber-border);background:var(--amber-soft);color:#fff}
.pill-hub-dot{width:5px;height:5px;border-radius:50%;background:var(--amber);flex-shrink:0}

/* Collapsible Biographical Dossier */
details.dossier{margin-top:2px}
details.dossier summary{cursor:pointer;display:inline-flex;align-items:center;gap:9px;font-family:'Inter',system-ui,sans-serif;font-size:11.5px;font-weight:600;text-transform:uppercase;letter-spacing:.15em;color:var(--blue);list-style:none;padding:4px 0;user-select:none;transition:color .2s}
details.dossier summary:hover{color:var(--blue-hover)}
details.dossier summary::-webkit-details-marker{display:none}
.dossier-count{color:var(--muted);font-weight:500;letter-spacing:.08em}
.dossier-chev{font-size:12px;transition:transform .2s;display:inline-block}
details.dossier[open] .dossier-chev{transform:rotate(180deg)}
details.dossier .lbl-open{display:inline}
details.dossier .lbl-close{display:none}
details.dossier[open] .lbl-open{display:none}
details.dossier[open] .lbl-close{display:inline}

.dossier-body{margin-top:18px;display:flex;flex-direction:column;gap:18px}
.wiki-quote{border-left:2px solid var(--amber);padding:2px 0 2px 14px;margin:0;font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:14.5px;line-height:1.62;color:rgba(242,243,245,.86)}
.dossier-grid{background:var(--surface-stage);border:1px solid var(--border);border-radius:16px;padding:18px 22px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 24px}
.d-item-k{font-family:'Inter',system-ui,sans-serif;font-size:9.5px;font-weight:600;text-transform:uppercase;letter-spacing:.14em;color:var(--muted-dim);margin-bottom:4px}
.d-item-v{font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:13.5px;color:var(--ink);line-height:1.45}
.ext-refs-title{font-family:'Inter',system-ui,sans-serif;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.14em;color:var(--muted-dim);margin-bottom:10px}
.ext-chips{display:flex;flex-wrap:wrap;gap:8px}
.ext-chip{display:inline-flex;align-items:center;gap:5px;padding:6px 13px;border-radius:999px;border:1px solid var(--border-strong);background:var(--surface-stage);font-family:'Inter',system-ui,sans-serif;font-size:12px;font-weight:500;color:rgba(242,243,245,.82);transition:border-color .2s,background .2s,color .2s}
.ext-chip:hover{border-color:var(--amber-border);background:var(--surface-hover);color:#fff}

/* Horizontal Sliding Triptych Relations */
.rel-section{margin-top:34px;padding-top:26px;border-top:1px solid var(--border)}
.rel-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:20px}
.rel-title{margin:0 0 4px;font-family:'Inter',system-ui,sans-serif;font-size:12.5px;font-weight:600;text-transform:uppercase;letter-spacing:.16em}
.rel-title.out{color:var(--amber)}
.rel-title.in{color:var(--blue)}
.rel-sub{margin:0;font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:13.5px;color:var(--muted)}
.rel-nav{display:inline-flex;align-items:center;gap:8px;flex-shrink:0}
.rel-btn{width:36px;height:36px;border-radius:50%;border:1px solid var(--border-strong);background:var(--surface);color:rgba(242,243,245,.82);font-size:16px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .2s,border-color .2s,color .2s}
.rel-btn:hover{background:var(--surface-hover);border-color:rgba(255,255,255,.28);color:#fff}

.rel-track{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;padding-bottom:6px;transition:opacity .35s ease}
.rel-track.fading{opacity:0}
.rel-card{min-width:0;display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--border);border-radius:18px;overflow:hidden;transition:border-color .25s,transform .25s,background .25s}
.rel-card:hover{border-color:var(--border-strong);background:var(--surface-hover);transform:translateY(-2px)}
.rel-media{position:relative;height:236px;background:var(--surface-stage);overflow:hidden;display:flex;align-items:center;justify-content:center}
.rel-media img{width:100%;height:100%;object-fit:cover;object-position:50% 14%;transition:transform .45s ease}
.rel-card:hover .rel-media img{transform:scale(1.03)}
.rel-media::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(27,28,32,0) 68%,rgba(36,38,44,.62) 100%)}
.rel-mono{font-family:'Gloock',Georgia,serif;font-size:40px;color:rgba(255,255,255,.14);letter-spacing:.04em}
.rel-badge{position:absolute;top:12px;left:12px;z-index:2;max-width:calc(100% - 76px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:4px 10px;border-radius:999px;font-family:'Inter',system-ui,sans-serif;font-size:9.5px;font-weight:600;text-transform:uppercase;letter-spacing:.1em;backdrop-filter:blur(8px)}
.rel-badge.out,.rel-badge.in{background:rgba(27,28,32,.84);border:1px solid rgba(255,255,255,.16);color:#e6e4de}
.rel-year{position:absolute;top:12px;right:12px;z-index:2;padding:4px 9px;border-radius:999px;background:rgba(27,28,32,.84);border:1px solid rgba(255,255,255,.16);font-family:'Inter',system-ui,sans-serif;font-size:10px;font-weight:600;color:#e6e4de;backdrop-filter:blur(8px)}

.rel-body{padding:14px 18px 16px;display:flex;flex-direction:column;flex:1}
.rel-type{font-family:'Inter',system-ui,sans-serif;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.13em;color:var(--muted-dim);margin-bottom:6px}
.rel-name{font-family:'Gloock',Georgia,serif;font-weight:400;font-size:22px;line-height:1.15;color:#FFFFFF;margin:0 0 8px}
.rel-note{font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:13px;line-height:1.5;color:var(--ink-soft);margin:0 0 14px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.rel-foot{margin-top:auto;padding-top:11px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:8px;font-family:'Inter',system-ui,sans-serif;font-size:11px;color:var(--muted-dim)}
.rel-src{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

.foot{margin-top:52px;padding-top:20px;border-top:1px solid var(--border);display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-family:'Inter',system-ui,sans-serif;font-size:11.5px;color:var(--muted-dim)}
.foot a:hover{color:var(--ink)}
.gal-sec{margin-top:38px;padding-top:30px;border-top:1px solid var(--border)}
.gal-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px;margin-top:16px}
.gal-item{display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--border);border-radius:14px;overflow:hidden;cursor:pointer;padding:0;text-align:left;color:inherit;transition:border-color .2s,transform .2s}
.gal-item:hover{border-color:var(--amber-border);transform:translateY(-2px)}
.gal-item img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:var(--surface-stage)}
.gal-cap{padding:9px 11px;font-family:'Inter',system-ui,sans-serif;font-size:11px;color:var(--ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gal-lb{position:fixed;inset:0;z-index:999;background:rgba(6,7,9,.88);backdrop-filter:blur(8px);display:none;align-items:center;justify-content:center;padding:20px}
.gal-lb.open{display:flex}
.gal-lb-box{max-width:1060px;width:100%;background:var(--surface);border:1px solid var(--border-strong);border-radius:20px;overflow:hidden}
.gal-lb-stage{background:#1b1c20;display:flex;align-items:center;justify-content:center;padding:16px;position:relative;min-height:420px;height:72vh}
.gal-lb-stage img{max-height:100%;max-width:100%;object-fit:contain;border-radius:8px}
.gal-lb-osd{position:absolute;inset:0;display:none;background:#111316}
.gal-lb-osd.open{display:block}
.gal-lb-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:5;width:40px;height:40px;border-radius:50%;border:1px solid var(--border-strong);background:rgba(27,28,32,.84);color:#fff;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center}
.gal-lb-nav:hover{border-color:var(--blue);background:var(--surface-hover)}
.gal-lb-nav.prev{left:14px}
.gal-lb-nav.next{right:14px}
.gal-lb-bar{padding:14px 18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;border-top:1px solid var(--border);font-family:'Inter',system-ui,sans-serif;font-size:12px;color:var(--muted)}
.gal-lb-actions{display:flex;align-items:center;gap:8px}
.gal-lb-close{position:absolute;top:12px;right:12px;z-index:6;width:34px;height:34px;border-radius:50%;border:1px solid var(--border-strong);background:var(--surface);color:#fff;cursor:pointer}
.txt-list{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.txt-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 13px;border-radius:999px;border:1px solid var(--border-strong);background:var(--surface-stage);font-family:'Inter',system-ui,sans-serif;font-size:11.5px;color:var(--ink)}
.txt-pill:hover{border-color:var(--blue-border);color:var(--blue-hover)}

@media(max-width:1279px){
  .post-grid,.post-grid.no-left,.post-grid.no-right,.post-grid.no-left.no-right{grid-template-columns:1fr}
  .rail-left,.post-center,.rail-right,.post-grid.no-left .post-center,.post-grid.no-left .rail-right{grid-column:auto}
  .rail-col{position:static;opacity:1}
  .rail-stack{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media(max-width:960px){
  .card,.card.orient-portrait,.card.orient-landscape,.card.orient-square{grid-template-columns:1fr}
  .media-col{border-right:0;border-bottom:1px solid var(--border);padding:20px 18px 16px}
  .portrait{min-height:360px;max-height:520px}
  .info-col{padding:26px 24px 28px}
  .rel-track{grid-template-columns:1fr}
  .rail-stack{grid-template-columns:1fr}
}
@media(max-width:640px){
  .meta-grid{grid-template-columns:1fr 1fr}
  .dossier-grid{grid-template-columns:1fr}
}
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
      <p class="dek">${escHtml(t.notFoundBody)} <code>${escHtml(slug)}</code>.</p>
      <a class="back-btn" href="/">${escHtml(t.exploreAtlas)}</a>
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
          summary, epoch, year_start, year_end, decade, region, city_name, lat, lng,
          soporte_evidencia, metadata_json,
          topics_json, alias_json, ecosystem_links_json, enriched_data,
          galeria_json, textos_primarios_json,
          alexa_script, audio_r2_key, audio_duration_sec, audio_status
        FROM bento_nodes
        WHERE slug = ?1 AND status = 'grounded' AND COALESCE(estatuto_grafo, 'canonico') = 'canonico'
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

    const [linksRes, puzzlesRes, transRes, collectionsRes] = await Promise.all([
      db
        .prepare(
          `SELECT
            e.id, e.source_id, e.target_id, e.relation_type, e.sub_arista, e.relation_label,
            e.anio_inicio, e.evidence_note,
            COALESCE(NULLIF(TRIM(e.book_or_source_title), ''), e.evidence_book) AS fuente,
            ns.slug AS source_slug, ns.label AS source_label,
            ns.type AS source_type, ns.subtipo_entidad AS source_subtipo,
            ns.primary_image_url AS source_img, ns.r2_thumb_key AS source_r2,
            nt.slug AS target_slug, nt.label AS target_label,
            nt.type AS target_type, nt.subtipo_entidad AS target_subtipo,
            nt.primary_image_url AS target_img, nt.r2_thumb_key AS target_r2
          FROM bento_edges e
          JOIN bento_nodes ns ON ns.id = e.source_id
          JOIN bento_nodes nt ON nt.id = e.target_id
          WHERE (e.source_id = ?1 OR e.target_id = ?1)
            AND e.estado_revision = 'aprobado'
            AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
            AND ns.status = 'grounded'
            AND COALESCE(ns.estatuto_grafo, 'canonico') = 'canonico'
            AND nt.status = 'grounded'
            AND COALESCE(nt.estatuto_grafo, 'canonico') = 'canonico'
          ORDER BY COALESCE(e.anio_inicio, '9999') ASC, e.id ASC
          LIMIT 36`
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
            AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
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
        .catch(() => ({ results: [] })),
      db
        .prepare(
          `SELECT slug, titulo, categoria_hub
           FROM bento_puzzles_registry
           WHERE estado = 'publicado'
           ORDER BY slug ASC
           LIMIT 18`
        )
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

    const outgoing = [];
    const incoming = [];
    for (const e of linksRes.results || []) {
      const isOut = e.source_id === node.id;
      const otherSubtipoRaw = String(
        isOut ? e.target_subtipo || e.target_type || '' : e.source_subtipo || e.source_type || ''
      ).toLowerCase();
      const otherSubtipoEntry = SUBTIPO_LABELS[otherSubtipoRaw];
      const otherTypeLabel = otherSubtipoEntry
        ? otherSubtipoEntry[safeLang] || otherSubtipoEntry.es
        : otherSubtipoRaw || 'Entidad';
      const otherImg = resolveNodeImageUrl({
        primary_image_url: isOut ? e.target_img : e.source_img,
        r2_thumb_key: isOut ? e.target_r2 : e.source_r2
      });
      const item = {
        slug: isOut ? e.target_slug : e.source_slug,
        label: isOut ? e.target_label : e.source_label,
        verbo: SUB_ARISTA_VERBOS[e.sub_arista] || e.relation_label || e.relation_type || '',
        year: e.anio_inicio ? String(e.anio_inicio).trim() : '',
        note: e.evidence_note ? String(e.evidence_note).trim() : '',
        fuente: e.fuente ? String(e.fuente).trim() : '',
        typeLabel: otherTypeLabel,
        imgUrl: otherImg
      };
      if (isOut) outgoing.push(item);
      else incoming.push(item);
    }

    const enriched = safeJsonParse(node.enriched_data, null);
    const aliases = safeJsonParse(node.alias_json, []);
    const ecoLinks = safeJsonParse(node.ecosystem_links_json, []);
    const curatedGallery = safeJsonParse(node.galeria_json, []).filter((g) => g?.url_r2);
    const primaryTexts = safeJsonParse(node.textos_primarios_json, []).filter((tx) => tx?.titulo);
    const subtipoEntry = SUBTIPO_LABELS[String(node.subtipo_entidad || node.type || '').toLowerCase()];
    const subtipoLabel = subtipoEntry ? subtipoEntry[safeLang] || subtipoEntry.es : 'Entity';
    const chronology = formatChronology(node.year_start, node.year_end, safeLang);
    const territory = [node.city_name, node.region].filter(Boolean).join(', ') || t.noPlace;

    const canonicalUrl = `${ATLAS_HOST}${t.prefix}/entidad/${encodeURIComponent(node.slug)}`;
    const metaDesc = (displayScript || displaySummary || `${displayTitle} · The Great Puzzle Project`).slice(0, 160);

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

    // JSON-LD proyectado al vuelo desde columnas limpias de D1 (NUNCA usa lo_que_se_dice)
    const nodeMeta = safeJsonParse(node.metadata_json, {});
    const cleanSummaryDesc = String(displaySummary || '').trim() || metaDesc;
    const entityLd = {
      '@type': resolveSchemaType(node, nodeMeta),
      '@id': `${canonicalUrl}#entity`,
      name: displayTitle,
      description: cleanSummaryDesc,
      url: canonicalUrl
    };
    if (imgUrl) entityLd.image = imgUrl;
    if (wikidataUrl) entityLd.sameAs = [wikidataUrl];
    if (Array.isArray(aliases) && aliases.length > 0) entityLd.alternateName = aliases;
    const latNum = typeof node.lat === 'number' && Number.isFinite(node.lat) ? node.lat : null;
    const lngNum = typeof node.lng === 'number' && Number.isFinite(node.lng) ? node.lng : null;
    if (latNum !== null && lngNum !== null && (latNum !== 0 || lngNum !== 0)) {
      entityLd.geo = {
        '@type': 'GeoCoordinates',
        latitude: latNum,
        longitude: lngNum
      };
    }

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
    waveColor: 'rgba(242,243,245,0.22)',
    progressColor: '#8bb4e0',
    cursorColor: '#a8c7fa',
    barWidth: 2,
    barGap: 2,
    barRadius: 2,
    height: 32
  });
  playBtn.onclick = () => ws.playPause();
  ws.on('error', enableFallback);
} catch {
  enableFallback();
}
</script>`
      : '';

    const datosDuros = enriched?.datos_duros && typeof enriched.datos_duros === 'object' ? Object.entries(enriched.datos_duros) : [];
    const extLinks = extractExternalLinks(enriched, ecoLinks, wikidataUrl);
    const dossierCount = datosDuros.length + extLinks.length + (enriched?.extracto_wiki_es ? 1 : 0);

    const dossierHtml =
      dossierCount > 0 || (Array.isArray(aliases) && aliases.length > 0)
        ? `
        <hr class="rule" />
        <details class="dossier">
          <summary>
            <span class="lbl-open">${escHtml(t.dossierOpen)}</span>
            <span class="lbl-close">${escHtml(t.dossierClose)}</span>
            <span class="dossier-count">(${dossierCount} ${escHtml(t.recordsWord)})</span>
            <span class="dossier-chev" aria-hidden="true">⌄</span>
          </summary>
          <div class="dossier-body">
            ${enriched?.extracto_wiki_es ? `<p class="wiki-quote">${escHtml(enriched.extracto_wiki_es)}</p>` : ''}
            ${
              datosDuros.length > 0 || aliases.length > 0
                ? `<div class="dossier-grid">
                    ${datosDuros
                      .map(
                        ([k, v]) =>
                          `<div><div class="d-item-k">${escHtml(formatDossierKey(k))}</div><div class="d-item-v">${escHtml(Array.isArray(v) ? v.join(', ') : String(v))}</div></div>`
                      )
                      .join('')}
                    ${
                      aliases.length > 0
                        ? `<div><div class="d-item-k">${escHtml(t.akaLabel)}</div><div class="d-item-v">${escHtml(aliases.join(', '))}</div></div>`
                        : ''
                    }
                  </div>`
                : ''
            }
            ${
              extLinks.length > 0
                ? `<div>
                    <div class="ext-refs-title">${escHtml(t.extRefsTitle)}</div>
                    <div class="ext-chips">
                      ${extLinks
                        .map(
                          (l) =>
                            `<a class="ext-chip" href="${escHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escHtml(l.label)} ↗</a>`
                        )
                        .join('')}
                    </div>
                  </div>`
                : ''
            }
          </div>
        </details>`
        : '';

    const renderRelationSection = (items, dir) => {
      if (!items.length) return '';
      const isOut = dir === 'out';
      const title = isOut ? t.outgoingTitle : t.incomingTitle;
      const sub = isOut ? t.outgoingSub : t.incomingSub;
      const arrow = isOut ? '→' : '←';
      const trackId = `rel-track-${dir}`;
      return `
      <section class="rel-section" aria-label="${escHtml(title)}">
        <div class="rel-head">
          <div>
            <h2 class="rel-title ${dir}">${escHtml(title)} (${items.length})</h2>
            <p class="rel-sub">${escHtml(sub)}</p>
          </div>
          <div class="rel-nav">
            <button type="button" class="rel-btn" data-rel-scroll="${trackId}" data-dir="-1" aria-label="Anterior">‹</button>
            <button type="button" class="rel-btn" data-rel-scroll="${trackId}" data-dir="1" aria-label="Siguiente">›</button>
          </div>
        </div>
        <div class="rel-track" id="${trackId}">
          ${items
            .map((nb) => {
              const mono = String(nb.label || 'TG')
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0] || '')
                .join('')
                .toUpperCase();
              return `
            <a class="rel-card" href="${t.prefix}/entidad/${encodeURIComponent(nb.slug)}">
              <div class="rel-media">
                ${
                  nb.imgUrl
                    ? `<img src="${escHtml(nb.imgUrl)}" alt="${escHtml(nb.label)}" loading="lazy" decoding="async" />`
                    : `<span class="rel-mono">${escHtml(mono || 'TG')}</span>`
                }
                ${nb.verbo ? `<span class="rel-badge ${dir}">${escHtml(nb.verbo)}</span>` : ''}
                ${nb.year ? `<span class="rel-year">${escHtml(nb.year)}</span>` : ''}
              </div>
              <div class="rel-body">
                <div class="rel-type">${arrow} ${escHtml(nb.typeLabel)}</div>
                <h3 class="rel-name">${escHtml(nb.label)}</h3>
                ${nb.note ? `<p class="rel-note">${escHtml(nb.note)}</p>` : ''}
                ${
                  nb.fuente
                    ? `<div class="rel-foot"><span class="rel-src">${escHtml(nb.fuente)}</span><span aria-hidden="true">›</span></div>`
                    : ''
                }
              </div>
            </a>`;
            })
            .join('')}
        </div>
      </section>`;
    };

    const hubMembers = [];
    const seenMemberSlugs = new Set();
    for (const item of [...outgoing, ...incoming]) {
      if (!item?.slug || seenMemberSlugs.has(item.slug)) continue;
      seenMemberSlugs.add(item.slug);
      hubMembers.push(item);
    }
    const hubNotebookTitle = puzzles[0]?.titulo || displayTitle;
    const neighborsHtml =
      hubMembers.length > 0
        ? `
      <section class="rel-section" id="tgp-hub-triads" aria-label="Cuaderno del Hub">
        <div class="rel-head">
          <div>
            <h2 class="rel-title in">Cuaderno · ${escHtml(hubNotebookTitle)} (${hubMembers.length})</h2>
            <p class="rel-sub" id="tgp-triad-sub">Miembros agrupados en tríadas · Pausa al pasar el cursor</p>
          </div>
          <div class="rel-nav">
            <button type="button" class="rel-btn" id="tgp-triad-prev" aria-label="Tanda anterior">‹</button>
            <button type="button" class="rel-btn" id="tgp-triad-next" aria-label="Siguiente tanda">›</button>
          </div>
        </div>
        <div class="rel-track" id="tgp-triad-track"></div>
      </section>`
        : '';
    const currentPuzzleSlugs = new Set(puzzles.map((p) => p.slug));
    const otherCollections = (collectionsRes.results || [])
      .filter((c) => c?.slug && !currentPuzzleSlugs.has(c.slug))
      .slice(0, 12)
      .map((c) => ({
        slug: c.slug,
        titulo: c.titulo || c.slug,
        eje: c.categoria_hub || 'Atlas TGP',
        epoca: ''
      }));
    const rotatingBios = [...outgoing, ...incoming].slice(0, 12);
    const gridClasses = ['post-grid', otherCollections.length ? '' : 'no-left', rotatingBios.length ? '' : 'no-right'].filter(Boolean).join(' ');
    const carouselScriptHtml =
      hubMembers.length > 0
        ? `
<script>
(function(){
  const members=${safeJsonLd(hubMembers)};
  const pfx=${JSON.stringify(t.prefix)};
  const track=document.getElementById('tgp-triad-track'),sub=document.getElementById('tgp-triad-sub'),sec=document.getElementById('tgp-hub-triads');
  if(!track||!members.length) return;
  const esc=(s)=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const totalBatches=Math.max(1,Math.ceil(members.length/3));
  let batch=0,paused=false;
  function renderBatch(){
    const start=batch*3;
    const slice=members.slice(start,start+3);
    track.classList.add('fading');
    setTimeout(()=>{
      track.innerHTML=slice.map(nb=>{
        const mono=String(nb.label||'TG').split(/\\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase();
        return '<a class="rel-card" href="'+pfx+'/entidad/'+encodeURIComponent(nb.slug)+'">'+
          '<div class="rel-media">'+
            (nb.imgUrl?'<img src="'+esc(nb.imgUrl)+'" alt="'+esc(nb.label)+'" loading="lazy" decoding="async" />':'<span class="rel-mono">'+esc(mono||'TG')+'</span>')+
            (nb.verbo?'<span class="rel-badge out">'+esc(nb.verbo)+'</span>':'')+
            (nb.year?'<span class="rel-year">'+esc(nb.year)+'</span>':'')+
          '</div>'+
          '<div class="rel-body">'+
            '<div class="rel-type">'+esc(nb.typeLabel)+'</div>'+
            '<h3 class="rel-name">'+esc(nb.label)+'</h3>'+
            (nb.note?'<p class="rel-note">'+esc(nb.note)+'</p>':'')+
            (nb.fuente?'<div class="rel-foot"><span class="rel-src">'+esc(nb.fuente)+'</span><span aria-hidden="true">›</span></div>':'')+
          '</div></a>';
      }).join('');
      if(sub) sub.textContent='Tanda '+(batch+1)+' de '+totalBatches+' · Pausa al pasar el cursor';
      track.classList.remove('fading');
    },200);
  }
  renderBatch();
  if(totalBatches>1){
    setInterval(()=>{ if(!paused){ batch=(batch+1)%totalBatches; renderBatch(); } },6500);
  }
  sec?.addEventListener('mouseenter',()=>{paused=true;});
  sec?.addEventListener('mouseleave',()=>{paused=false;});
  document.getElementById('tgp-triad-prev')?.addEventListener('click',()=>{batch=(batch-1+totalBatches)%totalBatches;renderBatch();});
  document.getElementById('tgp-triad-next')?.addEventListener('click',()=>{batch=(batch+1)%totalBatches;renderBatch();});
})();
</script>`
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
    <div class="top-left">
      <a class="back-btn" href="/">${escHtml(t.backToAtlas)}</a>
      <a class="brand" href="/">
        <img src="/favicon-puzzle.png" alt="Logo The Great Puzzle Project" width="22" height="22" />
        <span>Atlas TGP</span>
      </a>
    </div>
    <div class="top-right">
      ${langSwitcherHtml}
      <a class="top-link" href="https://thegreatpuzzleproject.com">${t.topLinkLabel}</a>
    </div>
  </header>

  <div class="${gridClasses}">
    ${
      otherCollections.length > 0
        ? `<aside class="rail-col rail-left" id="tgp-rail-left" aria-label="Otras colecciones del Atlas">
      <div class="rail-head">
        <span class="rail-title">Otras colecciones</span>
        <span class="rail-nav">
          <button type="button" class="rail-btn" id="tgp-col-prev" aria-label="Colecciones anteriores">‹</button>
          <button type="button" class="rail-btn" id="tgp-col-next" aria-label="Siguientes colecciones">›</button>
        </span>
      </div>
      <div class="rail-stage" id="tgp-col-stage"></div>
      <div class="rail-hint">Pausa al hover · 3 por turno</div>
    </aside>`
        : ''
    }

    <div class="post-center">
  <main class="card" id="tgp-hero-card">
    <div class="media-col">
      <div class="portrait-stage">
        <div class="portrait" id="tgp-hero-portrait" data-tone="color">
          ${
            imgUrl
              ? `<img id="tgp-hero-img" src="${escHtml(imgUrl)}" data-default-src="${escHtml(imgUrl)}" alt="${escHtml(displayTitle)}" loading="eager" decoding="async" crossorigin="anonymous" />`
              : `<span class="monogram">${escHtml(String(displayTitle || 'TG').slice(0, 2).toUpperCase())}</span>`
          }
          ${
            curatedGallery.length > 0
              ? `<button type="button" class="hero-pass prev" id="tgp-hero-prev" aria-label="Foto anterior">‹</button>
                 <button type="button" class="hero-pass next" id="tgp-hero-next" aria-label="Foto siguiente">›</button>
                 <button type="button" class="hero-reset" id="tgp-hero-reset">↺ Retrato</button>`
              : ''
          }
        </div>
      </div>
      ${
        curatedGallery.length > 0
          ? `<div class="gal-strip-wrap" aria-label="Galería curada">
              <div class="gal-strip-head">
                <span>Galería (${curatedGallery.length})</span>
                <span class="gal-mode-row">
                  <button type="button" class="gal-mode-btn active" id="tgp-mode-hero" title="Cambiar foto directamente en el Hero">En Hero</button>
                  <button type="button" class="gal-mode-btn" id="tgp-mode-modal" title="Abrir visor amplio con pasador y OpenSeadragon">⤢ Visor amplio</button>
                </span>
                ${
                  curatedGallery.length > 4
                    ? `<span class="gal-strip-nav">
                        <button type="button" class="gal-strip-btn" data-gal-scroll="-1" aria-label="Anterior">‹</button>
                        <button type="button" class="gal-strip-btn" data-gal-scroll="1" aria-label="Siguiente">›</button>
                      </span>`
                    : ''
                }
              </div>
              <div class="gal-strip" id="tgp-gal-strip">
                ${curatedGallery
                  .map(
                    (g, idx) =>
                      `<button type="button" class="gal-thumb" title="${escHtml(g.titulo || displayTitle)}" data-gal-idx="${idx}" data-gal-url="${escHtml(g.url_r2)}" data-gal-title="${escHtml(g.titulo || displayTitle)}" data-gal-meta="${escHtml([g.fecha, g.fuente, g.credito].filter(Boolean).join(' · '))}" data-gal-orig="${escHtml(g.url_origen || '')}">
                        <img src="${escHtml(g.url_r2)}" alt="${escHtml(g.titulo || displayTitle)}" loading="lazy" decoding="async" />
                      </button>`
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }
      ${
        node.img_autor || node.img_licencia
          ? `<div class="credit">${escHtml([node.img_autor, node.img_licencia].filter(Boolean).join(' · '))}</div>`
          : `<div class="credit">${escHtml(t.creditFallback)}</div>`
      }
    </div>

    <div class="info-col">
      <div class="eyebrow-row">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true"></span>
          <span>${escHtml(subtipoLabel)}</span>
          ${node.epoch ? `<span>· ${escHtml(node.epoch)}</span>` : ''}
          ${Number.isFinite(node.year_start) || Number.isFinite(node.year_end) ? `<span>· ${escHtml(chronology)}</span>` : ''}
        </div>
        ${
          wikidataUrl
            ? `<a class="pill-wd" href="${escHtml(wikidataUrl)}" target="_blank" rel="noopener noreferrer">Wikidata ${escHtml(node.wikidata_qid || '')} ↗</a>`
            : ''
        }
      </div>

      <h1>${escHtml(displayTitle)}</h1>

      ${displaySummary ? `<p class="dek">${escHtml(displaySummary)}</p>` : ''}
      ${displayScript && displayScript !== displaySummary ? `<div class="script-box">${escHtml(displayScript)}</div>` : ''}

      ${audioBlockHtml}

      <hr class="rule" />

      <div class="meta-grid">
        <div><div class="meta-k">${escHtml(t.epochLabel)}</div><div class="meta-v">${escHtml(node.epoch || t.noEpoch)}</div></div>
        <div><div class="meta-k">${escHtml(t.chronoLabel)}</div><div class="meta-v">${escHtml(chronology)}</div></div>
        <div><div class="meta-k">${escHtml(t.territoryLabel)}</div><div class="meta-v">${escHtml(territory)}</div></div>
      </div>

      ${
        puzzles.length > 0
          ? `<hr class="rule" />
            <div class="puzzles-row">
              <span class="puzzles-label">${escHtml(t.puzzlesLabel)}</span>
              ${puzzles
                .map(
                  (p) =>
                    `<a class="pill-hub" href="/sala/${encodeURIComponent(p.slug)}"><span class="pill-hub-dot" aria-hidden="true"></span>${escHtml(p.titulo)}</a>`
                )
                .join('')}
              <a class="pill-hub" style="border-color:rgba(139,180,224,.42);background:rgba(139,180,224,.14);color:#8bb4e0" href="/sala/${encodeURIComponent(puzzles[0].slug)}">${escHtml(t.exploreGraph)}</a>
            </div>`
          : ''
      }

      ${
        primaryTexts.length > 0
          ? `<hr class="rule" />
            <div>
              <div class="ext-refs-title">Fuentes primarias (${primaryTexts.length})</div>
              <div class="txt-list">
                ${primaryTexts
                  .map(
                    (tx) =>
                      `<a class="txt-pill" href="${escHtml(tx.url_r2 || tx.url_origen || '#')}" target="_blank" rel="noopener noreferrer">${escHtml(tx.titulo)} (${escHtml((tx.idioma || 'und').toUpperCase())}${tx.peso_kb ? ` · ${tx.peso_kb} KB` : ''}) ↗</a>`
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }

      ${dossierHtml}
    </div>
  </main>

  ${
    curatedGallery.length > 0
      ? `<div class="gal-lb" id="tgp-gal-lb" aria-hidden="true">
          <div class="gal-lb-box">
            <div class="gal-lb-stage" id="tgp-gal-stage">
              <img id="tgp-gal-img" src="" alt="" />
              <div class="gal-lb-osd" id="tgp-gal-osd"></div>
              <button type="button" class="gal-lb-nav prev" id="tgp-gal-prev" aria-label="Anterior">‹</button>
              <button type="button" class="gal-lb-nav next" id="tgp-gal-next" aria-label="Siguiente">›</button>
              <button type="button" class="gal-lb-close" id="tgp-gal-close" aria-label="Cerrar">✕</button>
            </div>
            <div class="gal-lb-bar">
              <div>
                <div id="tgp-gal-title" style="color:#fff;font-weight:500;margin-bottom:2px"></div>
                <div id="tgp-gal-meta"></div>
              </div>
              <div class="gal-lb-actions">
                <button type="button" class="ext-chip" id="tgp-gal-zoom-btn">🔍 Zoom OpenSeadragon</button>
                <a id="tgp-gal-orig" href="#" target="_blank" rel="noopener noreferrer" class="ext-chip">Ver origen ↗</a>
              </div>
            </div>
          </div>
        </div>
        <script>
        (function(){
          const lb=document.getElementById('tgp-gal-lb'),im=document.getElementById('tgp-gal-img'),ti=document.getElementById('tgp-gal-title'),me=document.getElementById('tgp-gal-meta'),or=document.getElementById('tgp-gal-orig'),cl=document.getElementById('tgp-gal-close'),strip=document.getElementById('tgp-gal-strip'),stage=document.getElementById('tgp-gal-stage'),osdBox=document.getElementById('tgp-gal-osd'),zoomBtn=document.getElementById('tgp-gal-zoom-btn');
          const heroImg=document.getElementById('tgp-hero-img'),heroReset=document.getElementById('tgp-hero-reset'),modeHero=document.getElementById('tgp-mode-hero'),modeModal=document.getElementById('tgp-mode-modal');
          const btns=Array.from(document.querySelectorAll('[data-gal-idx]'));
          const items=btns.map(b=>({url:b.dataset.galUrl||'',title:b.dataset.galTitle||'',meta:b.dataset.galMeta||'',orig:b.dataset.galOrig||''}));
          let cur=0, heroMode='hero', osdViewer=null, osdActive=false, heroPaused=false;
          function loadOsd(){
            if(window.OpenSeadragon) return Promise.resolve(window.OpenSeadragon);
            return new Promise((res,rej)=>{
              const s=document.createElement('script');
              s.src='https://cdn.jsdelivr.net/npm/openseadragon@5.0.1/build/openseadragon/openseadragon.min.js';
              s.async=true; s.onload=()=>res(window.OpenSeadragon); s.onerror=rej;
              document.head.appendChild(s);
            });
          }
          function destroyOsd(){
            if(osdViewer){ try{osdViewer.destroy();}catch(_){} osdViewer=null; }
            osdActive=false;
            if(osdBox){ osdBox.classList.remove('open'); osdBox.innerHTML=''; }
            if(im) im.style.display='block';
            if(zoomBtn) zoomBtn.textContent='🔍 Zoom OpenSeadragon';
          }
          function markThumb(i){
            btns.forEach((b,idx)=>b.classList.toggle('active',idx===i));
          }
          function applyToHero(i){
            if(!items.length||!heroImg) return;
            cur=(i+items.length)%items.length;
            heroImg.classList.add('fading');
            setTimeout(()=>{
              heroImg.src=items[cur].url;
              heroImg.alt=items[cur].title;
              heroImg.classList.remove('fading');
            },160);
            markThumb(cur);
            if(heroReset) heroReset.classList.add('show');
          }
          if(items.length>1){
            setInterval(()=>{
              if(!heroPaused&&heroMode==='hero'&&!lb?.classList.contains('open')){
                applyToHero(cur+1);
              }
            },5000);
            const heroPort=document.getElementById('tgp-hero-portrait');
            heroPort?.addEventListener('mouseenter',()=>{heroPaused=true;});
            heroPort?.addEventListener('mouseleave',()=>{heroPaused=false;});
            strip?.addEventListener('mouseenter',()=>{heroPaused=true;});
            strip?.addEventListener('mouseleave',()=>{heroPaused=false;});
          }
          function showModalSlide(i){
            if(!items.length) return;
            cur=(i+items.length)%items.length;
            const it=items[cur];
            markThumb(cur);
            im.src=it.url; im.alt=it.title;
            ti.textContent=it.title+' ('+(cur+1)+'/'+items.length+')';
            me.textContent=it.meta;
            if(it.orig){ or.href=it.orig; or.style.display='inline-flex'; } else { or.style.display='none'; }
            if(osdActive){ destroyOsd(); }
          }
          function openModal(i){
            if(!lb) return;
            showModalSlide(i);
            lb.classList.add('open'); lb.setAttribute('aria-hidden','false');
          }
          function closeModal(){
            destroyOsd();
            lb?.classList.remove('open'); lb?.setAttribute('aria-hidden','true');
          }
          modeHero?.addEventListener('click',()=>{ heroMode='hero'; modeHero.classList.add('active'); modeModal?.classList.remove('active'); });
          modeModal?.addEventListener('click',()=>{ heroMode='modal'; modeModal.classList.add('active'); modeHero?.classList.remove('active'); openModal(cur); });
          heroReset?.addEventListener('click',()=>{
            if(!heroImg) return;
            heroImg.src=heroImg.dataset.defaultSrc||heroImg.src;
            heroReset.classList.remove('show');
            markThumb(-1);
          });
          document.getElementById('tgp-hero-prev')?.addEventListener('click',()=>applyToHero(cur-1));
          document.getElementById('tgp-hero-next')?.addEventListener('click',()=>applyToHero(cur+1));
          document.getElementById('tgp-gal-prev')?.addEventListener('click',()=>showModalSlide(cur-1));
          document.getElementById('tgp-gal-next')?.addEventListener('click',()=>showModalSlide(cur+1));
          zoomBtn?.addEventListener('click',async()=>{
            if(osdActive){ destroyOsd(); return; }
            const it=items[cur]; if(!it||!osdBox) return;
            osdBox.classList.add('open'); im.style.display='none'; osdActive=true;
            zoomBtn.textContent='↺ Vista normal';
            try{
              const OSD=await loadOsd();
              osdBox.innerHTML='';
              osdViewer=OSD({
                element:osdBox,
                prefixUrl:'https://cdn.jsdelivr.net/npm/openseadragon@5.0.1/build/openseadragon/images/',
                tileSources:{type:'image',url:it.url},
                showNavigationControl:true,
                maxZoomPixelRatio:4,
                visibilityRatio:0.7,
                constrainDuringPan:true
              });
            }catch(_){ destroyOsd(); }
          });
          document.querySelectorAll('[data-gal-scroll]').forEach(btn=>btn.addEventListener('click',()=>{
            if(strip) strip.scrollBy({left:Number(btn.dataset.galScroll||1)*220,behavior:'smooth'});
          }));
          btns.forEach((btn,idx)=>btn.addEventListener('click',()=>{
            if(heroMode==='modal') openModal(idx);
            else applyToHero(idx);
          }));
          let touchX=0;
          const bindSwipe=(el,onPrev,onNext)=>{
            if(!el) return;
            el.addEventListener('touchstart',e=>{touchX=e.changedTouches[0]?.clientX||0;},{passive:true});
            el.addEventListener('touchend',e=>{
              const dx=(e.changedTouches[0]?.clientX||0)-touchX;
              if(Math.abs(dx)>40){ if(dx>0) onPrev(); else onNext(); }
            },{passive:true});
          };
          bindSwipe(document.getElementById('tgp-hero-portrait'),()=>applyToHero(cur-1),()=>applyToHero(cur+1));
          bindSwipe(stage,()=>showModalSlide(cur-1),()=>showModalSlide(cur+1));
          cl?.addEventListener('click',closeModal);
          lb?.addEventListener('click',e=>{ if(e.target===lb) closeModal(); });
          document.addEventListener('keydown',e=>{
            if(lb?.classList.contains('open')){
              if(e.key==='Escape') closeModal();
              else if(e.key==='ArrowLeft') showModalSlide(cur-1);
              else if(e.key==='ArrowRight') showModalSlide(cur+1);
            }
          });
        })();
        </script>`
      : ''
  }

    </div><!-- /.post-center -->

    <aside class="rail-col rail-right" id="tgp-rail-right" aria-label="Fichas de esta colección">
      <div class="rail-head">
        <span class="rail-title">En esta colección</span>
        <span class="rail-nav">
          <button type="button" class="rail-btn" id="tgp-bio-prev" aria-label="Bio anterior">‹</button>
          <button type="button" class="rail-btn" id="tgp-bio-next" aria-label="Siguiente bio">›</button>
        </span>
      </div>
      <div class="rail-stage" id="tgp-bio-stage"></div>
      <div class="rail-hint">Pausa al hover · Teclas [ ]</div>
    </aside>
  </div><!-- /.post-grid -->

  <script>
  (function(){
    const cols=${safeJsonLd(otherCollections)};
    const bios=${safeJsonLd(rotatingBios)};
    const pfx=${JSON.stringify(t.prefix)};
    const esc=(s)=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

    const colStage=document.getElementById('tgp-col-stage'),colRail=document.getElementById('tgp-rail-left');
    let colIdx=0,colPaused=false;
    function renderCols(){
      if(!colStage) return;
      if(!cols.length){ if(colRail) colRail.style.display='none'; return; }
      colStage.classList.add('fading');
      setTimeout(()=>{
        const slice=[];
        for(let i=0;i<Math.min(3,cols.length);i++) slice.push(cols[(colIdx+i)%cols.length]);
        colStage.innerHTML='<div class="rail-stack">'+slice.map(c=>
          '<a class="rail-mini" href="/sala/'+encodeURIComponent(c.slug)+'">'+
          '<span class="rail-mini-k">'+esc(c.eje)+'</span>'+
          '<span class="rail-mini-t">'+esc(c.titulo)+'</span>'+
          (c.epoca?'<span class="rail-mini-m">'+esc(c.epoca)+'</span>':'')+
          '</a>'
        ).join('')+'</div>';
        colStage.classList.remove('fading');
      },180);
    }
    if(cols.length){
      renderCols();
      if(cols.length>3){
        setInterval(()=>{ if(!colPaused){ colIdx=(colIdx+3)%cols.length; renderCols(); } },7500);
      }
      colRail?.addEventListener('mouseenter',()=>{colPaused=true;});
      colRail?.addEventListener('mouseleave',()=>{colPaused=false;});
      document.getElementById('tgp-col-prev')?.addEventListener('click',()=>{colIdx=(colIdx-3+cols.length)%cols.length;renderCols();});
      document.getElementById('tgp-col-next')?.addEventListener('click',()=>{colIdx=(colIdx+3)%cols.length;renderCols();});
    } else if(colRail){ colRail.style.display='none'; }

    const bioStage=document.getElementById('tgp-bio-stage'),bioRail=document.getElementById('tgp-rail-right');
    let bioIdx=0,bioPaused=false;
    function renderBio(){
      if(!bioStage) return;
      if(!bios.length){ if(bioRail) bioRail.style.display='none'; return; }
      const b=bios[bioIdx%bios.length];
      bioStage.classList.add('fading');
      setTimeout(()=>{
        bioStage.innerHTML=
          '<a class="rail-bio" href="'+pfx+'/entidad/'+encodeURIComponent(b.slug)+'">'+
          (b.imgUrl?'<div class="rail-bio-img"><img src="'+esc(b.imgUrl)+'" alt="'+esc(b.label)+'" loading="lazy" /></div>':'')+
          '<div class="rail-bio-body">'+
          '<span class="rail-mini-k">'+esc(b.verbo||b.typeLabel)+'</span>'+
          '<span class="rail-mini-t">'+esc(b.label)+'</span>'+
          (b.note?'<p class="rail-bio-note">'+esc(b.note)+'</p>':'')+
          '</div></a>';
        bioStage.classList.remove('fading');
      },180);
    }
    if(bios.length){
      renderBio();
      if(bios.length>1){
        setInterval(()=>{ if(!bioPaused){ bioIdx=(bioIdx+1)%bios.length; renderBio(); } },6000);
      }
      bioRail?.addEventListener('mouseenter',()=>{bioPaused=true;});
      bioRail?.addEventListener('mouseleave',()=>{bioPaused=false;});
      document.getElementById('tgp-bio-prev')?.addEventListener('click',()=>{bioIdx=(bioIdx-1+bios.length)%bios.length;renderBio();});
      document.getElementById('tgp-bio-next')?.addEventListener('click',()=>{bioIdx=(bioIdx+1)%bios.length;renderBio();});
      document.addEventListener('keydown',e=>{
        if(e.target&&/INPUT|TEXTAREA/.test(e.target.tagName)) return;
        if(e.key==='['){bioIdx=(bioIdx-1+bios.length)%bios.length;renderBio();}
        else if(e.key===']'){bioIdx=(bioIdx+1)%bios.length;renderBio();}
      });
    } else if(bioRail){ bioRail.style.display='none'; }
  })();
  </script>

  <script>
  (function(){
    const card=document.getElementById('tgp-hero-card'),box=document.getElementById('tgp-hero-portrait'),img=document.getElementById('tgp-hero-img');
    if(!card||!box||!img) return;
    function applyAdaptiveHero(){
      const w=img.naturalWidth||0,h=img.naturalHeight||0;
      if(w>0&&h>0){
        const r=w/h;
        card.classList.remove('orient-portrait','orient-landscape','orient-square');
        if(r>1.18) card.classList.add('orient-landscape');
        else if(r<0.9) card.classList.add('orient-portrait');
        else card.classList.add('orient-square');
      }
      try{
        const c=document.createElement('canvas'); c.width=24; c.height=24;
        const ctx=c.getContext('2d',{willReadFrequently:true});
        if(!ctx) return;
        ctx.drawImage(img,0,0,24,24);
        const d=ctx.getImageData(0,0,24,24).data;
        let satSum=0,warmSum=0,n=0;
        for(let i=0;i<d.length;i+=4){
          const r=d[i],g=d[i+1],b=d[i+2];
          const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
          satSum+=(mx-mn)/255;
          warmSum+=(r-b)/255;
          n++;
        }
        const avgSat=satSum/Math.max(1,n),avgWarm=warmSum/Math.max(1,n);
        if(avgSat<0.055) box.setAttribute('data-tone','bw');
        else if(avgSat<0.17&&avgWarm>0.045) box.setAttribute('data-tone','sepia');
        else box.setAttribute('data-tone','color');
      }catch(_){}
    }
    if(img.complete&&img.naturalWidth>0) applyAdaptiveHero();
    else img.addEventListener('load',applyAdaptiveHero,{once:true});
  })();
  </script>

  ${neighborsHtml}

  <footer class="foot">
    <span>${escHtml(t.footerLeft)}</span>
    <a href="/">${escHtml(t.footerRight)}</a>
  </footer>
</div>
${carouselScriptHtml}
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
