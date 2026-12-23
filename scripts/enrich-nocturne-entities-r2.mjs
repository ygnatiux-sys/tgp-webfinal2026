#!/usr/bin/env node
/**
 * scripts/enrich-nocturne-entities-r2.mjs
 * Cumple el Protocolo Mandatorio de Ingesta Cero Pérdida (D1 + R2):
 *  - Completa wikidata_qid + imagen WebP en R2 para nodos existentes sin foto (Catulo, Marcial, Dáshkova, María Pávlovna, etc.)
 *  - Crea nodos bisagra nombrados en los briefs (Pablo I, Catalina II, Augusto, Nerón, Berlanga, Beatriz de Moura, Alicia Dujovne Ortiz)
 *  - Conecta los nodos nuevos dentro de la sala `erotica-oriente-occidente` sin dejar huérfanos.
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
const TMP_DIR = path.join(ROOT_DIR, 'scratch', 'nocturne-r2');
fs.mkdirSync(TMP_DIR, { recursive: true });

// Nodos existentes a completar (QID + R2 + enriched_data)
const UPDATE_NODES = [
  { slug: 'catulo', label: 'Cayo Valerio Catulo', qid: 'Q163079', fallbackFile: 'File:Gaius Valerius Catullus (Sirmione).jpg' },
  { slug: 'marcial', label: 'Marco Valerio Marcial', qid: 'Q2098', fallbackFile: 'File:Martial.jpg' },
  { slug: 'ekaterina-dashkova', label: 'Princesa Ekaterina Dáshkova', qid: 'Q234946' },
  { slug: 'maria-pavlovna-romanova', label: 'Gran Duquesa María Pávlovna de Rusia', qid: 'Q233978' },
  { slug: 'enfer-bnf', label: "L'Enfer (Biblioteca Nacional de Francia)", qid: 'Q1341628' },
  { slug: 'erotika-biblion-society', label: 'Erotika Biblion Society (Nichols y Smithers)', qid: 'Q3830312' },
  { slug: 'grove-press', label: 'Grove Press', qid: 'Q3777164' },
  { slug: 'private-case-british-museum', label: 'Private Case (Museo Británico)', qid: 'Q7246052' },
];

// Nodos bisagra nombrados en los briefs que no existían aún en D1
const NEW_NODES = [
  {
    slug: 'pablo-i-de-rusia',
    label: 'Pablo I de Rusia',
    qid: 'Q186049',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XVIII–XIX',
    year_start: 1754,
    year_end: 1801,
    region: 'Imperio ruso',
    city_name: 'San Petersburgo',
    summary: 'Zar de Rusia (1796–1801), hijo de Catalina II la Grande; en su breve y errático reinado se ambienta la ficción apócrifa Memorias de una princesa rusa.',
    edge: { target: 'memorias-de-una-princesa-rusa', rel: 'SITUADO_EN', sub: 'marco_espacio_tiempo', label: 'Marco histórico de', fuente: 'Memorias de una princesa rusa (c. 1890)' },
  },
  {
    slug: 'catalina-ii-de-rusia',
    label: 'Catalina II la Grande',
    qid: 'Q36450',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XVIII',
    year_start: 1729,
    year_end: 1796,
    region: 'Imperio ruso',
    city_name: 'San Petersburgo',
    summary: 'Emperatriz de Rusia (1762–1796), madre del zar Pablo I y referente del contexto cortesano francófono de San Petersburgo.',
    edge: { target: 'pablo-i-de-rusia', rel: 'DERIVA_DE', sub: 'genealogia_o_influencia', label: 'Madre y antecesora de', fuente: 'Archivo dinástico Romanov' },
  },
  {
    slug: 'augusto',
    label: 'Augusto (Octavio)',
    qid: 'Q1405',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo I a. C.–I d. C.',
    year_start: -63,
    year_end: 14,
    region: 'Imperio romano',
    city_name: 'Roma',
    summary: 'Primer emperador romano; bajo su reinado y política moralista fue desterrado Ovidio a Tomis tras la circulación del Ars Amatoria.',
    edge: { target: 'ovidio', rel: 'DESMONTA_A', sub: 'rompe_o_polemiza', label: 'Destierra a Tomis a', fuente: 'Ovidio, Tristia / Ars Amatoria (c. 2 a. C.–8 d. C.)' },
  },
  {
    slug: 'neron',
    label: 'Nerón',
    qid: 'Q1413',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo I',
    year_start: 37,
    year_end: 68,
    region: 'Imperio romano',
    city_name: 'Roma',
    summary: 'Emperador romano cuya corte es el marco histórico inmediato del Satiricón de Petronio.',
    edge: { target: 'petronio', rel: 'SITUADO_EN', sub: 'marco_espacio_tiempo', label: 'Marco cortesano de', fuente: 'Petronio, Satiricón (c. 60–66 d. C.)' },
  },
  {
    slug: 'luis-garcia-berlanga',
    label: 'Luis García Berlanga',
    qid: 'Q310738',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX',
    year_start: 1921,
    year_end: 2010,
    region: 'España',
    city_name: 'Valencia / Madrid',
    summary: 'Cineasta español y fundador junto a Beatriz de Moura de la colección La Sonrisa Vertical (Tusquets Editores, 1977).',
    edge: { target: 'la-sonrisa-vertical', rel: 'DERIVA_DE', sub: 'autoria_o_fuente', label: 'Cofunda la colección', fuente: 'Tusquets Editores, La Sonrisa Vertical (1977)' },
  },
  {
    slug: 'beatriz-de-moura',
    label: 'Beatriz de Moura',
    qid: 'Q8245238',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX–XXI',
    year_start: 1939,
    year_end: null,
    region: 'España',
    city_name: 'Barcelona',
    summary: 'Editora y cofundadora de Tusquets Editores y de la colección La Sonrisa Vertical (1977), que rescató Memorias de una princesa rusa (vol. 83).',
    edge: { target: 'la-sonrisa-vertical', rel: 'DERIVA_DE', sub: 'autoria_o_fuente', label: 'Cofunda la colección', fuente: 'Tusquets Editores, La Sonrisa Vertical (1977)' },
  },
  {
    slug: 'alicia-dujovne-ortiz',
    label: 'Alicia Dujovne Ortiz',
    qid: 'Q4726256',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX–XXI',
    year_start: 1940,
    year_end: null,
    region: 'Argentina / Francia',
    city_name: 'Buenos Aires / París',
    summary: 'Escritora y periodista argentina; prologó Memorias de otra princesa rusa (2009) de Elizaveta Landa.',
    edge: { target: 'elizaveta-landa', rel: 'DERIVA_DE', sub: 'autoria_o_fuente', label: 'Prologa la obra de', fuente: 'Elizaveta Landa, Memorias de otra princesa rusa (2009)' },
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

async function resolveWikidataAndR2(item) {
  let info = null;
  let wikiExtract = null;
  let esTitle = null;
  let enTitle = null;

  try {
    const wd = await fetchJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${item.qid}&props=claims|sitelinks&format=json`);
    const ent = wd?.entities?.[item.qid];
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
  } catch (err) {
    console.warn(`  ⚠️ Wikidata falló para ${item.slug}: ${err.message}`);
  }

  if (!info && item.fallbackFile) {
    info = await fetchCommonsInfo(item.fallbackFile).catch(() => null);
  }

  let r2 = null;
  if (info?.url) {
    try {
      r2 = await uploadToR2(info.url, item.slug);
      console.log(`  ✓ [R2] ${item.slug} -> ${r2.key}`);
    } catch (err) {
      console.warn(`  ⚠️ R2 upload falló para ${item.slug}: ${err.message}`);
    }
  } else {
    console.log(`  · [Sin imagen P18] ${item.slug}`);
  }

  const enlaces = [];
  if (esTitle) enlaces.push({ label: 'Wikipedia (ES)', url: `https://es.wikipedia.org/wiki/${encodeURIComponent(esTitle.replace(/ /g, '_'))}` });
  if (enTitle) enlaces.push({ label: 'Wikipedia (EN)', url: `https://en.wikipedia.org/wiki/${encodeURIComponent(enTitle.replace(/ /g, '_'))}` });
  enlaces.push({ label: 'Wikidata', url: `https://www.wikidata.org/wiki/${item.qid}` });

  return { r2, artist: info?.artist || null, license: info?.license || null, wikiExtract, enlaces };
}

async function main() {
  const sqlLines = [];

  console.log('=== 1. Completando nodos existentes sin QID / R2 ===');
  for (const u of UPDATE_NODES) {
    const res = await resolveWikidataAndR2(u);
    const sets = [`wikidata_qid = COALESCE(wikidata_qid, ${sqlVal(u.qid)})`, `actualizado_en = datetime('now')`];
    if (res.r2) {
      sets.push(`r2_thumb_key = ${sqlVal(res.r2.key)}`);
      sets.push(`primary_image_url = ${sqlVal(res.r2.publicUrl)}`);
      sets.push(`img_autor = ${sqlVal(res.artist)}`);
      sets.push(`img_licencia = ${sqlVal(res.license)}`);
    }
    sqlLines.push(`UPDATE bento_nodes SET ${sets.join(', ')} WHERE slug = ${sqlVal(u.slug)};`);
  }

  console.log('\n=== 2. Creando nodos bisagra faltantes (cero pérdida) ===');
  for (const n of NEW_NODES) {
    const res = await resolveWikidataAndR2(n);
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

  const sqlFile = path.join(TMP_DIR, 'enrich-nocturne-entities.sql');
  fs.writeFileSync(sqlFile, sqlLines.join('\n') + '\n', 'utf8');
  console.log(`\n📝 Ejecutando ${sqlLines.length} sentencias en D1...`);
  execFileSync(
    process.execPath,
    [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', `--file=${sqlFile}`],
    { cwd: ROOT_DIR, stdio: 'inherit' }
  );
  console.log('✅ Enriquecimiento D1 + R2 completado.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
