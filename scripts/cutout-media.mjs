#!/usr/bin/env node
/**
 * scripts/cutout-media.mjs
 * Pipeline granular de recorte semántico (@imgly/background-removal-node) + optimización Sharp → WebP alfa + subida opcional a Cloudflare R2.
 *
 * Modos de uso:
 *   1) Por entidad del Atlas (descarga imagen canónica, recorta, convierte a WebP y sube a R2):
 *      node scripts/cutout-media.mjs --slug astor-piazzolla
 *      node scripts/cutout-media.mjs --slug astor-piazzolla --no-upload
 *
 *   2) Por archivo local (retratos, estatuas, artefactos de hemeroteca):
 *      node scripts/cutout-media.mjs --input ./foto.jpg --out ./scratch/cutouts/foto.webp
 *      node scripts/cutout-media.mjs --input ./foto.jpg --out ./scratch/cutouts/foto.webp --r2-key entidades/cutouts/custom.webp
 *
 *   3) Por URL remota:
 *      node scripts/cutout-media.mjs --url "https://upload.wikimedia.org/..." --out ./scratch/cutouts/pieza.webp
 *
 * Opciones adicionales:
 *   --max-width 900       Ancho máximo en px (default: 900)
 *   --max-height 1100     Alto máximo en px (default: 1100)
 *   --quality 92          Calidad WebP (default: 92)
 *   --grayscale           Aplica blanco y negro editorial (default: color original)
 *   --model medium        Modelo imgly: small | medium (default: medium)
 *   --api-base <url>      Base de API de entidades (default: https://tgp-webfinal2026.pages.dev)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const DEFAULT_API_BASE = 'https://tgp-webfinal2026.pages.dev';
const R2_BUCKET = 'tgp-storage';
const R2_PUBLIC_BASE = 'https://storage.thegreatpuzzleproject.com';

function parseArgs(argv) {
  const args = {
    slug: '',
    input: '',
    url: '',
    out: '',
    r2Key: '',
    uploadR2: null,
    maxWidth: 900,
    maxHeight: 1100,
    quality: 92,
    grayscale: false,
    model: 'medium',
    apiBase: DEFAULT_API_BASE,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const next = argv[i + 1];
    switch (token) {
      case '--slug':
        args.slug = String(next || '').trim().toLowerCase();
        i++;
        break;
      case '--input':
        args.input = String(next || '').trim();
        i++;
        break;
      case '--url':
        args.url = String(next || '').trim();
        i++;
        break;
      case '--out':
        args.out = String(next || '').trim();
        i++;
        break;
      case '--r2-key':
        args.r2Key = String(next || '').trim().replace(/^\/+/, '');
        i++;
        break;
      case '--upload-r2':
        args.uploadR2 = true;
        break;
      case '--no-upload':
        args.uploadR2 = false;
        break;
      case '--max-width':
        args.maxWidth = Number(next) || 900;
        i++;
        break;
      case '--max-height':
        args.maxHeight = Number(next) || 1100;
        i++;
        break;
      case '--quality':
        args.quality = Number(next) || 92;
        i++;
        break;
      case '--grayscale':
        args.grayscale = true;
        break;
      case '--model':
        args.model = next === 'small' ? 'small' : 'medium';
        i++;
        break;
      case '--api-base':
        args.apiBase = String(next || DEFAULT_API_BASE).replace(/\/+$/, '');
        i++;
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
    }
  }

  return args;
}

function printHelp() {
  console.log(`
TGP Cutout & WebP Pipeline (@imgly/background-removal-node + sharp)

Ejemplos:
  node scripts/cutout-media.mjs --slug astor-piazzolla
  node scripts/cutout-media.mjs --slug astor-piazzolla --no-upload
  node scripts/cutout-media.mjs --input ./retrato.jpg --out ./scratch/cutouts/retrato.webp
  node scripts/cutout-media.mjs --url "https://..." --out ./scratch/cutouts/pieza.webp --r2-key entidades/cutouts/pieza.webp
`);
}

async function fetchImageBuffer(remoteUrl) {
  const res = await fetch(remoteUrl, {
    headers: {
      'User-Agent': 'TGP-Cutout-Pipeline/1.0 (https://thegreatpuzzleproject.com)',
      Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
    },
  });
  if (!res.ok) {
    throw new Error(`No se pudo descargar la imagen (${res.status}): ${remoteUrl}`);
  }
  const contentType = res.headers.get('content-type') || 'image/jpeg';
  const arrayBuffer = await res.arrayBuffer();
  return { buffer: Buffer.from(arrayBuffer), contentType };
}

async function resolveSlugImage(slug, apiBase) {
  const endpoint = `${apiBase}/api/v1/entidad/${encodeURIComponent(slug)}`;
  console.log(`🔎 Consultando entidad en ${endpoint}...`);
  const res = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`API respondió ${res.status} para entidad '${slug}'`);
  }
  const payload = await res.json();
  if (!payload?.ok || !payload?.entidad) {
    throw new Error(payload?.error || `Entidad '${slug}' no encontrada`);
  }
  const entidad = payload.entidad;
  const imgUrl =
    entidad.resolved_image_url ||
    (entidad.r2_thumb_key
      ? `${R2_PUBLIC_BASE}/${String(entidad.r2_thumb_key).replace(/^\/+/, '')}`
      : entidad.primary_image_url);

  if (!imgUrl) {
    throw new Error(`La entidad '${slug}' no tiene imagen asociada en D1.`);
  }
  return { entidad, imgUrl };
}

function runImglyInSubprocess(inputPngPath, outputPngPath, model) {
  // Ejecuta @imgly/background-removal-node en un subproceso aislado para evitar colisión
  // de doble carga de libvips/GLib entre sharp@0.34 (raíz) y sharp@0.32 (interno de imgly) en Windows.
  const workerCode = `
    import fs from 'node:fs';
    import { removeBackground } from '@imgly/background-removal-node';
    const [inPath, outPath, model] = process.argv.slice(1);
    const buf = fs.readFileSync(inPath);
    const blob = new Blob([buf], { type: 'image/png' });
    const outBlob = await removeBackground(blob, {
      model,
      output: { format: 'image/png', quality: 1 }
    });
    fs.writeFileSync(outPath, Buffer.from(await outBlob.arrayBuffer()));
  `;
  execFileSync(process.execPath, ['--input-type=module', '-e', workerCode, inputPngPath, outputPngPath, model], {
    stdio: 'inherit',
  });
}

function uploadFileToR2(localFilePath, r2Key) {
  const cleanKey = r2Key.replace(/^\/+/, '');
  console.log(`☁️  Subiendo a Cloudflare R2: ${R2_BUCKET}/${cleanKey} ...`);
  const wranglerBin = path.resolve('node_modules', 'wrangler', 'bin', 'wrangler.js');
  execFileSync(
    process.execPath,
    [
      wranglerBin,
      'r2',
      'object',
      'put',
      `${R2_BUCKET}/${cleanKey}`,
      '--file',
      localFilePath,
      '--content-type',
      'image/webp',
      '--cache-control',
      'public, max-age=31536000, immutable',
      '--remote',
    ],
    { stdio: 'inherit' }
  );
  return `${R2_PUBLIC_BASE}/${cleanKey}`;
}

async function run() {
  const args = parseArgs(process.argv.slice(2));

  if (!args.slug && !args.input && !args.url) {
    printHelp();
    process.exit(1);
  }

  let sourceBuffer;
  let sourceMime = 'image/png';
  let label = 'custom-media';

  if (args.slug) {
    const { entidad, imgUrl } = await resolveSlugImage(args.slug, args.apiBase);
    label = entidad.label || args.slug;
    console.log(`📸 Imagen fuente de ${label}: ${imgUrl}`);
    const downloaded = await fetchImageBuffer(imgUrl);
    sourceBuffer = downloaded.buffer;
    sourceMime = downloaded.contentType.split(';')[0].trim() || 'image/jpeg';

    if (!args.out) {
      args.out = path.resolve('scratch', 'cutouts', `${args.slug}.webp`);
    }
    if (!args.r2Key) {
      args.r2Key = `entidades/cutouts/${args.slug}.webp`;
    }
    if (args.uploadR2 === null) {
      args.uploadR2 = true;
    }
  } else if (args.url) {
    label = path.basename(new URL(args.url).pathname) || 'remote-image';
    console.log(`📥 Descargando ${args.url}...`);
    const downloaded = await fetchImageBuffer(args.url);
    sourceBuffer = downloaded.buffer;
    sourceMime = downloaded.contentType.split(';')[0].trim() || 'image/jpeg';
    if (!args.out) {
      const base = label.replace(/\.[^.]+$/, '') || `cutout-${Date.now()}`;
      args.out = path.resolve('scratch', 'cutouts', `${base}.webp`);
    }
    if (args.uploadR2 === null) {
      args.uploadR2 = Boolean(args.r2Key);
    }
  } else {
    const absInput = path.resolve(args.input);
    if (!fs.existsSync(absInput)) {
      throw new Error(`Archivo de entrada no encontrado: ${absInput}`);
    }
    label = path.basename(absInput);
    sourceBuffer = fs.readFileSync(absInput);
    const ext = path.extname(absInput).toLowerCase();
    sourceMime =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : 'image/jpeg';
    if (!args.out) {
      const base = path.basename(absInput, ext);
      args.out = path.resolve('scratch', 'cutouts', `${base}.webp`);
    }
    if (args.uploadR2 === null) {
      args.uploadR2 = Boolean(args.r2Key);
    }
  }

  // Normalizar entrada a PNG para máxima compatibilidad con @imgly/background-removal-node
  console.log(`🔧 Normalizando entrada con Sharp (${label})...`);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tgp-cutout-'));
  const tmpIn = path.join(tmpDir, 'input.png');
  const tmpOut = path.join(tmpDir, 'cutout.png');

  let cutoutPngBuffer;
  try {
    await sharp(sourceBuffer)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .png()
      .toFile(tmpIn);

    console.log(`✂️  Ejecutando segmentación semántica (@imgly/background-removal-node · modelo: ${args.model})...`);
    runImglyInSubprocess(tmpIn, tmpOut, args.model);
    cutoutPngBuffer = fs.readFileSync(tmpOut);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`✨ Post-procesando con Sharp → WebP alfa (${args.grayscale ? 'monocromo' : 'color original'})...`);
  let pipeline = sharp(cutoutPngBuffer)
    .ensureAlpha()
    .trim({ threshold: 10 })
    .resize({
      width: args.maxWidth,
      height: args.maxHeight,
      fit: 'inside',
      withoutEnlargement: true,
    });

  if (args.grayscale) {
    pipeline = pipeline.grayscale().normalise();
  }

  const outPath = path.resolve(args.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const info = await pipeline
    .webp({
      quality: args.quality,
      alphaQuality: 100,
      effort: 5,
    })
    .toFile(outPath);

  console.log(
    `✅ Cutout WebP generado: ${outPath} (${info.width}×${info.height}, ${(info.size / 1024).toFixed(1)} KB)`
  );

  if (args.uploadR2 && args.r2Key) {
    const publicUrl = uploadFileToR2(outPath, args.r2Key);
    console.log(`🌐 URL pública R2: ${publicUrl}`);
  }
}

run().catch((err) => {
  console.error('❌ Error en cutout-media:', err?.message || err);
  process.exit(1);
});
