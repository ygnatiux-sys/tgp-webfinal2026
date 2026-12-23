#!/usr/bin/env node
/**
 * scripts/voice-factory/synthesize-audio.mjs
 * Sintetiza audio WAV con gemini-3.8-flash-tts (Interactions API v1beta, estilo separado en speech_metadata),
 * normaliza a MP3 Alexa (256k CBR, -14 LUFS, -2 dBTP) via scripts/normalize-alexa-audio.mjs,
 * sube a Cloudflare R2 (tgp-storage/vault-audio/entidades/<slug>.mp3) y actualiza D1 a audio_status = 'ready'.
 *
 * Uso:
 *   node scripts/voice-factory/synthesize-audio.mjs --lang=es --slugs=astor-piazzolla,osvaldo-pugliese,athanasius-kircher --dry-run
 *   node scripts/voice-factory/synthesize-audio.mjs --lang=es --slugs=astor-piazzolla,osvaldo-pugliese,athanasius-kircher --apply
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT_DIR = process.cwd();

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = (m[2] || '').trim().replace(/^['"]|['"]$/g, '');
    }
  }
}
loadEnvFile(path.join(ROOT_DIR, '.env'));

function parseArgs(argv) {
  const opts = { lang: 'es', slugs: [], input: null, dryRun: true, apply: false, force: false };
  for (const a of argv) {
    if (a.startsWith('--lang=')) opts.lang = a.split('=')[1].trim().toLowerCase();
    else if (a.startsWith('--slugs=')) {
      opts.slugs = a
        .split('=')[1]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    } else if (a.startsWith('--input=')) opts.input = a.split('=')[1].trim();
    else if (a === '--apply') {
      opts.apply = true;
      opts.dryRun = false;
    } else if (a === '--dry-run') {
      opts.dryRun = true;
      opts.apply = false;
    } else if (a === '--force') {
      opts.force = true;
    }
  }
  return opts;
}

function escapeSql(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

const WRANGLER_BIN = path.join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

function queryD1Remote(sql) {
  const out = execFileSync(
    process.execPath,
    [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', '--json', '--command', sql],
    { cwd: ROOT_DIR, encoding: 'utf8' }
  );
  const jsonStart = out.indexOf('[');
  if (jsonStart === -1) throw new Error(`Respuesta D1 inesperada: ${out.slice(0, 200)}`);
  const parsed = JSON.parse(out.slice(jsonStart));
  return parsed[0]?.results || [];
}

function resolveVoiceForLang(lang) {
  const envMap = {
    es: process.env.GEMINI_VOICE_ID_ES,
    en: process.env.GEMINI_VOICE_ID_EN,
    pt: process.env.GEMINI_VOICE_ID_PT
  };
  const custom = (envMap[lang] || '').trim();
  if (custom) return { voice: custom, isCustom: true };
  return { voice: 'Charon', isCustom: false };
}

function getSpeechStyleForLang(lang) {
  if (lang === 'en') return 'calm, warm, articulate documentary narrator, clear diction, steady radio pace';
  if (lang === 'pt') return 'calm, warm, clear cultural radio narrator in natural Portuguese, steady pace';
  return 'calm, warm, clear cultural documentary narrator in neutral Spanish, steady radio pace';
}

async function synthesizeWavWithGemini(apiKey, text, voice, lang) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'gemini-3.8-flash-tts',
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: getSpeechStyleForLang(lang)
                }
              ]
            }
          ]
        }
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice }]
      }
    })
  });

  if (!res.ok) {
    throw new Error(`gemini-3.8-flash-tts HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }

  const data = await res.json();
  // Interactions API puede devolver output_audio.data o steps[].content[].data
  let b64 = data?.output_audio?.data || null;
  if (!b64 && Array.isArray(data?.steps)) {
    for (const st of data.steps) {
      if (Array.isArray(st?.content)) {
        for (const c of st.content) {
          if (c?.type === 'audio' && c?.data) b64 = c.data;
        }
      }
    }
  }
  if (!b64 && Array.isArray(data?.outputs)) {
    for (const o of data.outputs) {
      if (o?.type === 'audio' && o?.data) b64 = o.data;
    }
  }
  if (!b64) {
    throw new Error(`No se encontró audio base64 en respuesta TTS: ${JSON.stringify(data).slice(0, 260)}`);
  }
  return Buffer.from(b64, 'base64');
}

function getR2ClientIfAvailable() {
  try {
    const vaultEnv = 'C:/Users/ygnat/TGP-Vault-Run/.env';
    const remotionS3 = 'C:/Users/ygnat/Desktop/PROYECTOS TGP 2026/tgp-REMOTION/node_modules/@aws-sdk/client-s3';
    if (!fs.existsSync(vaultEnv) || !fs.existsSync(remotionS3)) return null;
    const require = createRequire(import.meta.url);
    const aws = require(remotionS3);
    const env = {};
    for (const line of fs.readFileSync(vaultEnv, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (m) env[m[1]] = (m[2] || '').trim().replace(/^['"]|['"]$/g, '');
    }
    if (!env.CLOUDFLARE_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) return null;
    return {
      bucket: env.R2_BUCKET_NAME || 'tgp-storage',
      PutObjectCommand: aws.PutObjectCommand,
      client: new aws.S3Client({
        region: 'auto',
        endpoint: `https://${env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: env.R2_ACCESS_KEY_ID,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY
        }
      })
    };
  } catch {
    return null;
  }
}

async function uploadMp3ToR2(r2Key, mp3Path) {
  const s3 = getR2ClientIfAvailable();
  if (s3) {
    await s3.client.send(
      new s3.PutObjectCommand({
        Bucket: s3.bucket,
        Key: r2Key,
        Body: fs.readFileSync(mp3Path),
        ContentType: 'audio/mpeg',
        CacheControl: 'public, max-age=31536000, immutable'
      })
    );
    return `https://storage.thegreatpuzzleproject.com/${r2Key}`;
  }
  execFileSync(
    'npx',
    ['wrangler', 'r2', 'object', 'put', `tgp-storage/${r2Key}`, `--file=${mp3Path}`, '--content-type=audio/mpeg', '--remote'],
    { cwd: ROOT_DIR, stdio: 'inherit', shell: true }
  );
  return `https://storage.thegreatpuzzleproject.com/${r2Key}`;
}

function getDurationFromNormalizeOutput(stdout) {
  const m = String(stdout || '').match(/Duración\s*:\s*(\d+)\s*s/i);
  return m ? Number(m[1]) : null;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const apiKey = (process.env.GEMINI_VOICE_API_KEY || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    console.error('❌ Falta GEMINI_API_KEY en .env');
    process.exit(1);
  }

  const { voice, isCustom } = resolveVoiceForLang(opts.lang);
  let items = [];

  if (opts.input && fs.existsSync(path.resolve(opts.input))) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(opts.input), 'utf8'));
    items = (parsed.items || []).filter((i) => opts.slugs.length === 0 || opts.slugs.includes(i.slug));
  } else {
    let where = `status = 'grounded' AND alexa_script IS NOT NULL AND TRIM(alexa_script) != ''`;
    if (!opts.force) where += ` AND COALESCE(audio_status, 'pending') != 'ready'`;
    if (opts.slugs.length > 0) where += ` AND slug IN (${opts.slugs.map((s) => escapeSql(s)).join(',')})`;
    items = queryD1Remote(`SELECT id, slug, label, alexa_script, audio_status FROM bento_nodes WHERE ${where} ORDER BY slug ASC;`);
  }

  const totalChars = items.reduce((acc, it) => acc + String(it.alexa_script || '').length, 0);
  // Estándar gemini-3.8-flash-tts: ~$0.00225 / 10s (~25s por ficha -> ~$0.0056 por ficha)
  const estCostUsd = items.length * 0.0056;

  console.log(`\n🎙️  Plan synthesize-audio (--lang=${opts.lang} · modo=${opts.apply ? 'APPLY' : 'DRY-RUN'})`);
  console.log(`   Voz seleccionada     : ${voice} (${isCustom ? 'IVC personalizada .env' : 'prebuilt fallback — configurar GEMINI_VOICE_ID_' + opts.lang.toUpperCase() + ' en .env para voz clonada'})`);
  console.log(`   Entidades a sintetizar: ${items.length}`);
  console.log(`   Caracteres totales   : ${totalChars}`);
  console.log(`   Costo aprox. Standard: ~$${estCostUsd.toFixed(4)} USD (Batch 50%: ~$${(estCostUsd / 2).toFixed(4)} USD)`);

  if (!opts.apply) {
    console.log('ℹ️  Modo --dry-run: no se llamó a TTS ni se subió a R2/D1. Pasá --apply para ejecutar.');
    return;
  }

  const wavDir = path.join(ROOT_DIR, 'scratch', 'voice-factory', 'wav', opts.lang);
  const mp3Dir = path.join(ROOT_DIR, 'scratch', 'alexa-audio', opts.lang === 'es' ? '' : opts.lang);
  fs.mkdirSync(wavDir, { recursive: true });
  fs.mkdirSync(mp3Dir, { recursive: true });

  const report = [];
  for (const item of items) {
    const wavPath = path.join(wavDir, `${item.slug}.wav`);
    const mp3Path = path.join(mp3Dir, `${item.slug}.mp3`);
    const r2Key = opts.lang === 'es' ? `vault-audio/entidades/${item.slug}.mp3` : `vault-audio/entidades/${opts.lang}/${item.slug}.mp3`;

    console.log(`\n🔊 [${item.slug}] Sintetizando con gemini-3.8-flash-tts (${voice})...`);
    const wavBuf = await synthesizeWavWithGemini(apiKey, item.alexa_script, voice, opts.lang);
    fs.writeFileSync(wavPath, wavBuf);

    const normOut = execFileSync(
      'node',
      ['scripts/normalize-alexa-audio.mjs', wavPath, item.slug, '--bitrate=256k', `--out=${mp3Path}`],
      { cwd: ROOT_DIR, encoding: 'utf8' }
    );
    const durationSec = getDurationFromNormalizeOutput(normOut);

    const publicUrl = await uploadMp3ToR2(r2Key, mp3Path);

    if (opts.lang === 'es') {
      const upd = `UPDATE bento_nodes SET alexa_script = ${escapeSql(item.alexa_script)}, audio_r2_key = ${escapeSql(r2Key)}, audio_duration_sec = ${durationSec ?? 'NULL'}, audio_status = 'ready', actualizado_en = datetime('now') WHERE slug = ${escapeSql(item.slug)};`;
      queryD1Remote(upd);
    } else {
      const upd = `INSERT INTO bento_node_translations (node_id, lang, title, alexa_script, audio_r2_key, audio_duration_sec, audio_status, updated_at) SELECT id, ${escapeSql(opts.lang)}, label, ${escapeSql(item.alexa_script)}, ${escapeSql(r2Key)}, ${durationSec ?? 'NULL'}, 'ready', datetime('now') FROM bento_nodes WHERE slug = ${escapeSql(item.slug)} ON CONFLICT(node_id, lang) DO UPDATE SET alexa_script = excluded.alexa_script, audio_r2_key = excluded.audio_r2_key, audio_duration_sec = excluded.audio_duration_sec, audio_status = 'ready', updated_at = datetime('now');`;
      queryD1Remote(upd);
    }

    console.log(`   ✅ [${item.slug}] ${durationSec}s · ${mp3Path} -> ${publicUrl}`);
    report.push({
      slug: item.slug,
      label: item.label,
      lang: opts.lang,
      voice,
      duration_sec: durationSec,
      local_mp3: mp3Path,
      r2_key: r2Key,
      public_url: publicUrl
    });
  }

  const repPath = path.join(ROOT_DIR, 'scratch', 'voice-factory', `synthesized-${opts.lang}.json`);
  fs.writeFileSync(repPath, JSON.stringify({ generated_at: new Date().toISOString(), items: report }, null, 2), 'utf8');
  console.log(`\n🎉 Síntesis completa (${report.length} audios). Reporte: ${repPath}`);
}

main().catch((err) => {
  console.error('❌ Error:', err);
  process.exit(1);
});
