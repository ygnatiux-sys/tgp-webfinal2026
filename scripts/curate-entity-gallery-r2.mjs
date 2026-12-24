#!/usr/bin/env node
/**
 * scripts/curate-entity-gallery-r2.mjs
 * Galería curada (hasta 10 imágenes WebP en R2) + búsqueda de hasta 3 textos livianos (<=120 KB) / HITL
 * para nodos de `tgp-bento-graph` (Cloudflare D1).
 *
 * Uso:
 *   node scripts/curate-entity-gallery-r2.mjs --slugs=antoine-court-de-gebelin,jean-sylvain-bailly --with-texts
 *   node scripts/curate-entity-gallery-r2.mjs --slugs=antoine-court-de-gebelin --dry-run
 *   node scripts/curate-entity-gallery-r2.mjs --limit=10 --force
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const WRANGLER_BIN = path.join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const R2_BUCKET = 'tgp-storage';
const R2_PUBLIC_BASE = 'https://storage.thegreatpuzzleproject.com';
const UA = 'TGP-Atlas-Archivist/1.0 (https://atlas.thegreatpuzzleproject.com)';

const MAX_IMAGES = 10;
const MIN_WIKI_BEFORE_GALLICA = 6;
const MIN_WIDTH_PX = 600;
const MAX_WIDTH_PX = 1200;
const WEBP_QUALITY = 82;
const MAX_TEXTS = 3;
const AUTO_TEXT_MAX_KB = 120;

const TMP_DIR = path.join(ROOT_DIR, 'scratch', 'grafo-galeria');
fs.mkdirSync(TMP_DIR, { recursive: true });

function parseArgs(argv) {
  const opts = { slugs: [], limit: 5, dryRun: false, force: false, withTexts: false };
  for (const a of argv) {
    if (a.startsWith('--slugs=')) {
      opts.slugs = a.slice('--slugs='.length).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    } else if (a.startsWith('--limit=')) {
      opts.limit = Math.max(1, Number(a.slice('--limit='.length)) || 5);
    } else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--with-texts') opts.withTexts = true;
  }
  return opts;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sqlVal = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractYear(text) {
  const m = String(text || '').match(/\b(1[0-9]{3}|20[0-2][0-9]|[5-9][0-9]{2})\b/);
  return m ? m[1] : null;
}

function isDisallowedCommonsTitle(title) {
  const t = String(title || '').toLowerCase();
  if (!/\.(jpg|jpeg|png|webp)$/.test(t)) return true; // excluye svg, pdf, djvu, tif, ogv, webm
  if (/(locator|blank_map|location_map|map_of|flag_of|coat_of_arms|signature|autograph|grave|tombstone|plaque|street_sign|metro_station|icon|logo)/.test(t)) {
    return true;
  }
  return false;
}

async function fetchJson(url) {
  await sleep(350);
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url) {
  await sleep(450);
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

// ── PASO A: WIKIDATA + WIKIMEDIA COMMONS ─────────────────────────────────────
async function gatherWikimediaCandidates(node) {
  const titles = new Set();
  const qid = (node.wikidata_qid || '').trim().toUpperCase();
  const catCandidates = new Set();
  catCandidates.add(node.label);
  catCandidates.add(node.label.replace(/-/g, ' '));
  catCandidates.add(node.label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/-/g, ' '));

  if (qid && /^Q\d+$/.test(qid)) {
    try {
      const wd = await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&redirects=yes&props=claims|sitelinks&format=json`
      );
      const ent = Object.values(wd?.entities || {})[0];
      if (ent && !ent.missing) {
        const p18 = ent.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
        if (p18) titles.add(p18.startsWith('File:') ? p18 : `File:${p18}`);
        const p373 = ent.claims?.P373?.[0]?.mainsnak?.datavalue?.value;
        if (p373) catCandidates.add(p373);
      }
    } catch (e) {
      console.warn(`  ⚠️ Wikidata falló para ${node.slug}: ${e.message}`);
    }
  }

  // Miembros de categoría en Commons (alta precisión)
  for (const catName of catCandidates) {
    if (titles.size >= MAX_IMAGES * 2) break;
    try {
      const cat = await fetchJson(
        `https://commons.wikimedia.org/w/api.php?action=query&list=categorymembers&cmtitle=${encodeURIComponent(`Category:${catName}`)}&cmtype=file&cmlimit=20&format=json`
      );
      for (const m of cat?.query?.categorymembers || []) {
        if (m.title && !isDisallowedCommonsTitle(m.title)) titles.add(m.title);
      }
    } catch {}
  }

  // Búsqueda complementaria en Commons (sin comillas rígidas, con y sin tildes)
  if (titles.size < MAX_IMAGES) {
    const cleanQuery = node.label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/-/g, ' ');
    for (const q of [node.label, cleanQuery]) {
      if (titles.size >= MAX_IMAGES * 2) break;
      try {
        const s = await fetchJson(
          `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srnamespace=6&srlimit=15&format=json`
        );
        for (const hit of s?.query?.search || []) {
          if (hit.title && !isDisallowedCommonsTitle(hit.title)) titles.add(hit.title);
        }
      } catch {}
    }
  }

  const valid = [];
  const titleList = Array.from(titles).slice(0, 24);
  if (titleList.length === 0) return valid;

  try {
    const infoUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titleList.join('|'))}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=${MAX_WIDTH_PX}&format=json`;
    const data = await fetchJson(infoUrl);
    for (const page of Object.values(data?.query?.pages || {})) {
      if (isDisallowedCommonsTitle(page.title)) continue;
      const info = page?.imageinfo?.[0];
      if (!info || !info.width || info.width < MIN_WIDTH_PX) continue;
      if (!/^image\/(jpeg|png|webp)$/i.test(info.mime || '')) continue;
      const meta = info.extmetadata || {};
      const cleanTitle = stripHtml(meta.ObjectName?.value || page.title.replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ')).slice(0, 120);
      const artist = stripHtml(meta.Artist?.value || meta.Credit?.value || 'Wikimedia Commons').slice(0, 90);
      const license = stripHtml(meta.LicenseShortName?.value || 'Dominio Público').slice(0, 50);
      const fecha = extractYear(stripHtml(meta.DateTimeOriginal?.value || cleanTitle));
      valid.push({
        downloadUrl: info.thumburl || info.url,
        titulo: cleanTitle,
        fecha,
        fuente: 'Wikimedia',
        credito: `${artist} · ${license}`,
        url_origen: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
      });
    }
  } catch (e) {
    console.warn(`  ⚠️ Commons imageinfo falló para ${node.slug}: ${e.message}`);
  }

  return valid.slice(0, MAX_IMAGES);
}

// ── PASO B: RESPALDO GALLICA BnF (SRU + IIIF) ────────────────────────────────
async function gatherGallicaCandidates(node, needed) {
  if (needed <= 0) return [];
  const cql = `(gallica all "${node.label.replace(/"/g, '')}") and (dc.type all "image")`;
  const url = `https://gallica.bnf.fr/SRU?operation=searchRetrieve&version=1.2&maximumRecords=${Math.min(needed + 4, 12)}&query=${encodeURIComponent(cql)}`;
  const results = [];
  try {
    const xml = await fetchText(url);
    const records = xml.split(/<srw:record>/i).slice(1);
    const seenArks = new Set();
    for (const rec of records) {
      const arkMatch = rec.match(/ark:\/12148\/([a-z0-9]+)/i);
      if (!arkMatch) continue;
      const arkId = arkMatch[1];
      if (seenArks.has(arkId)) continue;
      seenArks.add(arkId);

      const titleMatch = rec.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
      const dateMatch = rec.match(/<dc:date[^>]*>([\s\S]*?)<\/dc:date>/i);
      const creatorMatch = rec.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
      const titulo = stripHtml(titleMatch?.[1] || `${node.label} (Gallica BnF)`).slice(0, 120);
      const fecha = extractYear(stripHtml(dateMatch?.[1] || titulo));
      const creator = stripHtml(creatorMatch?.[1] || 'BnF').slice(0, 70);

      results.push({
        downloadUrl: `https://gallica.bnf.fr/iiif/ark:/12148/${arkId}/f1/full/${MAX_WIDTH_PX},/0/native.jpg`,
        titulo,
        fecha,
        fuente: 'Gallica',
        credito: `${creator} · Dominio Público / BnF`,
        url_origen: `https://gallica.bnf.fr/ark:/12148/${arkId}`,
      });
      if (results.length >= needed) break;
    }
  } catch (e) {
    console.warn(`  ⚠️ Gallica SRU falló para ${node.slug}: ${e.message}`);
  }
  return results;
}

// ── PASO D: TEXTOS PRIMARIOS LIVIANOS (<= 120 KB) + COLA HITL ────────────────
async function gatherPrimaryTexts(node, dryRun) {
  const texts = [];
  const langs = ['fr', 'en', 'es'];
  const seenUrls = new Set();

  for (const lang of langs) {
    if (texts.length >= MAX_TEXTS) break;
    try {
      const api = `https://${lang}.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`"${node.label}"`)}&srnamespace=0&srlimit=3&format=json`;
      const d = await fetchJson(api);
      for (const hit of d?.query?.search || []) {
        if (texts.length >= MAX_TEXTS) break;
        const pageTitle = (hit.title || '').trim();
        if (!pageTitle || pageTitle.includes('/')) continue;
        const encoded = encodeURIComponent(pageTitle.replace(/ /g, '_'));
        const htmlUrl = `https://${lang}.wikisource.org/api/rest_v1/page/html/${encoded}`;
        const webUrl = `https://${lang}.wikisource.org/wiki/${encoded}`;
        if (seenUrls.has(webUrl)) continue;
        seenUrls.add(webUrl);

        // Estimar peso (size en bytes devuelto por MediaWiki search)
        const approxKb = Math.max(1, Math.round((Number(hit.size) || 0) / 1024));
        const textSlug = pageTitle
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'texto';

        if (approxKb <= AUTO_TEXT_MAX_KB) {
          let r2HtmlUrl = null;
          if (!dryRun) {
            try {
              const rawHtml = await fetchText(htmlUrl);
              const realKb = Math.max(1, Math.round(Buffer.byteLength(rawHtml, 'utf8') / 1024));
              if (realKb <= AUTO_TEXT_MAX_KB) {
                const key = `biblioteca/${node.slug}/originales/${textSlug}-${lang}.html`;
                const tmpHtml = path.join(TMP_DIR, `${node.slug}-${textSlug}-${lang}.html`);
                fs.writeFileSync(tmpHtml, rawHtml, 'utf8');
                execFileSync(
                  process.execPath,
                  [WRANGLER_BIN, 'r2', 'object', 'put', `${R2_BUCKET}/${key}`, '--file', tmpHtml, '--content-type', 'text/html; charset=utf-8', '--remote'],
                  { cwd: ROOT_DIR, stdio: 'pipe' }
                );
                r2HtmlUrl = `${R2_PUBLIC_BASE}/${key}`;
                console.log(`    ✓ [TXT LIVIANO R2] ${pageTitle} (${realKb} KB) -> ${key}`);
              }
            } catch {}
          }
          texts.push({
            titulo: pageTitle,
            idioma: lang,
            fuente: 'Wikisource',
            peso_kb: approxKb,
            estado: r2HtmlUrl ? 'descargado' : (dryRun ? 'dry_run_liviano' : 'pendiente_hitl'),
            url_r2: r2HtmlUrl,
            url_origen: webUrl,
          });
        } else {
          console.log(`    ⏸ [TXT PESADO -> HITL] ${pageTitle} (${approxKb} KB > ${AUTO_TEXT_MAX_KB} KB)`);
          texts.push({
            titulo: pageTitle,
            idioma: lang,
            fuente: 'Wikisource',
            peso_kb: approxKb,
            estado: 'pendiente_hitl',
            url_r2: null,
            url_origen: webUrl,
          });
        }
      }
    } catch {}
  }

  return texts;
}

// ── PASO C: SHARP -> WEBP -> R2 -> D1 ────────────────────────────────────────
async function processAndUploadImages(node, candidates, dryRun) {
  const gallery = [];
  let idx = 0;

  for (const c of candidates) {
    if (gallery.length >= MAX_IMAGES) break;
    try {
      await sleep(300);
      const res = await fetch(c.downloadUrl, { headers: { 'User-Agent': UA } });
      if (!res.ok) continue;
      const rawBuf = Buffer.from(await res.arrayBuffer());
      const meta = await sharp(rawBuf).metadata();
      if (!meta.width || meta.width < MIN_WIDTH_PX) continue;

      const webpBuf = await sharp(rawBuf)
        .resize({ width: MAX_WIDTH_PX, withoutEnlargement: true })
        .webp({ quality: WEBP_QUALITY })
        .toBuffer();

      idx++;
      const num = String(idx).padStart(2, '0');
      const r2Key = `grafo-galeria/${node.slug}/${num}.webp`;
      const localPath = path.join(TMP_DIR, node.slug, `${num}.webp`);
      fs.mkdirSync(path.dirname(localPath), { recursive: true });
      fs.writeFileSync(localPath, webpBuf);

      if (!dryRun) {
        execFileSync(
          process.execPath,
          [WRANGLER_BIN, 'r2', 'object', 'put', `${R2_BUCKET}/${r2Key}`, '--file', localPath, '--content-type', 'image/webp', '--remote'],
          { cwd: ROOT_DIR, stdio: 'pipe' }
        );
      }

      gallery.push({
        url_r2: `${R2_PUBLIC_BASE}/${r2Key}`,
        titulo: c.titulo,
        fecha: c.fecha,
        fuente: c.fuente,
        credito: c.credito,
        url_origen: c.url_origen,
      });
      console.log(`  ✓ [${dryRun ? 'DRY-RUN' : 'R2'} ${c.fuente}] ${r2Key} (${Math.round(webpBuf.length / 1024)} KB) — ${c.titulo.slice(0, 55)}`);
    } catch (e) {
      console.warn(`  ⚠️ Saltada (${c.fuente}): ${e.message}`);
    }
  }

  return gallery;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const whereClause = opts.slugs.length > 0
    ? `WHERE slug IN (${opts.slugs.map(sqlVal).join(',')})`
    : `WHERE status = 'grounded' ORDER BY id ASC LIMIT ${opts.limit}`;

  const raw = execFileSync(
    process.execPath,
    [
      WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', '--json',
      '--command', `SELECT id, slug, label, wikidata_qid, galeria_json, textos_primarios_json FROM bento_nodes ${whereClause};`,
    ],
    { cwd: ROOT_DIR, encoding: 'utf8' }
  );
  const nodes = JSON.parse(raw)?.[0]?.results || [];
  if (nodes.length === 0) {
    console.log('No se encontraron nodos para procesar.');
    return;
  }

  const sqlLines = [];
  const report = [];

  for (const node of nodes) {
    let existingGallery = [];
    try { existingGallery = node.galeria_json ? JSON.parse(node.galeria_json) : []; } catch {}
    if (!opts.force && Array.isArray(existingGallery) && existingGallery.length > 0) {
      console.log(`↷ Omitido por idempotencia (${existingGallery.length} imgs): ${node.slug} (usá --force para regenerar)`);
      continue;
    }

    console.log(`\n═══ Curando galería: ${node.label} (${node.slug} · ${node.wikidata_qid || 'sin QID'}) ═══`);
    const wikiImgs = await gatherWikimediaCandidates(node);
    console.log(`  · Wikimedia válidas (>=${MIN_WIDTH_PX}px): ${wikiImgs.length}`);

    let gallicaImgs = [];
    if (wikiImgs.length < MIN_WIKI_BEFORE_GALLICA) {
      const needed = MAX_IMAGES - wikiImgs.length;
      gallicaImgs = await gatherGallicaCandidates(node, needed);
      console.log(`  · Gallica BnF respaldo: ${gallicaImgs.length}`);
    }

    const allCandidates = [...wikiImgs, ...gallicaImgs];
    const gallery = await processAndUploadImages(node, allCandidates, opts.dryRun);

    let texts = [];
    if (opts.withTexts) {
      console.log(`  · Buscando hasta ${MAX_TEXTS} textos primarios (auto <= ${AUTO_TEXT_MAX_KB} KB, resto HITL)...`);
      texts = await gatherPrimaryTexts(node, opts.dryRun);
    }

    if (!opts.dryRun) {
      const setParts = [`galeria_json = ${sqlVal(JSON.stringify(gallery))}`, `actualizado_en = datetime('now')`];
      if (opts.withTexts) setParts.push(`textos_primarios_json = ${sqlVal(JSON.stringify(texts))}`);
      // Si el nodo no tenía miniatura principal, promocionar la #1 de la galería
      if (gallery[0]) {
        const firstKey = gallery[0].url_r2.replace(`${R2_PUBLIC_BASE}/`, '');
        setParts.push(
          `r2_thumb_key = COALESCE(NULLIF(r2_thumb_key, ''), ${sqlVal(firstKey)})`,
          `primary_image_url = COALESCE(NULLIF(primary_image_url, ''), ${sqlVal(gallery[0].url_r2)})`
        );
      }
      sqlLines.push(`UPDATE bento_nodes SET ${setParts.join(', ')} WHERE slug = ${sqlVal(node.slug)};`);
    }

    report.push({ slug: node.slug, label: node.label, imagenes: gallery.length, textos: texts.length, galeria: gallery, textos_primarios: texts });
  }

  const reportPath = path.join(TMP_DIR, 'last-curation-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(`\n📄 Reporte guardado en: ${reportPath}`);

  if (!opts.dryRun && sqlLines.length > 0) {
    const sqlFile = path.join(TMP_DIR, 'update-galeria.sql');
    fs.writeFileSync(sqlFile, sqlLines.join('\n') + '\n', 'utf8');
    console.log(`🚀 Actualizando ${sqlLines.length} nodos en Cloudflare D1...`);
    execFileSync(
      process.execPath,
      [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', `--file=${sqlFile}`],
      { cwd: ROOT_DIR, stdio: 'inherit' }
    );
    console.log('✅ Galería y textos actualizados en D1.');
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
