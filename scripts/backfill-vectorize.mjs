#!/usr/bin/env node
/**
 * scripts/backfill-vectorize.mjs
 * Indexación inicial (backfill) de Macro-Salas (bento_puzzles_registry) y Nodos (bento_nodes)
 * desde Cloudflare D1 remoto hacia Cloudflare Vectorize (`tgp-grafo-salas-nodos`, 768d cosine).
 *
 * Usa functions/_shared/geminiModels.js como única fuente de verdad para embeddings.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { embedText768 } from '../functions/_shared/geminiModels.js';

const INDEX_NAME = 'tgp-grafo-salas-nodos';
const D1_NAME = 'tgp-bento-graph';

function loadDotEnv() {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq <= 0) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

function queryD1Remote(sql) {
  const wranglerBin = path.join(process.cwd(), 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const raw = execFileSync(
    process.execPath,
    [wranglerBin, 'd1', 'execute', D1_NAME, '--remote', '--json', '--command', sql],
    { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }
  );
  const start = raw.indexOf('[');
  const parsed = JSON.parse(start >= 0 ? raw.slice(start) : raw);
  return parsed?.[0]?.results || [];
}

function upsertNdjsonToVectorize(ndjsonPath) {
  const wranglerBin = path.join(process.cwd(), 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const out = execFileSync(
    process.execPath,
    [wranglerBin, 'vectorize', 'upsert', INDEX_NAME, `--file=${ndjsonPath}`],
    { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }
  );
  return out;
}

async function main() {
  loadDotEnv();
  const env = { GEMINI_API_KEY: process.env.GEMINI_API_KEY };
  if (!env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY no encontrada en .env ni en variables de entorno.');
  }

  console.log('1) Leyendo Macro-Salas y Nodos reales desde D1 remoto...');
  const rooms = queryD1Remote(
    `SELECT slug, titulo, descripcion, dominio, estado
     FROM bento_puzzles_registry
     WHERE slug != 'semillero-transito'
     ORDER BY titulo ASC;`
  );
  const nodes = queryD1Remote(
    `SELECT n.id, n.slug, n.label, n.type, n.epoch, n.summary, n.dominio,
            (SELECT GROUP_CONCAT(DISTINCT ep.puzzle_slug)
             FROM bento_edges e
             JOIN bento_edge_puzzles ep ON ep.edge_id = e.id
             WHERE e.source_id = n.id OR e.target_id = n.id) AS salas
     FROM bento_nodes n
     ORDER BY n.rowid ASC;`
  );

  console.log(`   -> ${rooms.length} Macro-Salas · ${nodes.length} Nodos encontrados.`);

  const records = [];

  // Embeddings de Macro-Salas
  for (const r of rooms) {
    const text = `Macro-Sala: ${r.titulo}. Slug: ${r.slug}. Dominio: ${r.dominio || 'general'}. Alcance temático: ${r.descripcion || r.titulo}`;
    const values = await embedText768(env, text, 'RETRIEVAL_DOCUMENT');
    if (values) {
      records.push({
        id: `room:${r.slug}`,
        values,
        metadata: {
          kind: 'room',
          slug: r.slug,
          titulo: String(r.titulo || r.slug).slice(0, 140),
          dominio: r.dominio || '',
          estado: r.estado || 'borrador'
        }
      });
    }
  }
  console.log(`   -> Embeddings de Macro-Salas generados: ${records.length}/${rooms.length}`);

  // Embeddings de Nodos en lotes concurrentes de 6
  let nodesEmbedded = 0;
  const concurrency = 6;
  for (let i = 0; i < nodes.length; i += concurrency) {
    const slice = nodes.slice(i, i + concurrency);
    const settled = await Promise.all(
      slice.map(async (n) => {
        const text = `${n.label} (${n.type}${n.epoch ? `, ${n.epoch}` : ''}). Dominio: ${n.dominio || ''}. Salas: ${n.salas || ''}. ${n.summary || ''}`;
        const values = await embedText768(env, text, 'RETRIEVAL_DOCUMENT');
        if (!values) return null;
        return {
          id: `node:${n.id}`,
          values,
          metadata: {
            kind: 'node',
            node_id: n.id,
            slug: n.slug || '',
            label: String(n.label || '').slice(0, 120),
            type: n.type || 'concepto',
            dominio: n.dominio || '',
            salas: String(n.salas || '').slice(0, 200)
          }
        };
      })
    );
    for (const rec of settled) {
      if (rec) {
        records.push(rec);
        nodesEmbedded++;
      }
    }
    if ((i + concurrency) % 60 === 0 || i + concurrency >= nodes.length) {
      console.log(`   -> Nodos vectorizados: ${nodesEmbedded}/${nodes.length}`);
    }
  }

  const tmpFile = path.join(os.tmpdir(), `tgp-vectorize-backfill-${Date.now()}.ndjson`);
  fs.writeFileSync(tmpFile, records.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  console.log(`2) Subiendo ${records.length} vectores (${rooms.length} salas + ${nodesEmbedded} nodos) a Vectorize...`);

  try {
    const out = upsertNdjsonToVectorize(tmpFile);
    console.log(out.trim());
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }

  console.log(`✅ Backfill completado: ${records.length} vectores cargados en ${INDEX_NAME}.`);
}

main().catch((err) => {
  console.error('❌ Error en backfill Vectorize:', err?.message || err);
  process.exit(1);
});
