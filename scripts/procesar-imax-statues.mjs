import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'scratch', 'imax-statues');

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

// Cargar PIN desde .env sin hardcode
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

const ARTIFACT_LIST = [
  {
    id: 'venus-willendorf',
    filename: 'statue-willendorf.webp',
    title: 'Venus de Willendorf',
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Venus_von_Willendorf.jpg/1280px-Venus_von_Willendorf.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    isLightBg: true
  },
  {
    id: 'gudea-lagash',
    filename: 'statue-gudea.webp',
    title: 'Estatua de Gudea de Lagash en Diorita',
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Gudea_of_Lagash_Girsu.jpg/1280px-Gudea_of_Lagash_Girsu.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    isLightBg: true
  },
  {
    id: 'mascara-agamenon',
    filename: 'statue-agamemnon.webp',
    title: 'Máscara de Agamenón de Oro',
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Golden_mask_of_Agamemnon.jpg/1280px-Golden_mask_of_Agamemnon.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    isLightBg: false
  },
  {
    id: 'dama-elche',
    filename: 'statue-dama-elche.webp',
    title: 'Dama de Elche',
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Dama_de_Elche_%282%29.jpg/1280px-Dama_de_Elche_%282%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    isLightBg: false
  }
];

async function downloadBuffer(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'WikiRescueAstro/1.0 (https://github.com/thegreatpuzzleproject; info@thegreatpuzzleproject.com)'
    }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} al descargar ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function isolateArtifact(inputBuffer, isLightBg = true) {
  const image = sharp(inputBuffer);
  const metadata = await image.metadata();
  const { width, height } = metadata;

  const { data: rawBuffer } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const visited = new Uint8Array(width * height);
  const queue = [];

  // Muestrear las esquinas para determinar el color de fondo exacto
  const cornerIndices = [
    0, // top-left
    width - 1, // top-right
    (height - 1) * width, // bottom-left
    (height - 1) * width + (width - 1) // bottom-right
  ];
  let bgR = 0, bgG = 0, bgB = 0;
  for (const idx of cornerIndices) {
    bgR += rawBuffer[idx * 4];
    bgG += rawBuffer[idx * 4 + 1];
    bgB += rawBuffer[idx * 4 + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  function isBgPixel(idx) {
    const r = rawBuffer[idx * 4];
    const g = rawBuffer[idx * 4 + 1];
    const b = rawBuffer[idx * 4 + 2];

    const dist = Math.sqrt((r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2);
    // Si el fondo es muy uniforme (estudio fotográfico de museo)
    if (dist < 48) return true;

    if (isLightBg) {
      const brightness = (r + g + b) / 3;
      const maxVal = Math.max(r, g, b);
      const minVal = Math.min(r, g, b);
      if (brightness >= 225 && (maxVal - minVal) <= 28) return true;
    } else {
      // Fondo oscuro
      const brightness = (r + g + b) / 3;
      if (brightness <= 35) return true;
    }
    return false;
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
  console.log('⚡ Procesando artefactos IMAX con Sharp y subiendo a R2...');
  const uploaded = {};

  for (const item of ARTIFACT_LIST) {
    console.log(`\n📥 Descargando: ${item.title}...`);
    try {
      const origBuf = await downloadBuffer(item.url);
      console.log(`   Descargado (${(origBuf.length / 1024).toFixed(1)} KB)`);

      console.log(`✂️ Aislándolo con Sharp...`);
      const webpBuf = await isolateArtifact(origBuf, item.isLightBg);

      const localPath = path.join(ROOT_DIR, 'public', 'images', 'museum', item.filename);
      fs.writeFileSync(localPath, webpBuf);
      console.log(`   Guardado local: ${localPath} (${(webpBuf.length / 1024).toFixed(1)} KB)`);

      console.log(`☁️ Subiendo a Cloudflare R2...`);
      const r2Url = await uploadToR2(webpBuf, item.filename);
      console.log(`   ✅ R2 URL: ${r2Url}`);
      uploaded[item.id] = r2Url;
    } catch (e) {
      console.error(`   ❌ Error con ${item.title}:`, e.message);
    }
  }

  const manifest = path.join(OUT_DIR, 'imax-statues-r2.json');
  fs.writeFileSync(manifest, JSON.stringify(uploaded, null, 2), 'utf8');
  console.log('\nManifest R2:', JSON.stringify(uploaded, null, 2));
}

main().catch(e => {
  console.error('Fatal:', e);
  process.exit(1);
});
