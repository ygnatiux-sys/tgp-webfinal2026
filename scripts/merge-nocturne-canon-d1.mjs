#!/usr/bin/env node
/**
 * scripts/merge-nocturne-canon-d1.mjs
 * Fusiona (sin borrar ningún campo existente) las notas curatoriales, obras de referencia,
 * etimologías y sugerencias editoriales de Gemini en enriched_data de los 10 nodos clásicos
 * ya existentes en la sala `erotica-oriente-occidente` (Cloudflare D1 tgp-bento-graph).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const WRANGLER_BIN = path.join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

const CANON_ITEMS = [
  {
    slug: 'safo-de-lesbos',
    obra: 'Fragmentos líricos',
    periodo_lugar: 'c. 630–570 a. C., Lesbos',
    nota_gemini: 'Base de toda la poesía erótica occidental y matriz del imaginario sáfico rescatado luego en el siglo XIX.',
    sugerencia_formato: 'Matriz fundacional del imaginario sáfico',
  },
  {
    slug: 'aristofanes',
    obra: 'Lisístrata (Lysistrátē)',
    periodo_lugar: '411 a. C., Atenas',
    nota_gemini: 'Comedia política y sátira sexual; clave para conectar eros y poder en el grafo.',
    sugerencia_formato: 'Puente conceptual: eros y poder',
  },
  {
    slug: 'catulo',
    obra: 'Carmina',
    periodo_lugar: 'c. 60–54 a. C., Roma',
    nota_gemini: 'Poesía que oscila entre la pasión más fina (el ciclo de Lesbia) y la invectiva obscena romana.',
    sugerencia_formato: 'Contraste lírica / invectiva',
  },
  {
    slug: 'ovidio',
    obra: 'Ars Amatoria (Arte de amar)',
    periodo_lugar: 'c. 2 a. C.–2 d. C., Roma',
    nota_gemini: 'Del latín ars («técnica, oficio reglado») y amatoria («relativa al amor»): manual irónico de seducción que le costó al poeta el destierro en Tomis bajo Augusto.',
    etimologias: [
      { term: 'ars', origen: 'Latín', glosa: '«técnica, oficio reglado»' },
      { term: 'amatoria', origen: 'Latín', glosa: '«relativa al amor»' },
    ],
    sugerencia_formato: 'Manual irónico + nota de destierro en Tomis',
  },
  {
    slug: 'petronio',
    obra: 'Satiricón (Satyricon)',
    periodo_lugar: 'c. 60–66 d. C., Roma',
    nota_gemini: 'Novela picaresca y paródica de la época de Nerón, esencial para rastrear la sátira de costumbres y la ambigüedad sexual antigua.',
    sugerencia_formato: 'Sátira de costumbres y ambigüedad sexual',
  },
  {
    slug: 'marcial',
    obra: 'Epigramas',
    periodo_lugar: 'c. 86–103 d. C., Roma',
    nota_gemini: 'Piezas brevísimas de ingenio procaz y realismo urbano; formato ideal para cápsulas cortas.',
    sugerencia_formato: 'Ideal para cápsulas cortas',
  },
  {
    slug: 'luciano-de-samosata',
    obra: 'Diálogos de las cortesanas (Hetairikoì diálogoi)',
    periodo_lugar: 'c. 160 d. C., Grecia romana',
    nota_gemini: 'Quince diálogos breves en torno a las hetairai (cortesanas cultas); funcionan muy bien en formato de lectura dramatizada.',
    etimologias: [
      { term: 'hetairai', origen: 'Griego', glosa: 'cortesanas cultas' },
    ],
    sugerencia_formato: 'Ideal para lectura dramatizada',
  },
  {
    slug: 'apuleyo',
    obra: 'El asno de oro (Metamorphoses)',
    periodo_lugar: 'c. 170 d. C., África romana',
    nota_gemini: 'Combina fábula milesia, sensualidad explícita (como el episodio de Fotis) y misticismo isíaco.',
    sugerencia_formato: 'Fábula milesia + misticismo isíaco',
  },
  {
    slug: 'longo-de-lesbos',
    obra: 'Dafnis y Cloe (Daphnis et Chloé)',
    periodo_lugar: 'siglo II d. C., Lesbos',
    nota_gemini: 'Novela pastoral sobre el despertar sexual; puente directo hacia el erotismo helenizante moderno.',
    sugerencia_formato: 'Puente al erotismo helenizante moderno',
  },
  {
    slug: 'vatsyayana',
    obra: 'Kama Sutra',
    periodo_lugar: 'siglos II–IV d. C., India',
    nota_gemini: 'Del sánscrito kāma («deseo, placer sensorial») y sūtra («hilo, aforismo»). La célebre traducción inglesa de Richard Burton (1883) está libre en Gutenberg y conecta en el grafo la tratadística oriental con el círculo secreto victoriano que la editó.',
    etimologias: [
      { term: 'kāma', origen: 'Sánscrito', glosa: '«deseo, placer sensorial»' },
      { term: 'sūtra', origen: 'Sánscrito', glosa: '«hilo, aforismo»' },
    ],
    sugerencia_formato: 'Traducción Burton (1883) libre en Proyecto Gutenberg',
  },
];

function sqlVal(v) {
  if (v === null || v === undefined) return 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}

const slugsSql = CANON_ITEMS.map((x) => sqlVal(x.slug)).join(',');
const outRaw = execFileSync(
  process.execPath,
  [
    WRANGLER_BIN,
    'd1', 'execute', 'tgp-bento-graph', '--remote', '--json',
    '--command', `SELECT slug, enriched_data FROM bento_nodes WHERE slug IN (${slugsSql});`
  ],
  { cwd: ROOT_DIR, encoding: 'utf8' }
);

const parsed = JSON.parse(outRaw);
const rows = parsed?.[0]?.results || [];
const bySlug = new Map(rows.map((r) => [r.slug, r.enriched_data]));

const sqlLines = [];
for (const item of CANON_ITEMS) {
  if (!bySlug.has(item.slug)) {
    console.warn(`⚠️ No encontrado en D1: ${item.slug}`);
    continue;
  }
  let current = {};
  try {
    current = bySlug.get(item.slug) ? JSON.parse(bySlug.get(item.slug)) : {};
  } catch {
    current = {};
  }
  const merged = {
    ...current,
    obra_referencia: item.obra,
    periodo_lugar_canon: item.periodo_lugar,
    nota_curatorial_gemini: item.nota_gemini,
    sugerencia_formato: item.sugerencia_formato,
    coleccion_hemeroteca: 'Nocturne Salon',
    ...(item.etimologias ? { etimologias_gemini: item.etimologias } : {}),
  };
  sqlLines.push(
    `UPDATE bento_nodes SET enriched_data = ${sqlVal(JSON.stringify(merged))}, enriched_at = datetime('now'), actualizado_en = datetime('now') WHERE slug = ${sqlVal(item.slug)};`
  );
}

const sqlDir = path.join(ROOT_DIR, 'scratch');
fs.mkdirSync(sqlDir, { recursive: true });
const sqlFile = path.join(sqlDir, 'merge-nocturne-canon.sql');
fs.writeFileSync(sqlFile, sqlLines.join('\n') + '\n', 'utf8');

console.log(`📝 Actualizando metadata en ${sqlLines.length} nodos D1...`);
execFileSync(
  process.execPath,
  [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', `--file=${sqlFile}`],
  { cwd: ROOT_DIR, stdio: 'inherit' }
);
console.log('✅ Metadata fusionada en tgp-bento-graph sin pérdida de datos previos.');
