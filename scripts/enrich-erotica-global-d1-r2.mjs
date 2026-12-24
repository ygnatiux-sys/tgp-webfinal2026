#!/usr/bin/env node
/**
 * scripts/enrich-erotica-global-d1-r2.mjs
 * Fase 3 (Expansión global: Árabe/Magreb, África, Asia y América) sobre `erotica-oriente-occidente`.
 *  - Usa únicamente Wikidata P18 verificado (cero búsquedas ambiguas que generen falsos positivos).
 *  - Completa QID + R2 WebP para los 6 nodos existentes sin imagen.
 *  - Crea y conecta los 10 nodos bisagra faltantes sin dejar huérfanos.
 *  - Fusiona las notas curatoriales exactas de Gemini y etimologías en enriched_data sin borrar datos previos.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const WRANGLER_BIN = path.join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const R2_BUCKET = 'tgp-storage';
const R2_PUBLIC_BASE = 'https://storage.thegreatpuzzleproject.com';
const UA = 'TheGreatPuzzleProjectBot/1.0 (https://thegreatpuzzleproject.com)';
const TMP_DIR = path.join(ROOT_DIR, 'scratch', 'erotica-global');
fs.mkdirSync(TMP_DIR, { recursive: true });

// 6 nodos existentes sin imagen / QID
const UPDATE_EXISTING = [
  { slug: 'ahmad-al-tifashi', qid: 'Q2827458' },
  { slug: 'cantares-de-dzitbalche', qid: 'Q5747720' },
  { slug: 'ceramica-erotica-moche', qid: 'Q5395599' },
  { slug: 'kalyanamalla', qid: 'Q6354970' },
  { slug: 'papiros-amorosos-reino-nuevo', qid: 'Q1070671' },
  { slug: 'tradicion-oral-erotica-subsahariana', qid: null },
];

// 10 nodos bisagra faltantes en D1
const NEW_NODES = [
  {
    slug: 'hishikawa-moronobu',
    label: 'Hishikawa Moronobu',
    qid: 'Q3136195',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Periodo Edo (s. XVII)',
    year_start: 1618,
    year_end: 1694,
    region: 'Japón',
    city_name: 'Edo (Tokio)',
    summary: 'Maestro xilógrafo japonés fundador del grabado ukiyo-e; ilustró la edición de Edo (1684) de Kōshoku Ichidai Otoko de Ihara Saikaku.',
    edge: { target: 'ihara-saikaku', rel: 'DERIVA_DE', sub: 'autoria_o_fuente', label: 'Ilustra la edición de Edo (1684) de', fuente: 'Ihara Saikaku, Kōshoku Ichidai Otoko (ed. Edo, 1684)' },
  },
  {
    slug: 'forster-fitzgerald-arbuthnot',
    label: 'Forster Fitzgerald Arbuthnot',
    qid: 'Q3077647',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIX',
    year_start: 1833,
    year_end: 1901,
    region: 'Reino Unido / India',
    city_name: 'Londres',
    summary: 'Orientalista británico que junto a Richard Burton fundó la Kama Shastra Society y tradujo clandestinamente el Ananga Ranga (1885).',
    edge: { target: 'richard-francis-burton', rel: 'RESUENA_CON', sub: 'tecnica_convergente', label: 'Colabora en la Kama Shastra Society con', fuente: 'Ananga Ranga, ed. Kama Shastra Society (1885)' },
  },
  {
    slug: 'miguel-leon-portilla',
    label: 'Miguel León-Portilla',
    qid: 'Q326820',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX–XXI',
    year_start: 1926,
    year_end: 2019,
    region: 'México',
    city_name: 'Ciudad de México',
    summary: 'Historiador y filólogo mexicano; coordinó la edición crítica bilingüe de Cantares Mexicanos (UNAM, 2011–2019) y estudió La historia del tohuenyo (Erótica náhuatl, 2018).',
    edge: { target: 'cantares-mexicanos-cuecuechcuicatl', rel: 'DERIVA_DE', sub: 'autoria_o_fuente', label: 'Coordina la edición crítica de', fuente: 'Cantares Mexicanos, UNAM (2011–2019) / Erótica náhuatl (2018)' },
  },
  {
    slug: 'patrick-johansson',
    label: 'Patrick Johansson',
    qid: 'Q6066840',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX–XXI',
    year_start: 1946,
    year_end: null,
    region: 'México / Francia',
    city_name: 'Ciudad de México',
    summary: 'Filólogo franco-mexicano especialista en literatura náhuatl; autor de Ahuilcuicatl. Cantos eróticos de los mexicas (2018).',
    edge: { target: 'cantares-mexicanos-cuecuechcuicatl', rel: 'DERIVA_DE', sub: 'autoria_o_fuente', label: 'Analiza los ahuilcuicatl de', fuente: 'Patrick Johansson, Ahuilcuicatl. Cantos eróticos de los mexicas (2018)' },
  },
  {
    slug: 'alfredo-barrera-vasquez',
    label: 'Alfredo Barrera Vásquez',
    qid: 'Q4723722',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX',
    year_start: 1900,
    year_end: 1980,
    region: 'México',
    city_name: 'Mérida, Yucatán',
    summary: 'Antropólogo y mayista mexicano; tradujo los Cantares de Dzitbalché en 1965 rescatando cantos rituales de deseo en torno a la flor nikte\'.',
    edge: { target: 'cantares-de-dzitbalche', rel: 'DERIVA_DE', sub: 'autoria_o_fuente', label: 'Traduce y rescata', fuente: 'Alfredo Barrera Vásquez, El libro de los cantares de Dzitbalché (1965)' },
  },
  {
    slug: 'gerald-taylor',
    label: 'Gerald Taylor',
    qid: 'Q118595006',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX–XXI',
    year_start: 1933,
    year_end: null,
    region: 'Australia / Francia / Perú',
    city_name: 'París / Lima',
    summary: 'Lingüista quechuista autor de la edición crítica de referencia del Manuscrito quechua de Huarochirí (1987).',
    edge: { target: 'manuscrito-de-huarochiri', rel: 'DERIVA_DE', sub: 'autoria_o_fuente', label: 'Publica la edición crítica de', fuente: 'Gerald Taylor, Ritos y tradiciones de Huarochirí (1987)' },
  },
  {
    slug: 'tezcatlipoca',
    label: 'Tezcatlipoca',
    qid: 'Q326829',
    type: 'concepto',
    subtipo_entidad: 'concepto_simbolo',
    epoch: 'Posclásico mesoamericano',
    year_start: null,
    year_end: null,
    region: 'Mesoamérica',
    city_name: 'Tula / Tenochtitlan',
    summary: 'Deidad mexica que en La historia del tohuenyo (Códice Florentino) aparece como un forastero desnudo que enciende el deseo de la hija del gobernante tolteca Huémac.',
    edge: { target: 'cantares-mexicanos-cuecuechcuicatl', rel: 'ENCARNA_HIPOTESIS', sub: 'simboliza', label: 'Figura mítica en el corpus náhuatl de', fuente: 'Códice Florentino / León-Portilla, Erótica náhuatl (2018)' },
  },
  {
    slug: 'huemac',
    label: 'Huémac',
    qid: 'Q3144457',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Posclásico temprano',
    year_start: null,
    year_end: null,
    region: 'Mesoamérica',
    city_name: 'Tula',
    summary: 'Gobernante tolteca cuya hija protagoniza La historia del tohuenyo frente a Tezcatlipoca (Códice Florentino).',
    edge: { target: 'tezcatlipoca', rel: 'RESUENA_CON', sub: 'paralelo_mitico_simbolico', label: 'Contrapunto narrativo en el mito del tohuenyo con', fuente: 'Códice Florentino / Estudios de Cultura Náhuatl, vol. 1 (1959)' },
  },
  {
    slug: 'cuniraya-viracocha',
    label: 'Cuniraya Viracocha',
    qid: 'Q3007569',
    type: 'concepto',
    subtipo_entidad: 'concepto_simbolo',
    epoch: 'Mundo andino colonial',
    year_start: null,
    year_end: null,
    region: 'Andes centrales',
    city_name: 'Huarochirí',
    summary: 'Deidad andina protagonista junto a Cahuillaca de uno de los mitos de fecundidad y sexualidad sagrada preservados en el Manuscrito de Huarochirí.',
    edge: { target: 'manuscrito-de-huarochiri', rel: 'SITUADO_EN', sub: 'pertenece_a', label: 'Mito preservado en', fuente: 'Manuscrito quechua de Huarochirí (c. 1598), ed. G. Taylor (1987)' },
  },
  {
    slug: 'chaupinamca',
    label: 'Chaupiñamca',
    qid: 'Q5088269',
    type: 'concepto',
    subtipo_entidad: 'concepto_simbolo',
    epoch: 'Mundo andino colonial',
    year_start: null,
    year_end: null,
    region: 'Andes centrales',
    city_name: 'Huarochirí',
    summary: 'Huaca y deidad femenina asociada a la fecundidad y la sexualidad sagrada en el Manuscrito quechua de Huarochirí.',
    edge: { target: 'manuscrito-de-huarochiri', rel: 'SITUADO_EN', sub: 'pertenece_a', label: 'Culto registrado en', fuente: 'Manuscrito quechua de Huarochirí (c. 1598), ed. G. Taylor (1987)' },
  },
];

// Notas curatoriales exactas de Gemini a fusionar sin pérdida en nodos existentes
const GEMINI_GLOBAL_NOTES = [
  {
    slug: 'las-mil-y-una-noches',
    horizonte: 'Mundo árabe-islámico y Magreb',
    nota: 'Ciclo gestado entre los Hezār Afsān persas y compilaciones árabes de Bagdad y El Cairo (s. IX–XIV). Mutación editorial exacta: Antoine Galland (1704–1717) expurgó pasajes procaces; Richard Burton (1885–1888) y Joseph-Charles Mardrus (1899–1904) restauraron y amplificaron su erotismo.',
  },
  {
    slug: 'ahmad-al-tifashi',
    horizonte: 'Mundo árabe-islámico y Magreb',
    nota: 'Erudito magrebí (fallecido en 1253), referente del género ʿilm al-bāh («ciencia del coito/apetito sexual») y autor de Nuzhat al-albāb (El esparcimiento de los corazones, s. XIII).',
  },
  {
    slug: 'muhammad-al-nafzawi',
    horizonte: 'Mundo árabe-islámico y Magreb',
    nota: 'Autor tunecino de Al-Rawd al-Atir (El jardín perfumado, c. 1410–1430), tratado clave del ʿilm al-bāh magrebí.',
  },
  {
    slug: 'papiros-amorosos-reino-nuevo',
    horizonte: 'África más allá del Magreb',
    nota: 'Poemas amorosos egipcios del Reino Nuevo: papiros Chester Beatty I y Harris 500 (c. 1300–1150 a. C.).',
  },
  {
    slug: 'papiro-satirico-erotico-turin',
    horizonte: 'África más allá del Magreb',
    nota: 'Cat. 2031 / CGT 55001 (Deir el-Medina, Dinastía XX). Yuxtapone fábulas de animales tocando instrumentos con viñetas sexuales caricaturescas para parodiar las normas aristocráticas.',
  },
  {
    slug: 'tradicion-oral-erotica-subsahariana',
    horizonte: 'África más allá del Magreb',
    nota: 'Transmisión oral ritual y material: tradiciones suajili (mashairi y proverbios de telas kanga) y alabanzas yoruba (oríkì). No forzar dentro de categorías librescas.',
  },
  {
    slug: 'ihara-saikaku',
    horizonte: 'Asia Oriental y Meridional',
    nota: 'Inauguró en Osaka los ukiyo-zōshi («libros del mundo flotante») con Kōshoku Ichidai Otoko (1682; ed. Edo 1684 ilustrada por Hishikawa Moronobu) y Kōshoku Gonin Onna (1686).',
  },
  {
    slug: 'manuscritos-mawangdui-fangzhongshu',
    horizonte: 'Asia Oriental y Meridional',
    nota: 'Manuales taoístas de longevidad y alcoba (fangzhongshu, 房中術), documentados desde el siglo II a. C. en Mawangdui.',
  },
  {
    slug: 'jin-ping-mei',
    horizonte: 'Asia Oriental y Meridional',
    nota: 'El ciruelo en el vaso de oro (seudónimo Lanling Xiaoxiao Sheng, 1ª ed. xilográfica 1610). Novela erótico-costumbrista urbana prohibida reiteradamente pero leída en secreto por la élite letrada.',
  },
  {
    slug: 'li-yu',
    horizonte: 'Asia Oriental y Meridional',
    nota: 'Autor de Rou Putuan (La alfombrilla de oración carnal, 1657), gran novela erótico-costumbrista del periodo Qing.',
  },
  {
    slug: 'jayadeva',
    horizonte: 'Asia Oriental y Meridional',
    nota: 'Autor de la lírica sagrada-sensual del Gītagovinda (Bengala, siglo XII).',
  },
  {
    slug: 'kalyanamalla',
    horizonte: 'Asia Oriental y Meridional',
    nota: 'Autor del tratado Ananga Ranga (siglos XV–XVI), traducido clandestinamente al inglés en 1885 por Richard Burton y Forster Fitzgerald Arbuthnot.',
  },
  {
    slug: 'cantares-mexicanos-cuecuechcuicatl',
    horizonte: 'Culturas americanas',
    nota: 'Siglo XVI (ed. UNAM, Miguel León-Portilla, 2011–2019). Conserva los cuecuechcuicatl («cantos de cosquilleo, travesura, picardía») y ahuilcuicatl («cantos de placer o regocijo», estudiados por Patrick Johansson, 2018).',
  },
  {
    slug: 'cantares-de-dzitbalche',
    horizonte: 'Culturas americanas',
    nota: 'Manuscrito en maya yucateco de Campeche (c. 1740), rescatado en 1942 y traducido por Alfredo Barrera Vásquez en 1965. Incluye cantos rituales de deseo y trance amoroso en torno a la flor nikte\'.',
  },
  {
    slug: 'manuscrito-de-huarochiri',
    horizonte: 'Culturas americanas',
    nota: 'Compuesto entre c. 1598 y principios del s. XVII bajo impulso del extirpador Francisco de Ávila (ed. crítica Gerald Taylor, 1987). Conserva mitos de fecundidad y sexualidad sagrada: Cuniraya Viracocha, Cahuillaca y Chaupiñamca.',
  },
  {
    slug: 'ceramica-erotica-moche',
    horizonte: 'Culturas americanas',
    nota: 'Costa norte del Perú (siglos II–VIII d. C.). Vasijas funerarias que articulaban intercambios de energía vital con los ancestros, no pornografía recreativa.',
  },
];

function sqlVal(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchCommonsInfo(fileTitle) {
  const clean = fileTitle.startsWith('File:') ? fileTitle : `File:${fileTitle}`;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(clean)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900&format=json`;
  const d = await fetchJson(url);
  const page = Object.values(d?.query?.pages || {})[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata || {};
  return {
    url: info.thumburl || info.url,
    artist: stripHtml(meta.Artist?.value || meta.Credit?.value || '').slice(0, 100) || 'Wikimedia Commons',
    license: stripHtml(meta.LicenseShortName?.value || '').slice(0, 60) || 'Public domain',
  };
}

async function uploadToR2(imgUrl, slug) {
  const res = await fetch(imgUrl, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Download HTTP ${res.status}`);
  const webp = await sharp(Buffer.from(await res.arrayBuffer()))
    .resize({ width: 800, withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();
  const key = `bento-graph/nodes/${slug}.webp`;
  const tmpFile = path.join(TMP_DIR, `${slug}.webp`);
  fs.writeFileSync(tmpFile, webp);
  execFileSync(
    process.execPath,
    [WRANGLER_BIN, 'r2', 'object', 'put', `${R2_BUCKET}/${key}`, '--file', tmpFile, '--content-type', 'image/webp', '--remote'],
    { cwd: ROOT_DIR, stdio: 'pipe' }
  );
  return { key, publicUrl: `${R2_PUBLIC_BASE}/${key}` };
}

async function resolveWikidataP18(slug, qid) {
  if (!qid) return { r2: null, artist: null, license: null, wikiExtract: null, enlaces: [] };
  let info = null;
  let wikiExtract = null;
  let esTitle = null;
  let enTitle = null;
  try {
    const wd = await fetchJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=claims|sitelinks&format=json`);
    const ent = wd?.entities?.[qid];
    if (ent) {
      const p18 = ent.claims?.P18?.[0]?.mainsnak?.datavalue?.value || null;
      esTitle = ent.sitelinks?.eswiki?.title || null;
      enTitle = ent.sitelinks?.enwiki?.title || null;
      if (p18) info = await fetchCommonsInfo(p18).catch(() => null);
      if (esTitle) {
        const s = await fetchJson(`https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(esTitle)}`).catch(() => null);
        if (s?.extract) wikiExtract = s.extract;
      }
    }
  } catch {}
  let r2 = null;
  if (info?.url) {
    try {
      r2 = await uploadToR2(info.url, slug);
      console.log(`  ✓ [R2 P18] ${slug} -> ${r2.key}`);
    } catch {}
  } else {
    console.log(`  · [Sin P18] ${slug} (${qid})`);
  }
  const enlaces = [];
  if (esTitle) enlaces.push({ label: 'Wikipedia (ES)', url: `https://es.wikipedia.org/wiki/${encodeURIComponent(esTitle.replace(/ /g, '_'))}` });
  if (enTitle) enlaces.push({ label: 'Wikipedia (EN)', url: `https://en.wikipedia.org/wiki/${encodeURIComponent(enTitle.replace(/ /g, '_'))}` });
  enlaces.push({ label: 'Wikidata', url: `https://www.wikidata.org/wiki/${qid}` });
  return { r2, artist: info?.artist || null, license: info?.license || null, wikiExtract, enlaces };
}

async function main() {
  const sqlLines = [];

  console.log('=== 1. Completando QID + R2 P18 en 6 nodos existentes ===');
  for (const u of UPDATE_EXISTING) {
    if (!u.qid) continue;
    const res = await resolveWikidataP18(u.slug, u.qid);
    const sets = [`wikidata_qid = COALESCE(wikidata_qid, ${sqlVal(u.qid)})`, `actualizado_en = datetime('now')`];
    if (res.r2) {
      sets.push(`r2_thumb_key = ${sqlVal(res.r2.key)}`, `primary_image_url = ${sqlVal(res.r2.publicUrl)}`, `img_autor = ${sqlVal(res.artist)}`, `img_licencia = ${sqlVal(res.license)}`);
    }
    sqlLines.push(`UPDATE bento_nodes SET ${sets.join(', ')} WHERE slug = ${sqlVal(u.slug)};`);
  }

  console.log('\n=== 2. Creando 10 nodos bisagra faltantes en D1 + R2 ===');
  for (const n of NEW_NODES) {
    const res = await resolveWikidataP18(n.slug, n.qid);
    const enriched = {
      extracto_wiki_es: res.wikiExtract || n.summary,
      datos_duros: { epoca: n.epoch, territorio: [n.city_name, n.region].filter(Boolean).join(', ') },
      enlaces_externos: res.enlaces,
    };
    const nodeId = `node-colab-${n.slug}`;
    sqlLines.push(
      `INSERT INTO bento_nodes (id, slug, label, type, subtipo_entidad, wikidata_qid, primary_image_url, r2_thumb_key, img_autor, img_licencia, summary, epoch, year_start, year_end, region, city_name, enriched_data, enriched_at, status, actualizado_en) ` +
      `VALUES (${sqlVal(nodeId)}, ${sqlVal(n.slug)}, ${sqlVal(n.label)}, ${sqlVal(n.type)}, ${sqlVal(n.subtipo_entidad)}, ${sqlVal(n.qid)}, ${sqlVal(res.r2?.publicUrl || null)}, ${sqlVal(res.r2?.key || null)}, ${sqlVal(res.artist)}, ${sqlVal(res.license)}, ${sqlVal(n.summary)}, ${sqlVal(n.epoch)}, ${sqlVal(n.year_start)}, ${sqlVal(n.year_end)}, ${sqlVal(n.region)}, ${sqlVal(n.city_name)}, ${sqlVal(JSON.stringify(enriched))}, datetime('now'), 'grounded', datetime('now')) ` +
      `ON CONFLICT(wikidata_qid) DO UPDATE SET ` +
      `primary_image_url = COALESCE(NULLIF(bento_nodes.primary_image_url, ''), excluded.primary_image_url), ` +
      `r2_thumb_key = COALESCE(NULLIF(bento_nodes.r2_thumb_key, ''), excluded.r2_thumb_key), ` +
      `summary = COALESCE(NULLIF(bento_nodes.summary, ''), excluded.summary), ` +
      `actualizado_en = datetime('now');`
    );
    if (n.edge) {
      const srcExpr = `(SELECT id FROM bento_nodes WHERE slug = ${sqlVal(n.slug)} LIMIT 1)`;
      const tgtExpr = `(SELECT id FROM bento_nodes WHERE slug = ${sqlVal(n.edge.target)} LIMIT 1)`;
      const edgeId = `edge-erotica-${n.slug}-${n.edge.target}`.slice(0, 96);
      sqlLines.push(
        `INSERT INTO bento_edges (id, source_id, target_id, layer, category, relation_type, sub_arista, relation_label, nivel_certeza, estado_revision, book_or_source_title) ` +
        `SELECT ${sqlVal(edgeId)}, ${srcExpr}, ${tgtExpr}, 'analitica', 'ANALITICA', ${sqlVal(n.edge.rel)}, ${sqlVal(n.edge.sub)}, ${sqlVal(n.edge.label)}, 'verificado', 'aprobado', ${sqlVal(n.edge.fuente)} ` +
        `WHERE ${srcExpr} IS NOT NULL AND ${tgtExpr} IS NOT NULL ` +
        `ON CONFLICT(source_id, relation_type, COALESCE(sub_arista, ''), target_id, nivel_certeza) DO UPDATE SET estado_revision = 'aprobado';`
      );
      sqlLines.push(
        `INSERT OR IGNORE INTO bento_edge_puzzles (puzzle_slug, edge_id) ` +
        `SELECT 'erotica-oriente-occidente', id FROM bento_edges WHERE source_id = ${srcExpr} AND target_id = ${tgtExpr} AND relation_type = ${sqlVal(n.edge.rel)} LIMIT 1;`
      );
    }
  }

  console.log('\n=== 3. Fusionando notas exactas de Gemini en 16 nodos existentes ===');
  const slugsSql = GEMINI_GLOBAL_NOTES.map((x) => sqlVal(x.slug)).join(',');
  const outRaw = execFileSync(
    process.execPath,
    [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', '--json', '--command', `SELECT slug, enriched_data FROM bento_nodes WHERE slug IN (${slugsSql});`],
    { cwd: ROOT_DIR, encoding: 'utf8' }
  );
  const rows = JSON.parse(outRaw)?.[0]?.results || [];
  const bySlug = new Map(rows.map((r) => [r.slug, r.enriched_data]));
  for (const g of GEMINI_GLOBAL_NOTES) {
    let cur = {};
    try { cur = bySlug.get(g.slug) ? JSON.parse(bySlug.get(g.slug)) : {}; } catch {}
    const merged = { ...cur, horizonte_global: g.horizonte, nota_curatorial_gemini: g.nota, coleccion_hemeroteca: 'Nocturne Salon' };
    sqlLines.push(`UPDATE bento_nodes SET enriched_data = ${sqlVal(JSON.stringify(merged))}, enriched_at = datetime('now'), actualizado_en = datetime('now') WHERE slug = ${sqlVal(g.slug)};`);
  }

  const sqlFile = path.join(TMP_DIR, 'enrich-erotica-global.sql');
  fs.writeFileSync(sqlFile, sqlLines.join('\n') + '\n', 'utf8');
  console.log(`\n📝 Ejecutando ${sqlLines.length} sentencias en D1...`);
  execFileSync(
    process.execPath,
    [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', `--file=${sqlFile}`],
    { cwd: ROOT_DIR, stdio: 'inherit' }
  );
  console.log('✅ Expansión global D1 + R2 completada.');
}

main().catch((e) => { console.error(e); process.exit(1); });
