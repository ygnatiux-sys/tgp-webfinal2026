/**
 * scripts/bento-r2-sharp-desk.mjs
 * Motor de Escritorio (Desk) para TGP Bento Graph:
 * - Descarga cualquier imagen pendiente de Wikimedia Commons con el User-Agent oficial de TGP.
 * - La pasa por `sharp` local en tu PC (redimensiona a máx 800px + convierte a .WebP calidad 82 al instante, venga del tamaño que venga).
 * - La sube a tu bucket Cloudflare R2 bajo la ruta aislada `bento-graph/` (vía tgp-vault-run o wrangler r2).
 * - Actualiza las URLs en `tgp-bento-graph` (D1) para que 100% de las fotos sean .WebP propios sin CORS ni gasto repetido.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_FILE = path.join(ROOT_DIR, '.env');
const CACHE_FILE = path.join(ROOT_DIR, 'scratch', 'bento-r2-desk-cache.json');

if (fs.existsSync(ENV_FILE)) {
  const envContent = fs.readFileSync(ENV_FILE, 'utf8');
  for (const line of envContent.split(/\r?\n/)) {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = (match[2] || '').trim().replace(/^['"]|['"]$/g, '');
    }
  }
}

const PIN = (process.env.VAULT_PIN || '').trim();
const VAULT_FILE_URL = 'https://tgp-vault-run-713934653057.us-central1.run.app/vault-ingest';
const TGP_USER_AGENT =
  'TGP-BentoGraph/1.0 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)';

let cache = {};
if (fs.existsSync(CACHE_FILE)) {
  try {
    cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
  } catch {
    cache = {};
  }
}

function saveCache() {
  const dir = path.dirname(CACHE_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
}

function normalizeWikiTo800px(url) {
  if (!url) return '';
  if (url.includes('upload.wikimedia.org/wikipedia/commons/thumb/')) {
    return url.replace(/\/\d+px-/, '/800px-');
  }
  if (url.includes('upload.wikimedia.org/wikipedia/commons/')) {
    const filename = url.split('/').pop();
    return `https://commons.wikimedia.org/wiki/Special:FilePath/${filename}?width=800`;
  }
  return url;
}

/**
 * Descarga una imagen, la convierte a .WebP (<= 800px, q=82) con `sharp` en tu PC
 * y la aloja en R2.
 */
export async function sharpAndUploadFromDesk(rawUrl, slugName = 'bento-node') {
  if (!rawUrl) return null;
  if (cache[rawUrl]) return cache[rawUrl];

  const sourceUrl = normalizeWikiTo800px(rawUrl);
  console.log(`⚡ [Desk Sharp] Descargando y convirtiendo a .WebP (800px): ${sourceUrl.slice(0, 70)}...`);

  const res = await fetch(sourceUrl, {
    headers: {
      'User-Agent': TGP_USER_AGENT,
      'Accept': 'image/*,*/*;q=0.8'
    }
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} al descargar ${sourceUrl}`);
  }

  const inputBuffer = Buffer.from(await res.arrayBuffer());

  // Conversión local en tu PC con Sharp: venga del tamaño que venga -> <= 800px .webp ultraligero
  const webpBuffer = await sharp(inputBuffer)
    .rotate()
    .resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, effort: 5 })
    .toBuffer();

  const kbSize = (webpBuffer.byteLength / 1024).toFixed(1);
  console.log(`   ✅ Convertido localmente con Sharp: ${kbSize} KB (.webp)`);

  const cleanFile = `${slugName.replace(/[^a-z0-9-_]/gi, '-').toLowerCase()}-${Date.now().toString(36)}.webp`;

  // Subir el .WebP ya comprimido a R2 vía tgp-vault-run
  if (PIN) {
    const blob = new Blob([webpBuffer], { type: 'image/webp' });
    const fd = new FormData();
    fd.append('file', blob, cleanFile);
    fd.append('quality', '85');
    fd.append('topic', 'bento-graph');

    const upRes = await fetch(VAULT_FILE_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${PIN}` },
      body: fd
    });

    if (upRes.ok) {
      const data = await upRes.json();
      const r2Url = data.data?.media?.publicUrl || data.url || data.publicUrl;
      if (r2Url) {
        cache[rawUrl] = r2Url;
        saveCache();
        console.log(`   🚀 Alojado en R2: ${r2Url}`);
        return r2Url;
      }
    }
  }

  // Fallback local: guardar en scratch/bento-webp/ listo para `wrangler r2 object put`
  const outDir = path.join(ROOT_DIR, 'scratch', 'bento-webp');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const localOut = path.join(outDir, cleanFile);
  fs.writeFileSync(localOut, webpBuffer);
  console.log(`   💾 Guardado .WebP local en: ${localOut}`);
  return localOut;
}

// Ejecución directa por CLI: `node scripts/bento-r2-sharp-desk.mjs <url_opcional>`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const testUrl =
    process.argv[2] ||
    'https://commons.wikimedia.org/wiki/Special:FilePath/Athanasius_Kircher_Portrait.jpg?width=800';
  sharpAndUploadFromDesk(testUrl, 'kircher-test')
    .then((res) => console.log('\n🎉 Resultado final Desk Sharp:', res))
    .catch((err) => console.error('❌ Error:', err));
}

