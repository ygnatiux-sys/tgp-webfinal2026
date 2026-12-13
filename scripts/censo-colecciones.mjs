#!/usr/bin/env node
/**
 * scripts/censo-colecciones.mjs
 * 
 * THE GREAT PUZZLE PROJECT — Censo Cartográfico de Colecciones y Rutas Canónicas
 * Voz Autoral: Xavier Benítez · The Great Puzzle Project
 * 
 * Mapea exhaustivamente todas las colecciones de contenido (src/content/),
 * sus entradas hijas (MDX, MD, MDOC, JSON Keystatic) y genera las URLs
 * exactas y clickeables tanto para el entorno de desarrollo local como para producción.
 * 
 * Uso:
 *   node scripts/censo-colecciones.mjs
 *   npm run censo
 *   node scripts/censo-colecciones.mjs --all
 *   node scripts/censo-colecciones.mjs --json
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const CONTENT_DIR = path.join(ROOT_DIR, 'src', 'content');
const PORT = process.env.PORT || 4325;
const DEV_URL = `http://localhost:${PORT}`;
const PROD_URL = 'https://thegreatpuzzleproject.com';

const args = process.argv.slice(2);
const showAll = args.includes('--all') || args.includes('-a');
const outputJson = args.includes('--json');

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  red: '\x1b[31m',
};

// Mapeo canónico según arquitectura Astro de WEB FINAL 2026
function resolveCanonicalUrl(collection, slug, isProd = false) {
  const base = isProd ? PROD_URL : DEV_URL;
  switch (collection) {
    case 'ensayos':
      return `${base}/ensayos/${slug}/`;
    case 'series_hemeroteca':
      return `${base}/magazine/${slug}/`;
    case 'ensayosCinematicos':
      return `${base}/ensayos/${slug}/`;
    default:
      return `${base}/${collection}/${slug}/`;
  }
}

if (!fs.existsSync(CONTENT_DIR)) {
  console.error(`❌ No se encontró el directorio de contenidos en ${CONTENT_DIR}`);
  process.exit(1);
}

// Extracción simple y segura de frontmatter YAML
function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const yamlBlock = match[1];
  const data = {};

  for (const line of yamlBlock.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    let val = trimmed.slice(colonIdx + 1).trim();

    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    } else if (val === 'true') {
      val = true;
    } else if (val === 'false') {
      val = false;
    }
    data[key] = val;
  }
  return data;
}

const collections = fs
  .readdirSync(CONTENT_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_'))
  .map((d) => d.name)
  .sort();

let totalPosts = 0;
let totalPublished = 0;
let totalDrafts = 0;
let totalWithR2Cover = 0;
const collectionSummaries = [];
const allEntries = [];

for (const col of collections) {
  const colPath = path.join(CONTENT_DIR, col);
  const items = fs.readdirSync(colPath, { withFileTypes: true });
  const posts = [];

  for (const item of items) {
    // Ignorar archivos de workspace, backups y temporales
    if (item.name.startsWith('.') || item.name.endsWith('.code-workspace') || item.name.endsWith('.bak')) {
      continue;
    }

    let slug = '';
    let title = '';
    let category = 'Sin categoría';
    let volanta = '';
    let date = '';
    let cover = '';
    let isDraft = false;
    let formatType = '';

    if (item.isDirectory()) {
      slug = item.name;
      formatType = 'Keystatic Entry';
      const jsonPath = path.join(colPath, item.name, 'index.json');
      if (fs.existsSync(jsonPath)) {
        try {
          const d = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
          title = d.title || slug;
          category = d.category || 'Ensayo Histórico';
          volanta = d.volanta || d.powertype || '';
          date = d.date || '';
          cover = d.coverImage || d.heroUrl || '';
          isDraft = !!d.draft;
        } catch {
          title = slug;
        }
      } else {
        title = slug;
      }
    } else if (item.isFile() && /\.(md|mdx|mdoc)$/i.test(item.name)) {
      slug = item.name.replace(/\.[^/.]+$/, '');
      formatType = path.extname(item.name).toUpperCase().replace('.', '');
      const filePath = path.join(colPath, item.name);
      const raw = fs.readFileSync(filePath, 'utf8');
      const fm = parseFrontmatter(raw);

      title = fm.title || slug;
      category = fm.category || (col === 'series_hemeroteca' ? 'Serie Editorial' : 'Ensayo');
      volanta = fm.volanta || fm.subtitulo || fm.powertype || '';
      date = fm.date || fm.era || '';
      cover = fm.coverImage || fm.heroUrl || fm.coverImageUrl || '';
      isDraft = fm.draft === true;
    } else {
      continue;
    }

    const hasR2 = cover.includes('storage.thegreatpuzzleproject.com');
    if (hasR2) totalWithR2Cover++;
    if (isDraft) totalDrafts++;
    else totalPublished++;

    const entry = {
      collection: col,
      slug,
      title,
      category,
      volanta,
      date,
      cover,
      hasR2,
      isDraft,
      formatType,
      devUrl: resolveCanonicalUrl(col, slug, false),
      prodUrl: resolveCanonicalUrl(col, slug, true),
    };

    posts.push(entry);
    allEntries.push(entry);
  }

  totalPosts += posts.length;
  collectionSummaries.push({
    name: col,
    count: posts.length,
    published: posts.filter((p) => !p.isDraft).length,
    drafts: posts.filter((p) => p.isDraft).length,
    posts,
  });
}

if (outputJson) {
  console.log(JSON.stringify({
    metadata: {
      generatedAt: new Date().toISOString(),
      baseDevUrl: DEV_URL,
      baseProdUrl: PROD_URL,
      totalPosts,
      totalPublished,
      totalDrafts,
      totalWithR2Cover,
    },
    collections: collectionSummaries,
  }, null, 2));
  process.exit(0);
}

// ─────────────────────────────────────────────────────────────
// SALIDA EN TERMINAL CON ESTILO EDITORIAL TGP
// ─────────────────────────────────────────────────────────────

console.log(`\n${C.bold}${C.cyan}╔════════════════════════════════════════════════════════════════════════════════╗${C.reset}`);
console.log(`${C.bold}${C.cyan}║   🗺️  THE GREAT PUZZLE PROJECT · CENSO DE COLECCIONES Y RUTAS CANÓNICAS       ║${C.reset}`);
console.log(`${C.bold}${C.cyan}║   Curaduría & Dirección Editorial: Xavier Benítez                              ║${C.reset}`);
console.log(`${C.bold}${C.cyan}╚════════════════════════════════════════════════════════════════════════════════╝${C.reset}`);
console.log(`${C.dim}Directorio base: ${ROOT_DIR}${C.reset}`);
console.log(`${C.dim}Servidor local:  ${DEV_URL} (Astro v7)${C.reset}`);
console.log(`${C.dim}Producción:      ${PROD_URL}${C.reset}\n`);

for (const col of collectionSummaries) {
  console.log(`${C.bold}${C.yellow}📁 [Colección] ${col.name.toUpperCase()}${C.reset} ${C.dim}— ${col.count} entradas (${col.published} activas, ${col.drafts} borradores)${C.reset}`);
  
  const displayList = showAll ? col.posts : col.posts.slice(0, 5);

  for (const p of displayList) {
    const draftBadge = p.isDraft ? ` ${C.magenta}[BORRADOR]${C.reset}` : ` ${C.green}[PUBLICADO]${C.reset}`;
    const r2Badge = p.hasR2 ? ` ${C.cyan}⚡R2${C.reset}` : (p.cover ? ` ${C.dim}🖼️EXT${C.reset}` : ` ${C.dim}⚠️SIN_COVER${C.reset}`);
    const metaKicker = p.volanta ? ` ${C.dim}(${p.volanta})${C.reset}` : '';

    console.log(`   ├── ${C.bold}${p.title}${C.reset}${metaKicker}${draftBadge}${r2Badge}`);
    console.log(`   │   💻 Local: ${C.cyan}${p.devUrl}${C.reset}`);
    console.log(`   │   🌐 Prod:  ${C.dim}${p.prodUrl}${C.reset}`);
  }

  if (!showAll && col.posts.length > 5) {
    console.log(`   └── ${C.dim}... y ${col.posts.length - 5} entradas más en esta colección. (Ejecuta con --all para ver el inventario completo)${C.reset}`);
  }
  console.log('');
}

console.log(`${C.bold}════════════════════════════════════════════════════════════════════════════════${C.reset}`);
console.log(`${C.bold}📊 BALANCE TOTAL DEL CENSO EDITORIAL:${C.reset}`);
for (const s of collectionSummaries) {
  console.log(` • ${s.name.padEnd(25)} : ${C.green}${C.bold}${String(s.count).padStart(3)}${C.reset} entradas ${C.dim}(${s.published} pub / ${s.drafts} draft)${C.reset}`);
}
console.log(`\n🌟 Total General: ${C.bold}${C.green}${totalPosts} artefactos y textos${C.reset} en ${collections.length} colecciones.`);
console.log(`   ├── Publicados:    ${C.green}${totalPublished}${C.reset}`);
console.log(`   ├── Borradores:    ${C.magenta}${totalDrafts}${C.reset}`);
console.log(`   └── Cobertura R2:  ${C.cyan}${totalWithR2Cover}${C.reset} portadas blindadas en Cloudflare R2\n`);

// Hubs de Navegación Globales de WEB FINAL 2026
console.log(`${C.bold}🌐 HUBS Y ARTERIAS DE NAVEGACIÓN PRINCIPAL:${C.reset}`);
console.log(` • 🏛️ Portada Principal:      ${C.cyan}${DEV_URL}/${C.reset} | ${C.dim}${PROD_URL}/${C.reset}`);
console.log(` • 📚 Archivo & Hemeroteca:   ${C.cyan}${DEV_URL}/archivo/${C.reset} | ${C.dim}${PROD_URL}/archivo/${C.reset}`);
console.log(` • 🎞️ Media Lab (Bento IMAX): ${C.cyan}${DEV_URL}/media/${C.reset} | ${C.dim}${PROD_URL}/media/${C.reset}`);
console.log(` • 📻 Series & Vinilos:       ${C.cyan}${DEV_URL}/series/${C.reset} | ${C.dim}${PROD_URL}/series/${C.reset}`);
console.log(` • 🧭 Tesis & Manifiestos:    ${C.cyan}${DEV_URL}/tesis/${C.reset} | ${C.dim}${PROD_URL}/tesis/${C.reset}`);
console.log(` • 📜 Historia Alternativa:   ${C.cyan}${DEV_URL}/historia-alternativa/${C.reset} | ${C.dim}${PROD_URL}/historia-alternativa/${C.reset}`);
console.log(` • 🏛️ Laboratorio Ontológico: ${C.cyan}${DEV_URL}/tgp-app/imprenta/${C.reset}`);
console.log(` • 🗄️ Bóveda Cloudflare D1/R2: ${C.cyan}${DEV_URL}/boveda/${C.reset}`);
console.log(` • ⚙️ Editor CMS Keystatic:   ${C.cyan}${DEV_URL}/keystatic/${C.reset}\n`);
