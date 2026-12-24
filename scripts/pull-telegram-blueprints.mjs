#!/usr/bin/env node
/**
 * scripts/pull-telegram-blueprints.mjs
 * Lista y descarga a `scratch/blueprints-pendientes/` los Blueprints .md generados
 * por Asesor Móvil Telegram en el bucket privado R2 `tgp-private-vault` (`blueprints/pendientes/`).
 * Usa `node:crypto` (SigV4 nativo) sin dependencias extra; lee .env o Secret Manager (gcloud).
 *
 * Uso:
 *   node scripts/pull-telegram-blueprints.mjs         (lista y descarga)
 *   node scripts/pull-telegram-blueprints.mjs --list  (solo lista)
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const OUT_DIR = path.join(ROOT_DIR, 'scratch', 'blueprints-pendientes');
const WRANGLER_BIN = path.join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const BUCKET = 'tgp-private-vault';

function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

function readGcloudSecret(name) {
  try {
    if (process.platform === 'win32') {
      return execFileSync('cmd.exe', ['/c', 'gcloud', 'secrets', 'versions', 'access', 'latest', `--secret=${name}`], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      }).trim();
    }
    return execFileSync('gcloud', ['secrets', 'versions', 'access', 'latest', `--secret=${name}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
  } catch {
    return '';
  }
}

function hmac(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

async function listKeysViaR2S3() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || readGcloudSecret('CLOUDFLARE_ACCOUNT_ID');
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || readGcloudSecret('R2_ACCESS_KEY_ID');
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || readGcloudSecret('R2_SECRET_ACCESS_KEY');
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('Faltan credenciales R2 (CLOUDFLARE_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY).');
  }

  const host = `${accountId}.r2.cloudflarestorage.com`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const canonicalUri = `/${BUCKET}`;
  const canonicalQuery = 'list-type=2&prefix=' + encodeURIComponent('blueprints/pendientes/');
  const payloadHash = sha256Hex('');
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = ['GET', canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authHeader = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const url = `https://${host}${canonicalUri}?${canonicalQuery}`;
  const res = await fetch(url, {
    headers: {
      Host: host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authHeader
    },
    signal: AbortSignal.timeout(15000)
  });
  const xml = await res.text();
  if (!res.ok) {
    throw new Error(`R2 S3 HTTP ${res.status}: ${xml.slice(0, 200)}`);
  }

  const keys = [];
  for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) {
    if (m[1] && m[1].endsWith('.md')) keys.push(m[1]);
  }
  return keys;
}

async function main() {
  loadDotEnv();
  const listOnly = process.argv.includes('--list');
  const keys = await listKeysViaR2S3();

  if (keys.length === 0) {
    console.log('📭 No hay blueprints pendientes en tgp-private-vault/blueprints/pendientes/.');
    return;
  }

  console.log(`📁 ${keys.length} blueprint(s) pendiente(s) en ${BUCKET}:`);
  for (const k of keys) console.log(`  - ${k}`);
  if (listOnly) return;

  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const k of keys) {
    const dest = path.join(OUT_DIR, path.basename(k));
    execFileSync(process.execPath, [WRANGLER_BIN, 'r2', 'object', 'get', `${BUCKET}/${k}`, '--file', dest, '--remote'], {
      stdio: 'inherit'
    });
  }
  console.log(`✅ Descargados en ${OUT_DIR}`);
}

main().catch((err) => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});
