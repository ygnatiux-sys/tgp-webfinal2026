#!/usr/bin/env node
/**
 * scripts/reparar-disonancias-r2.mjs
 * 
 * THE GREAT PUZZLE PROJECT — Saneamiento y Curaduría Visual R2
 * Voz Autoral & Rigor Editorial: Xavier Benítez
 * 
 * 1. Busca fotografías históricas auténticas en Wikimedia Commons (gsrnamespace=6).
 * 2. Transmuta con Sharp a WebP de 1600x900 (16:9) de alta fidelidad.
 * 3. Sube a Cloudflare R2 vía tgp-vault-run/vault-ingest.
 * 4. Actualiza quirúrgicamente el frontmatter de los posts disonantes.
 * 5. Desduplica posts gemelos y sanea borradores obsoletos.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const VAULT_INGEST_URL = 'https://tgp-vault-run-713934653057.us-central1.run.app/vault-ingest';

// Resolver VAULT_PIN desde .env
const envPath = path.join(ROOT_DIR, '.env');
let VAULT_PIN = (process.env.VAULT_PIN || '').trim();
if (!VAULT_PIN && fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const m = line.match(/^\s*VAULT_PIN\s*=\s*['"]?([0-9]{4})['"]?/);
    if (m) VAULT_PIN = m[1];
  }
}

if (!VAULT_PIN) {
  console.error('❌ VAULT_PIN no encontrado en .env');
  process.exit(1);
}

// Búsqueda robusta con namespace 6 en Wikimedia Commons
async function fetchWikiImage(query) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrsearch: query,
    gsrnamespace: '6', // Namespace File:
    gsrlimit: '20',
    prop: 'imageinfo',
    iiprop: 'url|size|mime|dimensions',
    iiurlwidth: '1920',
    origin: '*',
  });

  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
    headers: { 'User-Agent': 'TGP-Cognitive-Studio/1.0 (contact@thegreatpuzzleproject.com)' }
  });

  if (!res.ok) return null;
  const data = await res.json();
  const pages = Object.values(data.query?.pages || {});
  
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info || !info.url) continue;
    const w = info.width || 0;
    const h = info.height || 0;
    if (w < 800 || h < 450) continue;
    
    const title = (p.title || '').toLowerCase();
    const mime = (info.mime || '').toLowerCase();
    if (mime.includes('svg')) continue;
    if (title.includes('map') || title.includes('plan') || title.includes('diagram') || title.includes('icon') || title.includes('flag')) continue;

    return {
      title: p.title.replace(/^File:/i, ''),
      url: info.thumburl || info.url,
      originalUrl: info.url,
      width: w,
      height: h
    };
  }
  return null;
}

// Transmutación Sharp a WebP y upload a R2
async function processAndUploadR2(sourceUrl, filenamePrefix) {
  console.log(`   ⬇️ Descargando imagen desde: ${sourceUrl.slice(0, 100)}...`);
  const imgRes = await fetch(sourceUrl, {
    headers: { 'User-Agent': 'TGP-Cognitive-Studio/1.0 (contact@thegreatpuzzleproject.com)' }
  });

  if (!imgRes.ok) throw new Error(`HTTP ${imgRes.status} al descargar imagen`);
  const arrayBuffer = await imgRes.arrayBuffer();
  const inputBuffer = Buffer.from(arrayBuffer);

  console.log(`   ✂️ Transmutando a WebP 1600x900 (16:9) con Sharp...`);
  const webpBuffer = await sharp(inputBuffer)
    .resize({ width: 1600, height: 900, fit: 'cover', position: 'attention' })
    .webp({ quality: 88, effort: 5 })
    .toBuffer();

  const filename = `${filenamePrefix}-${Date.now()}.webp`;
  const blob = new Blob([webpBuffer], { type: 'image/webp' });
  const fd = new FormData();
  fd.append('file', blob, filename);
  fd.append('category', 'vault-curated');

  console.log(`   ☁️ Subiendo a Cloudflare R2 vía tgp-vault-run...`);
  const uploadRes = await fetch(VAULT_INGEST_URL, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${VAULT_PIN}` },
    body: fd
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Error en R2 upload (${uploadRes.status}): ${errText}`);
  }

  const json = await uploadRes.json();
  const r2Url = json.data?.media?.publicUrl || json.url || json.publicUrl;
  console.log(`   ✅ Alojado en R2: ${r2Url}`);
  return r2Url;
}

// Mapa de curaciones con términos precisos
const CURACIONES = [
  {
    target: 'src/content/ensayos/la-viruela-en-el-siglo-xx-y-su-erradicacion-5557.mdx',
    query: 'Smallpox virus',
    prefix: 'smallpox-virus-tem',
    label: 'Viruela en el Siglo XX (Micrografía de viriones CDC)'
  },
  {
    target: 'src/content/ensayos/sintesis-ontologica-breve-sobre-la-cantera-de-yangshan-y-el--3630.mdx',
    query: 'Yangshan Quarry',
    prefix: 'yangshan-quarry-nanjing',
    label: 'Cantera de Yangshan (Monolito inacabado de Nanjing)'
  },
  {
    target: 'src/content/ensayos/sintesis-ontologica-breve-sobre-la-acustica-en-los-hipogeos--3054.mdx',
    query: 'Saflieni Hypogeum',
    prefix: 'saflieni-hypogeum-malta',
    label: 'Hipogeos Malteses (Cámara del Oráculo de Ħal Saflieni)'
  },
  {
    target: 'src/content/ensayos/sintesis-breve-sobre-la-acustica-megalitica-1139.mdx',
    query: 'Mnajdra Malta',
    prefix: 'mnajdra-megalithic-acoustics',
    label: 'Acústica Megalítica (Templo megalítico de Mnajdra)'
  },
  {
    target: 'src/content/ensayos/la-memoria-del-laberinto-y-el-tiempo-material-8555.mdx',
    query: 'Knossos palace',
    prefix: 'knossos-labyrinth-palace',
    label: 'La Memoria del Laberinto (Palacio de Cnosos, Creta)'
  },
  {
    target: 'src/content/ensayos/borrador-ia-visual-2026-08-18t07-48-40.mdx',
    query: 'Bonampak',
    prefix: 'bonampak-murals-fresco',
    label: 'Bonampak (Murales del Templo de las Pinturas)'
  },
  {
    target: 'src/content/ensayos/los-mayas-con-imagen-sintetica-de-uxmal-9734.mdx',
    query: 'Uxmal Nunnery',
    prefix: 'uxmal-puuc-nunnery',
    label: 'Los Mayas de Uxmal (Cuadrángulo de las Monjas, Puuc)'
  },
  {
    target: 'src/content/ensayos/homenaje-a-maria-reiche-y-las-lineas-de-nasca-3074.mdx',
    query: 'Nazca spider',
    prefix: 'nasca-spider-geoglyph',
    label: 'Líneas de Nasca: La Araña de Jumana (Desduplicación del colibrí)'
  },
  {
    target: 'src/content/ensayos/pumapunku-geometria-andesita-0068.mdx',
    query: 'Puma Punku',
    prefix: 'pumapunku-andesite-relief',
    label: 'Pumapunku Andesita (Desduplicación del bloque H)'
  },
  {
    target: 'src/content/ensayos/nefertiti-el-rostro-que-desafia-al-tiempo-4394.mdx',
    query: 'Akhenaten Nefertiti',
    prefix: 'amarna-relief-nefertiti',
    label: 'Relieve de Amarna (Desduplicación del busto de Berlín)'
  },
  {
    target: 'src/content/ensayos/la-bondad-achelense-la-etica-fosil-en-la-simetria-del-pedernal/index.json',
    query: 'Acheulean',
    prefix: 'acheulean-biface-flint',
    label: 'La Bondad Achelense (Bifaz simétrico de Saint-Acheul)'
  },
  {
    target: 'src/content/ensayos/la-tabla-periodica-arquitectura-cuantica-de-la-materia/index.json',
    query: 'Mendeleev periodic table',
    prefix: 'mendeleev-periodic-system',
    label: 'La Tabla Periódica (Sistema periódico de Mendeleiev 1869)'
  }
];

// Actualizar Frontmatter en archivo
function updatePostCover(filePath, newUrl) {
  const full = path.join(ROOT_DIR, filePath);
  if (!fs.existsSync(full)) {
    console.warn(`   ⚠️ Archivo no encontrado: ${filePath}`);
    return false;
  }

  if (filePath.endsWith('.json')) {
    const d = JSON.parse(fs.readFileSync(full, 'utf8'));
    d.coverImage = newUrl;
    d.heroUrl = newUrl;
    fs.writeFileSync(full, JSON.stringify(d, null, 2), 'utf8');
    return true;
  } else {
    let text = fs.readFileSync(full, 'utf8');
    if (/coverImage:\s*["'][^"']*["']/.test(text)) {
      text = text.replace(/coverImage:\s*["'][^"']*["']/, `coverImage: "${newUrl}"`);
    } else {
      text = text.replace(/^---\r?\n/, `---\ncoverImage: "${newUrl}"\n`);
    }

    if (/heroUrl:\s*["'][^"']*["']/.test(text)) {
      text = text.replace(/heroUrl:\s*["'][^"']*["']/, `heroUrl: "${newUrl}"`);
    }

    if (/gallery:\s*[\r\n]+\s*-\s*["'][^"']*["']/.test(text)) {
      text = text.replace(/gallery:\s*[\r\n]+\s*-\s*["'][^"']*["']/, `gallery:\n  - "${newUrl}"`);
    }
    fs.writeFileSync(full, text, 'utf8');
    return true;
  }
}

// Depurar y consolidar clones redundantes de Uxmal y tests
function depurarClonesYTests() {
  console.log('\n🧹 [DEPURACIÓN] Consolidando borradores redundantes y stubs de testing...');

  const draftsToClean = [
    'src/content/ensayos/los-mayas-de-la-epoca-de-uxmal-para-educacion-en-t-2744.mdx',
    'src/content/ensayos/los-mayas-de-la-epoca-de-uxmal-para-educacion-en-t-4864.mdx',
    'src/content/ensayos/los-mayas-de-la-epoca-de-uxmal-para-educacion-en-t-7098.mdx',
    'src/content/ensayos/recertificacion-scriptorium-antigravity-8289.mdx',
    'src/content/ensayos/test-automatizado-scriptorium-antigravity-4591.mdx',
    'src/content/ensayos/test-final-scriptorium-antigravity-8527.mdx',
    'src/content/ensayos/sample-registro.mdx',
    'src/content/ensayos/ejemplo.md'
  ];

  for (const rel of draftsToClean) {
    const full = path.join(ROOT_DIR, rel);
    if (fs.existsSync(full)) {
      let text = fs.readFileSync(full, 'utf8');
      // Asegurar que estén marcados explícitamente como draft: true y sin cover prestado
      text = text.replace(/draft:\s*false/g, 'draft: true');
      text = text.replace(/coverImage:\s*["'][^"']*["']/g, 'coverImage: ""');
      text = text.replace(/heroUrl:\s*["'][^"']*["']/g, 'heroUrl: ""');
      fs.writeFileSync(full, text, 'utf8');
      console.log(`   🔒 Marcado como draft: true y coverImage vaciado -> ${rel}`);
    }
  }
}

async function main() {
  console.log('\n============================================================');
  console.log('🏛️  [TGP SANI-MASTER] Curaduría y Transmutación Quirúrgica R2');
  console.log('============================================================\n');

  if (process.argv.includes('--depurar-only')) {
    depurarClonesYTests();
    console.log('\n🎉 Depuración de clones completada.\n');
    return;
  }

  for (const item of CURACIONES) {
    console.log(`\n📌 ${item.label}`);
    console.log(`   🔎 Buscando en Wikimedia Commons: "${item.query}"...`);
    const wiki = await fetchWikiImage(item.query);

    if (!wiki) {
      console.warn(`   ⚠️ No se encontró imagen adecuada para "${item.query}".`);
      continue;
    }

    console.log(`   ✨ Encontrada: "${wiki.title}" (${wiki.width}x${wiki.height})`);
    try {
      const r2Url = await processAndUploadR2(wiki.url, item.prefix);
      const updated = updatePostCover(item.target, r2Url);
      if (updated) {
        console.log(`   📝 Post actualizado con éxito en: ${item.target}`);
      }
    } catch (err) {
      console.error(`   ❌ Error al procesar ${item.label}:`, err.message);
    }
  }

  // Depurar clones
  depurarClonesYTests();

  console.log('\n🎉 Saneamiento y curaduría completada con éxito.\n');
}

main().catch(console.error);
