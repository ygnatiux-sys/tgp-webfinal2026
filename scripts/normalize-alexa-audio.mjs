#!/usr/bin/env node
/**
 * scripts/normalize-alexa-audio.mjs
 * Normaliza grabaciones de voz (.wav, .mp3, .m4a, .ogg) al estándar Amazon Alexa Flash Briefing:
 * - MP3 CBR constante (256k por defecto o 192k), 44100 Hz, sonoridad -14 LUFS, pico máximo -2 dBTP.
 * - Verifica duración con ffprobe e imprime los comandos listos para subir a R2 y actualizar D1.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function printHelp() {
  console.log(`
Uso:
  node scripts/normalize-alexa-audio.mjs <archivo_entrada> <slug_entidad> [--bitrate=256k] [--out=<ruta.mp3>]

Ejemplos:
  node scripts/normalize-alexa-audio.mjs ./grabacion.wav astor-piazzolla
  node scripts/normalize-alexa-audio.mjs ./voz.m4a pacomio-tabennisi --bitrate=192k

Estándar aplicado (Amazon Alexa / Echo):
  - Codec: MP3 CBR constante (libmp3lame, -write_xing 0)
  - Bitrate: 256k (o 192k) · Frecuencia: 44100 Hz · Canales: 1 (mono voz limpia)
  - Sonoridad: loudnorm I=-14 LUFS · True Peak TP=-2 dBTP · LRA=11
`);
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  printHelp();
  process.exit(0);
}

const positional = args.filter((a) => !a.startsWith('--'));
const inputPath = positional[0];
const rawSlug = positional[1];
const bitrateArg = args.find((a) => a.startsWith('--bitrate='));
const outArg = args.find((a) => a.startsWith('--out='));

const bitrate = bitrateArg ? bitrateArg.split('=')[1].trim() : '256k';
if (!['192k', '256k'].includes(bitrate)) {
  console.error('❌ Bitrate inválido. Usá --bitrate=192k o --bitrate=256k.');
  process.exit(1);
}

if (!inputPath || !rawSlug) {
  console.error('❌ Faltan argumentos obligatorios: <archivo_entrada> <slug_entidad>');
  printHelp();
  process.exit(1);
}

const slug = rawSlug
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9-]+/g, '-')
  .replace(/^-+|-+$/g, '');

if (!slug) {
  console.error('❌ Slug inválido.');
  process.exit(1);
}

const resolvedInput = path.resolve(inputPath);
if (!fs.existsSync(resolvedInput)) {
  console.error(`❌ No existe el archivo de entrada: ${resolvedInput}`);
  process.exit(1);
}

const defaultOutDir = path.resolve(process.cwd(), 'scratch', 'alexa-audio');
const outputPath = outArg
  ? path.resolve(outArg.split('=')[1].trim())
  : path.join(defaultOutDir, `${slug}.mp3`);

fs.mkdirSync(path.dirname(outputPath), { recursive: true });

const REMOTION_BIN_DIR =
  'C:/Users/ygnat/Desktop/PROYECTOS TGP 2026/tgp-REMOTION/node_modules/@remotion/compositor-win32-x64-msvc';

function resolveBinary(name) {
  const envKey = name === 'ffmpeg' ? process.env.FFMPEG_PATH : process.env.FFPROBE_PATH;
  if (envKey && fs.existsSync(envKey)) return envKey;
  try {
    execFileSync(name, ['-version'], { stdio: 'pipe' });
    return name;
  } catch {}
  const candidate = path.join(REMOTION_BIN_DIR, `${name}.exe`);
  if (fs.existsSync(candidate)) return candidate;
  return null;
}

const ffmpegBin = resolveBinary('ffmpeg');
const ffprobeBin = resolveBinary('ffprobe');

if (!ffmpegBin) {
  console.error('❌ FFmpeg no está instalado o no está en el PATH (ni FFMPEG_PATH).');
  process.exit(1);
}

console.log(`🎙️  Normalizando audio para Alexa (${slug})...`);
console.log(`   FFmpeg  : ${ffmpegBin}`);
console.log(`   Entrada : ${resolvedInput}`);
console.log(`   Salida  : ${outputPath}`);
console.log(`   Perfil  : MP3 CBR ${bitrate} · 44100 Hz · -14 LUFS / -2 dBTP`);

try {
  execFileSync(
    ffmpegBin,
    [
      '-y',
      '-i',
      resolvedInput,
      '-vn',
      '-af',
      'loudnorm=I=-14:TP=-2:LRA=11',
      '-ar',
      '44100',
      '-ac',
      '1',
      '-codec:a',
      'libmp3lame',
      '-b:a',
      bitrate,
      '-write_xing',
      '0',
      outputPath
    ],
    { stdio: 'inherit' }
  );
} catch (err) {
  console.error('❌ Error ejecutando FFmpeg:', err?.message || err);
  process.exit(1);
}

let durationSec = null;
if (ffprobeBin) {
  try {
    const probeOut = execFileSync(
      ffprobeBin,
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        outputPath
      ],
      { encoding: 'utf8' }
    ).trim();
    const parsed = Number(probeOut);
    if (Number.isFinite(parsed) && parsed > 0) {
      durationSec = Math.round(parsed);
    }
  } catch {
    console.warn('⚠️  No se pudo ejecutar ffprobe para leer la duración exacta.');
  }
}

const stats = fs.statSync(outputPath);
const r2Key = `vault-audio/entidades/${slug}.mp3`;
const publicUrl = `https://storage.thegreatpuzzleproject.com/${r2Key}`;

console.log('\n✅ Audio normalizado con éxito.');
console.log(`   Tamaño   : ${(stats.size / 1024).toFixed(1)} KB`);
console.log(`   Duración : ${durationSec !== null ? `${durationSec} s` : 'No detectada'}`);
console.log(`   URL R2   : ${publicUrl}`);

console.log('\n── 1. Subir a Cloudflare R2 ──');
console.log(
  `npx wrangler r2 object put tgp-storage/${r2Key} --file="${outputPath}" --content-type=audio/mpeg --remote`
);

console.log('\n── 2. Marcar como ready en D1 remoto ──');
console.log(
  `npx wrangler d1 execute tgp-bento-graph --remote --command "UPDATE bento_nodes SET audio_r2_key = '${r2Key}', audio_duration_sec = ${durationSec ?? 'NULL'}, audio_status = 'ready' WHERE slug = '${slug}';"`
);
