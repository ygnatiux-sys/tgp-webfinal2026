#!/usr/bin/env node
/**
 * scripts/sync-turso-node-counts.mjs
 * Fase 2B-1: Precalcula por cada nodo grounded de D1 (`tgp-bento-graph`) cuántos libros
 * distintos de Turso (`tgp-rag-corpus`) corresponden a:
 *   1) Obras propias (`libros.autor`)
 *   2) Libros que lo citan (`fragmentos_fts` usando frase exacta entre comillas)
 *
 * Uso:
 *   node scripts/sync-turso-node-counts.mjs --dry-run
 *   node scripts/sync-turso-node-counts.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const isDryRun = process.argv.includes('--dry-run');

function loadEnvVars() {
  const env = { ...process.env };
  for (const fname of ['.env', '.dev.vars']) {
    const fpath = path.resolve(process.cwd(), fname);
    if (!fs.existsSync(fpath)) continue;
    const raw = fs.readFileSync(fpath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!env[key]) env[key] = val;
    }
  }
  return env;
}

function normText(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeParseJson(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function runWranglerD1(args) {
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const out = execFileSync(npxCmd, ['wrangler', 'd1', 'execute', 'tgp-bento-graph', '--remote', ...args], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    shell: process.platform === 'win32'
  });
  return out;
}

async function queryTurso(httpUrl, token, sql, args = []) {
  const res = await fetch(httpUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      requests: [
        { type: 'execute', stmt: { sql, args } },
        { type: 'close' }
      ]
    })
  });
  if (!res.ok) {
    throw new Error(`Turso HTTP ${res.status}`);
  }
  const data = await res.json();
  const result = data?.results?.[0]?.response?.result;
  if (!result) return [];
  const cols = (result.cols || []).map((c) => c.name);
  return (result.rows || []).map((row) => {
    const obj = {};
    cols.forEach((col, i) => {
      obj[col] = row[i]?.value ?? null;
    });
    return obj;
  });
}

function matchAuthorBook(bookAuthorNorm, candidateNamesNorm) {
  if (!bookAuthorNorm) return false;
  for (const cand of candidateNamesNorm) {
    if (!cand || cand.length < 4) continue;
    if (bookAuthorNorm === cand) return true;
    const words = cand.split(' ').filter((w) => w.length >= 3);
    if (words.length >= 2 && words.every((w) => bookAuthorNorm.includes(w))) {
      return true;
    }
  }
  return false;
}

async function main() {
  const env = loadEnvVars();
  const rawUrl = (env.TURSO_DATABASE_URL || '').trim();
  const token = (env.TURSO_AUTH_TOKEN || '').trim();
  if (!rawUrl || !token) {
    console.error('❌ Faltan TURSO_DATABASE_URL o TURSO_AUTH_TOKEN en .env / .dev.vars');
    process.exit(1);
  }
  const httpUrl = rawUrl.replace(/^libsql:\/\//i, 'https://').replace(/\/$/, '') + '/v2/pipeline';

  console.log('📡 Leyendo nodos grounded desde D1 (tgp-bento-graph)...');
  const d1Raw = runWranglerD1([
    '--json',
    '--command=SELECT id, label, type, subtipo_entidad, alias_json FROM bento_nodes WHERE status = \'grounded\' ORDER BY label ASC'
  ]);
  const parsedD1 = JSON.parse(d1Raw);
  const nodes = parsedD1?.[0]?.results || [];
  console.log(`✅ Nodos grounded encontrados: ${nodes.length}`);

  console.log('📚 Cargando catálogo de libros desde Turso (tgp-rag-corpus)...');
  const allBooks = await queryTurso(
    httpUrl,
    token,
    'SELECT book_hash, titulo_canonico, autor FROM libros'
  );
  const normalizedBooks = allBooks.map((b) => ({
    book_hash: String(b.book_hash || ''),
    titulo: String(b.titulo_canonico || 'Libro sin título'),
    autor: String(b.autor || 'Autor no especificado'),
    autorNorm: normText(b.autor)
  }));
  console.log(`✅ Libros cargados desde Turso: ${normalizedBooks.length}`);

  const results = [];
  for (const node of nodes) {
    const aliases = safeParseJson(node.alias_json, []);
    const rawCandidates = [node.label, ...(Array.isArray(aliases) ? aliases : [])]
      .map((s) => String(s || '').trim())
      .filter((s) => s.length >= 4);

    const uniqueCandidates = Array.from(new Set(rawCandidates));
    const candidateNamesNorm = uniqueCandidates.map(normText).filter(Boolean);
    const isPersonOrAuthor =
      node.type === 'autor' || String(node.subtipo_entidad || '').toLowerCase() === 'persona';

    // Paso A: Obras propias en `libros.autor`
    const ownedMap = new Map();
    if (isPersonOrAuthor) {
      for (const b of normalizedBooks) {
        if (b.book_hash && matchAuthorBook(b.autorNorm, candidateNamesNorm)) {
          ownedMap.set(b.book_hash, {
            titulo: b.titulo,
            autor: b.autor,
            tipo: 'obra_propia'
          });
        }
      }
    }

    // Paso B: Libros que lo citan en `fragmentos_fts` usando frase exacta entre comillas
    const phraseQueries = uniqueCandidates
      .filter((c) => c.includes(' ') || c.length >= 6)
      .slice(0, 4)
      .map((c) => `"${c.replace(/"/g, ' ').trim()}"`);

    const mentionMap = new Map();
    if (phraseQueries.length > 0) {
      const ftsMatch = phraseQueries.join(' OR ');
      try {
        const hits = await queryTurso(
          httpUrl,
          token,
          `SELECT DISTINCT l.book_hash, l.titulo_canonico, l.autor
           FROM fragmentos_fts m
           JOIN fragmentos f ON f.id = m.rowid
           JOIN libros l ON l.book_hash = f.book_hash
           WHERE fragmentos_fts MATCH ?
           LIMIT 50`,
          [{ type: 'text', value: ftsMatch }]
        );
        for (const h of hits) {
          const bh = String(h.book_hash || '');
          if (!bh || ownedMap.has(bh) || mentionMap.has(bh)) continue;
          mentionMap.set(bh, {
            titulo: String(h.titulo_canonico || 'Libro del corpus TGP'),
            autor: String(h.autor || 'Autor no especificado'),
            tipo: 'mencion'
          });
        }
      } catch (err) {
        console.warn(`⚠️ FTS error en "${node.label}": ${err.message}`);
      }
    }

    const ownedList = Array.from(ownedMap.values());
    const mentionList = Array.from(mentionMap.values());
    const totalCount = ownedList.length + mentionList.length;
    const preview = [...ownedList, ...mentionList].slice(0, 4);

    results.push({
      id: node.id,
      label: node.label,
      ownedCount: ownedList.length,
      mentionCount: mentionList.length,
      totalCount,
      preview
    });
  }

  // Muestra obligatoria de control (10 nodos clave)
  const targetLabels = [
    'Kircher',
    'Bailly',
    'Däniken',
    'Daniken',
    'Cremo',
    'Newton',
    'Piazzolla',
    'Buenos Aires',
    'Gardel',
    'Alfonso X',
    'Bruno'
  ];
  const sample = [];
  for (const r of results) {
    if (targetLabels.some((t) => normText(r.label).includes(normText(t))) && sample.length < 10) {
      sample.push(r);
    }
  }
  while (sample.length < 10 && sample.length < results.length) {
    const next = results.find((r) => !sample.includes(r) && r.totalCount > 0) || results[sample.length];
    if (!next || sample.includes(next)) break;
    sample.push(next);
  }

  console.log('\n📊 MUESTRA DE CONTROL (10 NODOS):');
  console.table(
    sample.map((s) => ({
      Nodo: s.label,
      ObrasPropias: s.ownedCount,
      Menciones: s.mentionCount,
      TotalLibros: s.totalCount,
      Top1: s.preview[0] ? `[${s.preview[0].tipo}] ${s.preview[0].titulo.slice(0, 38)}` : '-'
    }))
  );

  if (isDryRun) {
    console.log('\n🧪 Modo --dry-run activo: no se escribió nada en D1.');
    return;
  }

  const sqlStatements = results.map((r) => {
    const escId = r.id.replace(/'/g, "''");
    const escJson = JSON.stringify(r.preview).replace(/'/g, "''");
    return `UPDATE bento_nodes SET rag_books_count = ${r.totalCount}, rag_books_preview_json = '${escJson}' WHERE id = '${escId}';`;
  });

  const tmpSqlPath = path.join(os.tmpdir(), `sync_turso_counts_${Date.now()}.sql`);
  fs.writeFileSync(tmpSqlPath, sqlStatements.join('\n'), 'utf8');
  console.log(`\n💾 Actualizando ${results.length} nodos en D1...`);
  runWranglerD1([`--file=${tmpSqlPath}`]);
  fs.unlinkSync(tmpSqlPath);
  console.log('✅ D1 actualizado con rag_books_count y rag_books_preview_json.');
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
