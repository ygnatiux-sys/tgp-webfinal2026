#!/usr/bin/env node
/**
 * scripts/voice-factory/generate-scripts.mjs
 * Genera guiones hablados "Punto Dulce" (45-60 palabras, Answer-First / Lectura Fácil)
 * desde D1 usando Gemini Flash + style-validator.mjs (hasta 2 reintentos automáticos).
 *
 * Uso:
 *   node scripts/voice-factory/generate-scripts.mjs --lang=es --slugs=astor-piazzolla,osvaldo-pugliese,athanasius-kircher --dry-run
 *   node scripts/voice-factory/generate-scripts.mjs --lang=es --slugs=astor-piazzolla,osvaldo-pugliese,athanasius-kircher --apply
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { BRAND_CLOSINGS, validateVoiceScript } from './style-validator.mjs';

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
  const opts = { lang: 'es', limit: 3, slugs: [], dryRun: true, apply: false, force: false };
  for (const a of argv) {
    if (a.startsWith('--lang=')) opts.lang = a.split('=')[1].trim().toLowerCase();
    else if (a.startsWith('--limit=')) opts.limit = Math.max(1, Number(a.split('=')[1]) || 3);
    else if (a.startsWith('--slugs=')) {
      opts.slugs = a
        .split('=')[1]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    } else if (a === '--apply') {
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

function escapeSql(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

async function generateWithGemini(apiKey, node, lang, previousErrors = []) {
  const closing = BRAND_CLOSINGS[lang] || BRAND_CLOSINGS.es;
  const langName = lang === 'en' ? 'English' : lang === 'pt' ? 'Portuguese' : 'Rioplatense/Neutral Spanish';

  const retryNote =
    previousErrors.length > 0
      ? `\n\nCORRECCIÓN OBLIGATORIA DEL INTENTO ANTERIOR (falló validación):\n- ${previousErrors.join('\n- ')}\nReescribí cumpliendo TODOS los límites estrictamente.`
      : '';

  const langInstruction =
    lang === 'en'
      ? 'Write STRICTLY in natural, fluent English (zero Spanish words).'
      : lang === 'pt'
      ? 'Escreva ESTRITAMENTE em português brasileiro natural (PROIBIDO usar palavras em espanhol ou portunhol, como "vivió", "nació", "fue", "el", "año", "siglo").'
      : 'Redactá estrictamente en español rioplatense/neutro sobrio.';

  const prompt = `Sos un editor de radio cultural sobrio y riguroso para The Great Puzzle Project.
Redactá una ficha hablada en ${langName} usando ÚNICAMENTE los datos verificados provistos abajo.
${langInstruction}

REGLAS ESTRICTAS:
1. Longitud exacta: entre 48 y 58 palabras en total (incluyendo el cierre de marca).
2. Estructura radial: 3 a 5 oraciones cortas, en voz activa, máximo 16 palabras por oración, una sola idea por oración.
3. Tono 100 % neutral, verificable y didáctico (sin adjetivos grandilocuentes ni teorías personales).
4. BLINDAJE E-E-A-T (Historia Alternativa): si la entidad pertenece a historia alternativa, teorías marginales o paleocontacto (ej. Tellinger, Hancock, Collins, von Däniken, etc.), redactá estrictamente con verbos de atribución verificable ("autor que propone...", "sostiene la hipótesis no académica de..."), jamás presentando teorías especulativas como hecho histórico comprobado.
5. Higiene TTS absoluta: texto plano puro, CERO Markdown, CERO HTML, CERO paréntesis, CERO corchetes, CERO comillas innecesarias, CERO abreviaturas (escribí siglos y fechas en palabras claras, ej. "siglo diecisiete" / "seventeenth century" / "século dezessete"), CERO lenguaje visual ("mirá", "hacé clic") y NUNCA escribas URLs.
6. La última oración DEBE ser exactamente literal: ${closing}

DATOS VERIFICADOS DEL NODO:
- Nombre: ${node.label}
- Tipo: ${node.subtipo_entidad || node.type}
- Época: ${node.epoch || 'no especificada'}
- Años: ${node.year_start ?? ''} a ${node.year_end ?? ''}
- Territorio: ${[node.city_name, node.region].filter(Boolean).join(', ') || 'no especificado'}
- Resumen verificado: ${node.summary || '(sin resumen)'}${retryNote}

Devolvé ÚNICAMENTE el texto hablado final, sin encabezados ni comillas.`;

  const models = ['gemini-2.5-flash'];
  let lastErr = '';
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 1024,
            thinkingConfig: { thinkingBudget: 0 }
          }
        })
      }
    );
    if (!res.ok) {
      lastErr = `${model}: HTTP ${res.status} ${(await res.text()).slice(0, 140)}`;
      continue;
    }
    const data = await res.json();
    const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (txt) return { text: txt, model };
  }
  throw new Error(`No se pudo generar texto con Gemini: ${lastErr}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    console.error('❌ Falta GEMINI_API_KEY en .env');
    process.exit(1);
  }

  let where = `status = 'grounded' AND slug IS NOT NULL AND TRIM(slug) != ''`;
  if (!opts.force && opts.lang === 'es') {
    where += ` AND COALESCE(audio_status, 'pending') != 'ready'`;
  }
  if (opts.slugs.length > 0) {
    where += ` AND slug IN (${opts.slugs.map((s) => escapeSql(s)).join(',')})`;
  }

  const sql = `SELECT id, slug, label, type, subtipo_entidad, epoch, year_start, year_end, city_name, region, summary, audio_status FROM bento_nodes WHERE ${where} ORDER BY slug ASC LIMIT ${opts.slugs.length > 0 ? opts.slugs.length : opts.limit};`;
  const rows = queryD1Remote(sql);

  const estChars = rows.length * 360;
  const estCostUsd = ((rows.length * 350) / 1_000_000) * 0.5;
  console.log(`\n📋 Plan generate-scripts (--lang=${opts.lang} · modo=${opts.apply ? 'APPLY' : 'DRY-RUN'})`);
  console.log(`   Entidades seleccionadas : ${rows.length}`);
  console.log(`   Caracteres estimados    : ~${estChars}`);
  console.log(`   Costo estimado texto    : ~$${estCostUsd.toFixed(5)} USD`);

  if (rows.length === 0) {
    console.log('ℹ️  No hay entidades pendientes para procesar (usá --force si querés regenerar).');
    return;
  }

  const results = [];
  for (const node of rows) {
    let valid = null;
    let modelUsed = '';
    let prevErrors = [];

    for (let attempt = 1; attempt <= 3; attempt++) {
      const gen = await generateWithGemini(apiKey, node, opts.lang, prevErrors);
      modelUsed = gen.model;
      valid = validateVoiceScript(gen.text, opts.lang);
      if (valid.ok) break;
      prevErrors = valid.errors;
      console.log(`   ⚠️  [${node.slug}] intento ${attempt} rechazado: ${valid.errors.join(' | ')}`);
    }

    if (!valid?.ok) {
      console.error(`   ❌ [${node.slug}] falló validación tras 3 intentos:`, valid?.errors);
      continue;
    }

    console.log(`   ✅ [${node.slug}] (${valid.words} palabras, ${valid.sentences} oraciones, ${modelUsed})`);
    console.log(`      "${valid.cleanText}"`);

    results.push({
      id: node.id,
      slug: node.slug,
      label: node.label,
      lang: opts.lang,
      words: valid.words,
      sentences: valid.sentences,
      maxSentenceWords: valid.maxSentenceWords,
      model: modelUsed,
      alexa_script: valid.cleanText
    });

    if (opts.apply) {
      if (opts.lang === 'es') {
        const upd = `UPDATE bento_nodes SET alexa_script = ${escapeSql(valid.cleanText)}, audio_status = CASE WHEN audio_status = 'ready' THEN 'ready' ELSE 'script_ready' END, actualizado_en = datetime('now') WHERE id = ${escapeSql(node.id)};`;
        queryD1Remote(upd);
      } else {
        const upd = `INSERT INTO bento_node_translations (node_id, lang, title, summary, alexa_script, audio_status, updated_at) VALUES (${escapeSql(node.id)}, ${escapeSql(opts.lang)}, ${escapeSql(node.label)}, ${escapeSql(node.summary || '')}, ${escapeSql(valid.cleanText)}, 'script_ready', datetime('now')) ON CONFLICT(node_id, lang) DO UPDATE SET title = excluded.title, alexa_script = excluded.alexa_script, audio_status = CASE WHEN bento_node_translations.audio_status = 'ready' THEN 'ready' ELSE 'script_ready' END, updated_at = datetime('now');`;
        queryD1Remote(upd);
      }
    }
  }

  const outDir = path.join(ROOT_DIR, 'scratch', 'voice-factory');
  fs.mkdirSync(outDir, { recursive: true });
  const previewPath = path.join(outDir, `preview-${opts.lang}.json`);
  fs.writeFileSync(previewPath, JSON.stringify({ generated_at: new Date().toISOString(), lang: opts.lang, items: results }, null, 2), 'utf8');
  console.log(`\n💾 Vista previa guardada en: ${previewPath}`);
  if (!opts.apply) {
    console.log('ℹ️  Modo --dry-run: D1 NO fue modificado. Re-ejecutá con --apply para guardar en D1.');
  } else {
    console.log(`✅ ${results.length} guiones guardados en D1 remoto.`);
  }
}

main().catch((err) => {
  console.error('❌ Error:', err);
  process.exit(1);
});
