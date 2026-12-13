/**
 * src/lib/vault-r2.mjs
 * Módulo Agnóstico de Ingesta, Conversión WebP y Subida a Cloudflare R2
 * Compatible con Node.js en Desk Local y Workers/Cloud Run.
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const R2_PUBLIC_BASE = 'https://storage.thegreatpuzzleproject.com';
const VAULT_INGEST_URL = 'https://tgp-vault-run-713934653057.us-central1.run.app/vault-ingest';

// Resolver VAULT_PIN desde process.env o parseo de .env sin dotenv externo
function getVaultPin() {
  if (process.env.VAULT_PIN) return process.env.VAULT_PIN.trim();
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      const m = content.match(/^\s*VAULT_PIN\s*=\s*['"]?([0-9]{4})['"]?/m);
      if (m) return m[1].trim();
    }
  } catch {}
  return '';
}

/**
 * Transmuta cualquier buffer de imagen a WebP optimizado y lo sube a R2 vía tgp-vault-run
 * @param {Buffer} buffer - Buffer binario de la imagen
 * @param {string} folder - Carpeta destino en R2 (ej: 'wikimedia', 'sinteticas-banana')
 * @param {string} customName - Nombre base del archivo (sin extensión)
 * @returns {Promise<{ url: string, key: string, width: number, height: number }>}
 */
export async function uploadBufferToR2Webp(buffer, folder = 'vault-media', customName = '') {
  const metadata = await sharp(buffer).metadata();
  
  // Si la imagen es panorámica o editorial, asegurar máximo 1920x1080 o conservar dimensiones nativas
  let transform = sharp(buffer);
  if (metadata.width && metadata.width > 1920) {
    transform = transform.resize({ width: 1920, withoutEnlargement: true });
  }

  const webpBuffer = await transform
    .webp({ quality: 88, effort: 4 })
    .toBuffer();

  const cleanBase = (customName || `tgp-${Date.now()}`)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]/g, '-')
    .slice(0, 45);

  const pin = getVaultPin();
  if (!pin) {
    throw new Error('VAULT_PIN no disponible para autenticar subida a R2.');
  }

  const formData = new FormData();
  formData.append('file', new Blob([webpBuffer], { type: 'image/webp' }), `${cleanBase}.webp`);
  formData.append('title', customName || 'TGP Curaduría Visual');
  formData.append('topic', folder);

  const res = await fetch(VAULT_INGEST_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${pin}`
    },
    body: formData
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error subiendo imagen a R2 vía tgp-vault-run (${res.status}): ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  const publicUrl = data.data?.media?.publicUrl || data.url || data.publicUrl;
  if (!publicUrl) {
    throw new Error('Respuesta inválida de tgp-vault-run: no se devolvió URL pública.');
  }

  return {
    url: publicUrl,
    key: publicUrl.replace(`${R2_PUBLIC_BASE}/`, ''),
    width: data.data?.media?.width || metadata.width || 0,
    height: data.data?.media?.height || metadata.height || 0,
  };
}

/**
 * Descarga una imagen remota (ej: Wikimedia Commons), la convierte a WebP y la sube a R2
 * @param {string} remoteUrl - URL original de Wikimedia
 * @param {string} folder - Carpeta destino en R2
 * @param {string} titleHint - Título o tema para el nombre de archivo
 * @returns {Promise<string>} - URL pública final en R2
 */
export async function transmuteRemoteToR2(remoteUrl, folder = 'wikimedia', titleHint = '') {
  if (remoteUrl.includes('storage.thegreatpuzzleproject.com')) {
    return remoteUrl; // Ya está alojada en R2
  }

  const res = await fetch(remoteUrl, {
    headers: {
      'User-Agent': 'TGP-Vault-Transmuter/1.0 (contact@thegreatpuzzleproject.com)',
      'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
    },
  });

  if (!res.ok) {
    throw new Error(`Fallo al descargar imagen remota (${res.status}): ${remoteUrl}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const result = await uploadBufferToR2Webp(buffer, folder, titleHint);
  return result.url;
}
