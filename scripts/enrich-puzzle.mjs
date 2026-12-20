/**
 * scripts/enrich-puzzle.mjs
 * Herramienta CLI reutilizable para enriquecer cualquier Puzzle temático en D1 + R2:
 *   npm run enrich-puzzle -- --slug=tango --dry-run
 *   npm run enrich-puzzle -- --slug=tango
 *   npm run enrich-puzzle -- --slug=tango --force
 *
 * Características:
 *  - Solo procesa nodos sin `enriched_data` (salvo `--force`).
 *  - Modo `--dry-run`: busca candidatos Q-ID para homónimos y muestra el preview sin escribir.
 *  - Lista blanca de propiedades Wikidata por `subtipo_entidad` + mapeador de enlaces externos.
 *  - Miniaturas vía Wikipedia REST Summary API (o P18 fallback), convertidas con `sharp` a WebP <=400px,
 *    subidas una sola vez a R2 `tgp-storage` bajo `vault-media/entidades/{qid_o_slug}.webp` (chequeo HEAD).
 *  - Cero hotlinking a Wikimedia en frontend y protección total de curaduría propia (`COALESCE`).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import sharp from 'sharp';

const USER_AGENT = 'TGP-EnrichPuzzle/1.0 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)';
const R2_BUCKET = 'tgp-storage';
const R2_PUBLIC_BASE = 'https://storage.thegreatpuzzleproject.com';
const D1_NAME = 'tgp-bento-graph';

const argv = process.argv.slice(2);
const slugArg = argv.find((a) => a.startsWith('--slug='))?.split('=')[1]?.trim().toLowerCase();
const isDryRun = argv.includes('--dry-run');
const isForce = argv.includes('--force');

if (!slugArg || !/^[a-z0-9-]+$/.test(slugArg)) {
  console.error('Uso: npm run enrich-puzzle -- --slug=<puzzle> [--dry-run] [--force]');
  process.exit(1);
}

const SUBTIPO_TO_ENTITY_TYPE = {
  persona: 'person',
  obra: 'work',
  institucion: 'group',
  lugar: 'place',
  hecho: 'event',
  periodo: 'event',
  concepto_simbolo: 'concept'
};

// Lista blanca configurable de archivos externos valiosos (Propiedad Wikidata -> Generador de URL)
const EXTERNAL_ARCHIVE_WHITELIST = [
  { prop: 'P856', id: 'official_website', label: 'Sitio oficial', build: (v) => v },
  { prop: 'P373', id: 'commons', label: 'Wikimedia Commons', build: (v) => `https://commons.wikimedia.org/wiki/Category:${encodeURIComponent(v.replace(/ /g, '_'))}` },
  { prop: 'P5769', id: 'todotango', label: 'Todotango', build: (v) => `https://www.todotango.com/creadores/ficha/${encodeURIComponent(v)}/` },
  { prop: 'P244', id: 'loc', label: 'Library of Congress', build: (v) => `https://id.loc.gov/authorities/names/${encodeURIComponent(v)}` },
  { prop: 'P268', id: 'bnf', label: 'BnF (Francia)', build: (v) => `https://catalogue.bnf.fr/ark:/12148/cb${encodeURIComponent(v)}` },
  { prop: 'P839', id: 'imslp', label: 'IMSLP (Partituras)', build: (v) => `https://imslp.org/wiki/${encodeURIComponent(v.replace(/ /g, '_'))}` },
  { prop: 'P1953', id: 'discogs', label: 'Discogs', build: (v) => `https://www.discogs.com/artist/${encodeURIComponent(v)}` },
  { prop: 'P1902', id: 'spotify', label: 'Spotify', build: (v) => `https://open.spotify.com/artist/${encodeURIComponent(v)}` },
  { prop: 'P214', id: 'viaf', label: 'VIAF', build: (v) => `https://viaf.org/viaf/${encodeURIComponent(v)}` }
];

function sqlStr(v) {
  if (v === null || v === undefined) return 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
  if (!res.ok) return null;
  return res.json();
}

function runD1Query(sql) {
  const oneLine = sql.replace(/\s+/g, ' ').trim();
  const cmd = `npx wrangler d1 execute ${D1_NAME} --remote --json --command "${oneLine.replace(/"/g, '\\"')}"`;
  const out = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const parsed = JSON.parse(out.slice(out.indexOf('[')));
  return parsed[0]?.results || [];
}

function firstStringClaim(claims, prop) {
  return claims?.[prop]?.[0]?.mainsnak?.datavalue?.value || null;
}

function firstTimeClaim(claims, prop) {
  const raw = claims?.[prop]?.[0]?.mainsnak?.datavalue?.value?.time;
  if (!raw) return null;
  const m = String(raw).match(/^([+-]?\d+)-(\d{2})-(\d{2})/);
  if (!m) return null;
  const yr = parseInt(m[1], 10);
  if (m[2] === '00') return String(yr);
  if (m[3] === '00') return `${yr}-${m[2]}`;
  return `${yr}-${m[2]}-${m[3]}`;
}

function listEntityIdsClaim(claims, prop, max = 5) {
  const arr = claims?.[prop] || [];
  return arr
    .map((c) => c?.mainsnak?.datavalue?.value?.id)
    .filter(Boolean)
    .slice(0, max);
}

function firstCoordClaim(claims) {
  const v = claims?.P625?.[0]?.mainsnak?.datavalue?.value;
  if (v && typeof v.latitude === 'number' && typeof v.longitude === 'number') {
    return { lat: v.latitude, lng: v.longitude };
  }
  return null;
}

async function fetchLabelsBatch(qids) {
  const unique = Array.from(new Set(qids.filter((q) => /^Q\d+$/.test(q))));
  const map = new Map();
  if (unique.length === 0) return map;
  for (let i = 0; i < unique.length; i += 45) {
    const slice = unique.slice(i, i + 45).join('|');
    const data = await fetchJson(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${slice}&props=labels&languages=es|en&format=json`
    );
    const entities = data?.entities || {};
    for (const [qid, ent] of Object.entries(entities)) {
      const label = ent?.labels?.es?.value || ent?.labels?.en?.value;
      if (label) map.set(qid, label);
    }
  }
  return map;
}

async function searchCandidates(query) {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=es&limit=3&format=json`;
  const data = await fetchJson(url);
  return (data?.search || []).map((h) => ({
    qid: h.id,
    label: h.label,
    description: h.description || ''
  }));
}

async function fetchWikiSummaryAndThumb(esTitle, p18Filename) {
  let extracto = null;
  let thumbUrl = null;
  let imgAutor = null;
  let imgLicencia = null;

  if (esTitle) {
    const restUrl = `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(esTitle.replace(/ /g, '_'))}`;
    const summary = await fetchJson(restUrl);
    if (summary) {
      if (summary.extract) extracto = String(summary.extract).trim();
      if (summary.thumbnail?.source) thumbUrl = summary.thumbnail.source;
      else if (summary.originalimage?.source) thumbUrl = summary.originalimage.source;
    }
  }

  if (!thumbUrl && p18Filename) {
    const cleanFile = p18Filename.replace(/ /g, '_');
    thumbUrl = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(cleanFile)}?width=400`;
  }

  // Obtener créditos reales de Commons si tenemos nombre de archivo P18
  if (p18Filename) {
    const cleanFile = p18Filename.replace(/ /g, '_');
    const metaUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent('File:' + cleanFile)}&prop=imageinfo&iiprop=extmetadata&format=json`;
    const mJson = await fetchJson(metaUrl);
    const pages = Object.values(mJson?.query?.pages || {});
    const ext = pages?.[0]?.imageinfo?.[0]?.extmetadata || {};
    if (ext.Artist?.value) imgAutor = stripHtml(ext.Artist.value).slice(0, 140);
    if (ext.LicenseShortName?.value) imgLicencia = stripHtml(ext.LicenseShortName.value).slice(0, 80);
  }

  return {
    extracto,
    thumbUrl,
    imgAutor: imgAutor || 'Wikimedia Commons',
    imgLicencia: imgLicencia || 'Wikimedia / Wikipedia Summary'
  };
}

async function checkR2Exists(r2Key) {
  try {
    const res = await fetch(`${R2_PUBLIC_BASE}/${r2Key}`, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

async function downloadConvertAndUploadR2(sourceUrl, r2Key) {
  const res = await fetch(sourceUrl, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'image/webp,image/jpeg,image/png,image/*;q=0.8' },
    redirect: 'follow'
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} descargando ${sourceUrl}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const webpBuf = await sharp(buf)
    .resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  const tmpFile = path.join(os.tmpdir(), `tgp-enrich-${Date.now()}-${Math.random().toString(36).slice(2)}.webp`);
  fs.writeFileSync(tmpFile, webpBuf);
  try {
    execSync(
      `npx wrangler r2 object put "${R2_BUCKET}/${r2Key}" --remote --file "${tmpFile}" --content-type "image/webp" --cache-control "public, max-age=31536000, immutable"`,
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
  return webpBuf.byteLength;
}

async function main() {
  console.log(`\n=== TGP Enrich Puzzle: "${slugArg}" (${isDryRun ? 'DRY-RUN' : 'APPLY'}${isForce ? ' · FORCE' : ''}) ===\n`);

  const whereEnriched = isForce ? '' : "AND (n.enriched_data IS NULL OR TRIM(n.enriched_data) = '')";
  const nodes = runD1Query(
    `SELECT DISTINCT n.id, n.slug, n.label, n.type, n.subtipo_entidad, n.wikidata_qid, n.summary, n.r2_thumb_key, n.primary_image_url, n.enriched_at
     FROM bento_nodes n
     JOIN bento_edges e ON (e.source_id = n.id OR e.target_id = n.id)
     JOIN bento_edge_puzzles ep ON ep.edge_id = e.id
     WHERE ep.puzzle_slug = '${slugArg}' ${whereEnriched}
     ORDER BY n.label ASC;`
  );

  if (nodes.length === 0) {
    console.log(`No hay nodos pendientes de enriquecer en el puzzle "${slugArg}" (usá --force para re-procesar).`);
    return;
  }

  console.log(`Encontrados ${nodes.length} nodo(s) para procesar.\n`);

  const missingQid = nodes.filter((n) => !n.wikidata_qid || !/^Q\d+$/i.test(n.wikidata_qid));
  if (missingQid.length > 0) {
    console.log(`--- Nodos sin wikidata_qid (${missingQid.length}) — Candidatos para desambiguación ---`);
    for (const n of missingQid) {
      const cands = await searchCandidates(n.label);
      console.log(`  * ${n.label} (${n.id}):`);
      for (const c of cands) {
        console.log(`      - ${c.qid}: ${c.label} — ${c.description}`);
      }
    }
    console.log('');
  }

  const withQid = nodes.filter((n) => n.wikidata_qid && /^Q\d+$/i.test(n.wikidata_qid));
  if (withQid.length === 0) return;

  // 1. Traer entidades en lote desde Wikidata wbgetentities
  const qidsParam = withQid.map((n) => n.wikidata_qid.toUpperCase()).join('|');
  const wdData = await fetchJson(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qidsParam}&props=claims|sitelinks|labels|descriptions&languages=es|en&format=json`
  );
  const entities = wdData?.entities || {};

  // Recolectar QIDs referenciados por la lista blanca para resolver sus etiquetas en 1 llamada
  const refQids = [];
  for (const n of withQid) {
    const claims = entities[n.wikidata_qid.toUpperCase()]?.claims || {};
    for (const prop of ['P19', 'P20', 'P27', 'P106', 'P1303', 'P50', 'P86', 'P136', 'P17', 'P131', 'P159', 'P112']) {
      refQids.push(...listEntityIdsClaim(claims, prop, 5));
    }
  }
  const labelsMap = await fetchLabelsBatch(refQids);

  const sqlUpdates = [];
  const summaryReport = [];

  for (const n of withQid) {
    const qid = n.wikidata_qid.toUpperCase();
    const ent = entities[qid];
    if (!ent) {
      console.log(`  [SKIP] ${n.label} (${qid}): no devuelto por Wikidata`);
      continue;
    }

    const claims = ent.claims || {};
    const entityType = SUBTIPO_TO_ENTITY_TYPE[n.subtipo_entidad] || (n.type === 'autor' ? 'person' : 'concept');
    const esTitle = ent.sitelinks?.eswiki?.title || null;
    const p18 = firstStringClaim(claims, 'P18');

    // Lista blanca de datos duros según entity_type
    const datosDuros = {};
    const mapLabels = (prop, max = 5) =>
      listEntityIdsClaim(claims, prop, max)
        .map((id) => labelsMap.get(id))
        .filter(Boolean);

    if (entityType === 'person') {
      const nac = firstTimeClaim(claims, 'P569');
      const fal = firstTimeClaim(claims, 'P570');
      const lNac = mapLabels('P19', 1)[0];
      const lFal = mapLabels('P20', 1)[0];
      const nacl = mapLabels('P27', 3);
      const ocup = mapLabels('P106', 5);
      const inst = mapLabels('P1303', 4);
      if (nac) datosDuros.nacimiento = nac;
      if (lNac) datosDuros.lugar_nacimiento = lNac;
      if (fal) datosDuros.fallecimiento = fal;
      if (lFal) datosDuros.lugar_fallecimiento = lFal;
      if (nacl.length) datosDuros.nacionalidad = nacl;
      if (ocup.length) datosDuros.ocupaciones = ocup;
      if (inst.length) datosDuros.instrumentos = inst;
    } else if (entityType === 'work') {
      const pub = firstTimeClaim(claims, 'P577') || firstTimeClaim(claims, 'P571');
      const comp = mapLabels('P86', 3);
      const autor = mapLabels('P50', 3);
      const gen = mapLabels('P136', 3);
      if (pub) datosDuros.publicacion = pub;
      if (comp.length) datosDuros.compositor = comp;
      if (autor.length) datosDuros.autor = autor;
      if (gen.length) datosDuros.genero = gen;
    } else if (entityType === 'place') {
      const pais = mapLabels('P17', 2);
      const fund = firstTimeClaim(claims, 'P571');
      if (pais.length) datosDuros.pais = pais;
      if (fund) datosDuros.fundacion = fund;
    } else {
      const inicio = firstTimeClaim(claims, 'P571') || firstTimeClaim(claims, 'P580');
      const fin = firstTimeClaim(claims, 'P582');
      const fundadores = mapLabels('P112', 3);
      const ubic = mapLabels('P159', 2).length ? mapLabels('P159', 2) : mapLabels('P131', 2);
      if (inicio) datosDuros.inicio = inicio;
      if (fin) datosDuros.fin = fin;
      if (fundadores.length) datosDuros.fundadores = fundadores;
      if (ubic.length) datosDuros.ubicacion = ubic;
    }

    const coords = firstCoordClaim(claims);

    // Mapeador de enlaces externos por lista blanca
    const enlacesExternos = [];
    if (esTitle) {
      enlacesExternos.push({
        id: 'wikipedia_es',
        label: 'Wikipedia (ES)',
        url: `https://es.wikipedia.org/wiki/${encodeURIComponent(esTitle.replace(/ /g, '_'))}`
      });
    }
    enlacesExternos.push({
      id: 'wikidata',
      label: 'Wikidata',
      url: `https://www.wikidata.org/wiki/${qid}`
    });

    for (const spec of EXTERNAL_ARCHIVE_WHITELIST) {
      const val = firstStringClaim(claims, spec.prop);
      if (val && typeof val === 'string' && val.trim() !== '') {
        enlacesExternos.push({
          id: spec.id,
          label: spec.label,
          url: spec.build(val.trim())
        });
      }
    }

    // Wikipedia REST Summary + Fallback P18
    const { extracto, thumbUrl, imgAutor, imgLicencia } = await fetchWikiSummaryAndThumb(esTitle, p18);

    // Ruta canónica R2: vault-media/entidades/{wikidata_qid_o_slug}.webp
    const r2Key = `vault-media/entidades/${qid}.webp`;
    let r2Status = 'sin_imagen';
    let finalR2Key = n.r2_thumb_key || null;

    if (thumbUrl) {
      const existsInR2 = await checkR2Exists(r2Key);
      if (existsInR2) {
        r2Status = 'reutilizada_r2';
        finalR2Key = r2Key;
      } else if (isDryRun) {
        r2Status = 'subiria_webp_400px';
        finalR2Key = r2Key;
      } else {
        try {
          const bytes = await downloadConvertAndUploadR2(thumbUrl, r2Key);
          r2Status = `subida_webp (${Math.round(bytes / 1024)} KB)`;
          finalR2Key = r2Key;
        } catch (err) {
          r2Status = `error_img (${err.message})`;
        }
      }
    }

    const enrichedPayload = {
      schema_version: 1,
      entity_type: entityType,
      wikidata_qid: qid,
      datos_duros: datosDuros,
      ...(extracto ? { extracto_wiki_es: extracto.slice(0, 700) } : {}),
      enlaces_externos: enlacesExternos
    };

    const r2FullUrl = finalR2Key ? `${R2_PUBLIC_BASE}/${finalR2Key}` : null;
    summaryReport.push({
      slug: n.slug,
      qid,
      entity_type: entityType,
      r2_status: r2Status,
      links: enlacesExternos.map((l) => l.id),
      bytes_json: Buffer.byteLength(JSON.stringify(enrichedPayload), 'utf8')
    });

    if (!isDryRun) {
      const enrichedJsonStr = JSON.stringify(enrichedPayload);
      const latSql = coords ? coords.lat : 'NULL';
      const lngSql = coords ? coords.lng : 'NULL';
      const wikiSourceExpr = thumbUrl
        ? `json_set(CASE WHEN json_valid(metadata_json) THEN metadata_json ELSE '{}' END, '$.wikimedia_source_url', ${sqlStr(thumbUrl)})`
        : `metadata_json`;

      sqlUpdates.push(
        `UPDATE bento_nodes SET
          enriched_data = ${sqlStr(enrichedJsonStr)},
          enriched_at = datetime('now'),
          summary = COALESCE(NULLIF(TRIM(summary), ''), ${sqlStr(extracto ? extracto.slice(0, 420) : null)}),
          r2_thumb_key = COALESCE(NULLIF(TRIM(r2_thumb_key), ''), ${sqlStr(finalR2Key)}),
          primary_image_url = COALESCE(NULLIF(TRIM(primary_image_url), ''), ${sqlStr(r2FullUrl)}),
          img_autor = COALESCE(NULLIF(TRIM(img_autor), ''), ${sqlStr(finalR2Key ? imgAutor : null)}),
          img_licencia = COALESCE(NULLIF(TRIM(img_licencia), ''), ${sqlStr(finalR2Key ? imgLicencia : null)}),
          lat = COALESCE(lat, ${latSql}),
          lng = COALESCE(lng, ${lngSql}),
          metadata_json = ${wikiSourceExpr},
          actualizado_en = datetime('now')
        WHERE id = ${sqlStr(n.id)};`
      );
    }
  }

  console.table(summaryReport);

  if (isDryRun) {
    console.log('\n[DRY-RUN] 0 escrituras en D1 ni R2. Corré sin --dry-run para aplicar.');
    return;
  }

  if (sqlUpdates.length > 0) {
    const tmpSql = path.join(os.tmpdir(), `tgp-enrich-${slugArg}-${Date.now()}.sql`);
    fs.writeFileSync(tmpSql, sqlUpdates.join('\n') + '\n', 'utf8');
    try {
      console.log(`\nAplicando ${sqlUpdates.length} actualizaciones en D1 remoto (${D1_NAME})...`);
      execSync(`npx wrangler d1 execute ${D1_NAME} --remote --yes --file "${tmpSql}"`, { stdio: 'inherit' });
      console.log('\nEnriquecimiento completado con éxito.');
    } finally {
      if (fs.existsSync(tmpSql)) fs.unlinkSync(tmpSql);
    }
  }
}

main().catch((err) => {
  console.error('Error en enrich-puzzle:', err);
  process.exit(1);
});
