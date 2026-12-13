import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'scratch', 'bento-statues');

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

// Cargar PIN desde .env de forma segura sin hardcoding
const envFile = path.join(ROOT_DIR, '.env');
let VAULT_PIN = (process.env.VAULT_PIN || '').trim();
if (!VAULT_PIN && fs.existsSync(envFile)) {
  const content = fs.readFileSync(envFile, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^\s*VAULT_PIN\s*=\s*['"]?([0-9]{4})['"]?/);
    if (m) VAULT_PIN = m[1];
  }
}

const VAULT_INGEST_URL = 'https://tgp-vault-run-713934653057.us-central1.run.app/vault-ingest';

const ARTIFACT_DIR = 'C:/Users/ygnat/.gemini/antigravity-ide/brain/829056c8-dd3a-4707-97d0-47bfb243c9ae';

const STATUE_SOURCES = [
  {
    id: 'hermes-liminal',
    name: 'statue-hermes.webp',
    title: 'Hermes Psicopompo',
    src: path.join(ARTIFACT_DIR, 'statue_hermes_1792967460310.jpg'),
    threshold: 235
  },
  {
    id: 'jupiter-capitolino',
    name: 'statue-jupiter.webp',
    title: 'Júpiter Tonante',
    src: path.join(ARTIFACT_DIR, 'statue_jupiter_1792967478623.jpg'),
    threshold: 235
  },
  {
    id: 'atenea-vigilante',
    name: 'statue-athena.webp',
    title: 'Atenea Prómaco',
    src: path.join(ARTIFACT_DIR, 'statue_athena_1792967497209.jpg'),
    threshold: 235
  },
  {
    id: 'victoria-samotracia',
    name: 'statue-nike.webp',
    title: 'Victoria Alada de Samotracia',
    src: path.join(ARTIFACT_DIR, 'statue_nike_1792967519645.jpg'),
    threshold: 235
  },
  {
    id: 'tutankhamon-mask',
    name: 'statue-tutankhamon.webp',
    title: 'Máscara Regia de Tutankamón',
    src: path.join(ROOT_DIR, 'public/images/posts/tuthankamon-royal-mask/hero_image.jpg'),
    threshold: 240
  }
];

// Algoritmo de extracción de fondo blanco / neutro con BFS y Sharp
async function extractForeground(inputPath, threshold = 235) {
  const image = sharp(inputPath);
  const metadata = await image.metadata();
  const { width, height } = metadata;

  // Convertir a RGBA crudo
  const { data: rawBuffer } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const visited = new Uint8Array(width * height);
  const queue = [];

  function isBgPixel(idx) {
    const r = rawBuffer[idx * 4];
    const g = rawBuffer[idx * 4 + 1];
    const b = rawBuffer[idx * 4 + 2];
    const brightness = (r + g + b) / 3;
    const maxVal = Math.max(r, g, b);
    const minVal = Math.min(r, g, b);
    const diff = maxVal - minVal;
    // Fondo claro con baja saturación
    return brightness >= threshold && diff <= 30;
  }

  // Sembrar bordes exteriores
  for (let x = 0; x < width; x++) {
    queue.push(0 * width + x);
    visited[0 * width + x] = 1;
    queue.push((height - 1) * width + x);
    visited[(height - 1) * width + x] = 1;
  }
  for (let y = 0; y < height; y++) {
    const idxL = y * width + 0;
    if (!visited[idxL]) {
      queue.push(idxL);
      visited[idxL] = 1;
    }
    const idxR = y * width + (width - 1);
    if (!visited[idxR]) {
      queue.push(idxR);
      visited[idxR] = 1;
    }
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const cx = curr % width;
    const cy = Math.floor(curr / width);

    if (isBgPixel(curr)) {
      rawBuffer[curr * 4 + 3] = 0; // Transparente total

      // 4 Vecinos directos
      const neighbors = [
        cx > 0 ? curr - 1 : -1,
        cx < width - 1 ? curr + 1 : -1,
        cy > 0 ? curr - width : -1,
        cy < height - 1 ? curr + width : -1
      ];

      for (const n of neighbors) {
        if (n !== -1 && !visited[n]) {
          visited[n] = 1;
          queue.push(n);
        }
      }
    }
  }

  // Generar WebP transparente optimizado
  return sharp(rawBuffer, {
    raw: {
      width,
      height,
      channels: 4
    }
  })
    .webp({ quality: 90, alphaQuality: 95, effort: 6 })
    .toBuffer();
}

async function uploadToR2(buffer, filename) {
  const blob = new Blob([buffer], { type: 'image/webp' });
  const fd = new FormData();
  fd.append('file', blob, filename);
  fd.append('category', 'museum-sculptures');

  const res = await fetch(VAULT_INGEST_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${VAULT_PIN}`
    },
    body: fd
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Error ${res.status}: ${txt}`);
  }

  const json = await res.json();
  return json.data?.media?.publicUrl || json.url || json.publicUrl;
}

async function main() {
  console.log('⚡ Procesando y aislando estatuaria de museo con Sharp...');
  const uploadedUrls = {};

  for (const item of STATUE_SOURCES) {
    if (!fs.existsSync(item.src)) {
      console.warn(`⚠️ Archivo de origen no encontrado: ${item.src}`);
      continue;
    }

    console.log(`\n✂️ Aislando figura transparente: ${item.title} (${path.basename(item.src)})`);
    const cleanBuffer = await extractForeground(item.src, item.threshold);

    // Guardar copia local en scratch y en public/images/museum por redundancia
    const localScratch = path.join(OUT_DIR, item.name);
    fs.writeFileSync(localScratch, cleanBuffer);

    const publicMuseumDir = path.join(ROOT_DIR, 'public', 'images', 'museum');
    if (!fs.existsSync(publicMuseumDir)) fs.mkdirSync(publicMuseumDir, { recursive: true });
    fs.writeFileSync(path.join(publicMuseumDir, item.name), cleanBuffer);

    console.log(`   Guardado local: ${localScratch} (${(cleanBuffer.length / 1024).toFixed(1)} KB)`);

    console.log(`☁️ Subiendo a Cloudflare R2...`);
    try {
      const r2Url = await uploadToR2(cleanBuffer, item.name);
      console.log(`   ✅ R2 URL Pública: ${r2Url}`);
      uploadedUrls[item.id] = r2Url;
    } catch (e) {
      console.error(`   ❌ Fallo al subir a R2:`, e.message);
    }
  }

  const manifestPath = path.join(OUT_DIR, 'bento-museum-r2.json');
  fs.writeFileSync(manifestPath, JSON.stringify(uploadedUrls, null, 2), 'utf8');
  console.log(`\n🎉 Manifiesto de URLs R2 guardado en: ${manifestPath}`);
  console.log(JSON.stringify(uploadedUrls, null, 2));
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
