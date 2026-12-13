#!/usr/bin/env node
/**
 * scripts/auditar-disonancias-completas.mjs
 * 
 * THE GREAT PUZZLE PROJECT — Auditoría de Disonancias Visuales y Duplicados
 * Voz Autoral & Rigor Editorial: Xavier Benítez
 * 
 * Detecta:
 *   1. Imágenes repetidas (un mismo asset R2 asignado a múltiples posts dispares).
 *   2. Disonancias semánticas groseras (ej. megalito japonés en viruela o acústica).
 *   3. Posts duplicados o clones de IA (borradores redundantes).
 *   4. Posts huérfanos sin imagen de portada.
 * 
 * Uso:
 *   node scripts/auditar-disonancias-completas.mjs
 *   npm run audit:images:full
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONTENT_DIR = path.join(ROOT_DIR, 'src', 'content');
const REPORT_FILE = path.join(__dirname, 'reporte-disonancias-imagenes.json');

const KNOWN_ASSET_SIGNATURES = {
  '1792133914689-44dd5943': {
    origin: 'Masuda no Iwafune (Nave de roca de Asuka, Japón)',
    legitimateFile: 'masuda-no-iwafune.mdx',
    keywords: ['masuda', 'iwafune', 'asuka', 'japon', 'japonés'],
  },
  '1792044175943-7c80fe2c': {
    origin: 'Pirámide del Adivino (Uxmal, Yucatán)',
    legitimateFile: 'borrador-ia-2026-08-18t07-00-15.mdx',
    keywords: ['uxmal', 'puuc', 'yucatan', 'maya'],
  },
  '1792137350453-b90ec716': {
    origin: 'Canales y Muros Basálticos de Nan Madol (Micronesia)',
    legitimateFile: 'nan-madol-el-enigma-megalitico.mdx',
    keywords: ['nan madol', 'micronesia', 'pohnpei', 'basalto'],
  },
  '1792981288982-c4d1abbc': {
    origin: 'Bloques H de Pumapunku (Tiwanaku, Bolivia)',
    legitimateFile: 'pumapunku-la-geometria-del-silencio.mdx',
    keywords: ['pumapunku', 'tiwanaku', 'andesita', 'bolivia'],
  },
  'nasca-colibri-hero-sky.png': {
    origin: 'Geoglifo del Colibrí (Pampa de Nasca, Perú)',
    legitimateFile: 'homenaje-a-maria-reiche-y-las-lineas-de-nasca-3074.mdx',
    keywords: ['nasca', 'nazca', 'reiche', 'colibri', 'pampa'],
  },
  '1792981359947-6bc921e4': {
    origin: 'Busto de Nefertiti (Tell el-Amarna / Neues Museum)',
    legitimateFile: 'el-silencio-de-nefertiti-un-rostro-en-la-fractura-del-tiempo-6183.mdx',
    keywords: ['nefertiti', 'amarna', 'akhenaton', 'egipto'],
  },
};

const collections = fs
  .readdirSync(CONTENT_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
  .map((d) => d.name);

const posts = [];
const imageMap = new Map();

for (const col of collections) {
  const colPath = path.join(CONTENT_DIR, col);
  const items = fs.readdirSync(colPath, { withFileTypes: true });

  for (const item of items) {
    if (item.name.startsWith('.') || item.name.endsWith('.code-workspace')) continue;
    const fullPath = path.join(colPath, item.name);

    let title = item.name;
    let cover = '';
    let category = '';
    let draft = false;
    let volanta = '';

    if (item.isDirectory()) {
      const idxJson = path.join(fullPath, 'index.json');
      if (fs.existsSync(idxJson)) {
        try {
          const d = JSON.parse(fs.readFileSync(idxJson, 'utf8'));
          title = d.title || item.name;
          cover = d.coverImage || d.heroUrl || '';
          category = d.category || '';
          draft = !!d.draft;
          volanta = d.volanta || d.powertype || '';
        } catch {}
      }
    } else if (/\.(md|mdx|mdoc)$/.test(item.name)) {
      const raw = fs.readFileSync(fullPath, 'utf8');
      const tm = raw.match(/title:\s*['"]?([^'"\r\n]+)/);
      if (tm) title = tm[1].trim();
      const cm = raw.match(/(?:coverImage|heroUrl|coverImageUrl):\s*['"]?([^'"\r\n]+)/);
      if (cm) cover = cm[1].trim();
      const catm = raw.match(/category:\s*['"]?([^'"\r\n]+)/);
      if (catm) category = catm[1].trim();
      const dm = raw.match(/draft:\s*(true|false)/);
      if (dm) draft = dm[1] === 'true';
      const vm = raw.match(/(?:volanta|subtitulo|powertype):\s*['"]?([^'"\r\n]+)/);
      if (vm) volanta = vm[1].trim();
    }

    const postObj = {
      collection: col,
      file: item.name,
      relPath: path.join('src', 'content', col, item.name).replace(/\\/g, '/'),
      title,
      cover,
      category,
      volanta,
      draft,
    };

    posts.push(postObj);

    if (cover) {
      if (!imageMap.has(cover)) imageMap.set(cover, []);
      imageMap.get(cover).push(postObj);
    }
  }
}

// Clasificación de duplicados y disonancias
const duplicateGroups = [];
const semanticMismatches = [];
const missingCovers = posts.filter((p) => !p.cover);

for (const [imgUrl, postList] of imageMap.entries()) {
  if (postList.length > 1) {
    duplicateGroups.push({
      imageUrl: imgUrl,
      count: postList.length,
      posts: postList,
    });
  }

  // Evaluar firmas de disonancia
  for (const [sigKey, sigData] of Object.entries(KNOWN_ASSET_SIGNATURES)) {
    if (imgUrl.includes(sigKey)) {
      for (const p of postList) {
        const titleLower = p.title.toLowerCase();
        const fileLower = p.file.toLowerCase();
        const matchesTopic = sigData.keywords.some((k) => titleLower.includes(k) || fileLower.includes(k));

        if (!matchesTopic) {
          semanticMismatches.push({
            file: p.file,
            title: p.title,
            currentImage: imgUrl,
            imageActuallyDepicts: sigData.origin,
            legitimateIntendedPost: sigData.legitimateFile,
            draft: p.draft,
            severity: 'ALTA (Disonancia Crítica)',
          });
        }
      }
    }
  }
}

duplicateGroups.sort((a, b) => b.count - a.count);

const auditReport = {
  timestamp: new Date().toISOString(),
  metrics: {
    totalPostsScanned: posts.length,
    distinctImages: imageMap.size,
    postsWithoutCover: missingCovers.length,
    repeatedImageGroups: duplicateGroups.length,
    semanticMismatchesCount: semanticMismatches.length,
  },
  duplicateGroups,
  semanticMismatches,
  missingCovers,
};

fs.writeFileSync(REPORT_FILE, JSON.stringify(auditReport, null, 2), 'utf8');

// Salida en consola
console.log('\n================================================================');
console.log('🏛️  THE GREAT PUZZLE PROJECT — AUDITORÍA COMPLETA DE IMÁGENES');
console.log('================================================================\n');
console.log(` • Total de Posts Analizados  : ${posts.length}`);
console.log(` • Imágenes Únicas Distintas  : ${imageMap.size}`);
console.log(` • Grupos con Imagen Repetida : ${duplicateGroups.length}`);
console.log(` • Disonancias Críticas (Tema): ${semanticMismatches.length}`);
console.log(` • Posts sin Portada (Cover)  : ${missingCovers.length}`);
console.log(` • Reporte JSON persistido en : scripts/reporte-disonancias-imagenes.json\n`);
