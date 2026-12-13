import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'scratch', 'bento-statues');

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

const NEW_SOURCES = [
  {
    id: 'nefertiti-amarna',
    name: 'statue-nefertiti.webp',
    title: 'Busto de Nefertiti',
    src: path.join(ARTIFACT_DIR, 'statue_nefertiti_1792979644798.jpg'),
    threshold: 185
  },
  {
    id: 'apolo-belvedere',
    name: 'statue-apollo.webp',
    title: 'Apolo de Belvedere',
    src: path.join(ARTIFACT_DIR, 'statue_apollo_1792979598552.jpg'),
    threshold: 235
  }
];

async function extractForeground(inputPath, threshold = 220) {
  const image = sharp(inputPath);
  const metadata = await image.metadata();
  const { width, height } = metadata;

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
    return brightness >= threshold && diff <= 32;
  }

  // Sembrar bordes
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
      rawBuffer[curr * 4 + 3] = 0;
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
  console.log('⚡ Procesando Nefertiti y Apolo con Sharp y subiendo a R2...');
  const results = {};

  for (const item of NEW_SOURCES) {
    console.log(`\n✂️ Procesando: ${item.title}...`);
    const cleanBuffer = await extractForeground(item.src, item.threshold);

    const localPath = path.join(ROOT_DIR, 'public', 'images', 'museum', item.name);
    fs.writeFileSync(localPath, cleanBuffer);
    console.log(`   Guardado local: ${localPath} (${(cleanBuffer.length / 1024).toFixed(1)} KB)`);

    console.log(`☁️ Subiendo a Cloudflare R2...`);
    const r2Url = await uploadToR2(cleanBuffer, item.name);
    console.log(`   ✅ R2 URL: ${r2Url}`);
    results[item.id] = r2Url;
  }

  console.log('\nResultados R2:', JSON.stringify(results, null, 2));
}

main().catch(e => {
  console.error('Fatal:', e);
  process.exit(1);
});
