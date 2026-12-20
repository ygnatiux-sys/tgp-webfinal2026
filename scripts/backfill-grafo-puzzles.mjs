/**
 * scripts/backfill-grafo-puzzles.mjs
 * Relleno determinista y auditado (Fase 1) para evolucionar bento_nodes y bento_edges:
 *  - Modo por defecto: --dry-run (100 % SOLO LECTURA, cero escrituras en D1).
 *  - Calcula `slug` limpio sin prefijo /entidad/ y sin tocar `id`.
 *  - Asigna `subtipo_entidad` coherente con el mapeo unificado (periodo -> acontecimiento).
 *  - Clasifica las 49 aristas actuales en su `sub_arista` (6x12), marca `estado_revision = 'aprobado'`,
 *    separa caso por caso "Influyó en", "Sistematizó a" y "Desarrolló el concepto" en DERIVA_DE,
 *    invierte source_id <-> target_id hacia Posterior -> Origen y reescribe relation_label para evitar anacronismos.
 *  - Verifica 0 colisiones en los 3 índices UNIQUE de Paso B.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const args = new Set(process.argv.slice(2));
const isApply = args.has('--apply');
const snapshotArg = process.argv.find((a) => a.startsWith('--snapshot='))?.split('=')[1];

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function slugify(label) {
  return String(label || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, (m) => ' ' + m.slice(1, -1) + ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Mapa curado de reescritura de relation_label al girar DERIVA_DE a Posterior (source) -> Origen (target)
const REWRITTEN_DERIVA_LABELS = {
  'edge-bruno-campanella': 'Deriva de la cosmología heliocéntrica y reforma hermética de Giordano Bruno',
  'edge-campanella-kircher': 'Retoma y sistematiza el modelo de saber enciclopédico y solar de Tommaso Campanella',
  'edge-geo-mvupn2m9-0': 'Hereda el modelo arquitectónico y astronómico de Kukulkán desde Chichén Itzá',
  'edge-geo-mvupn3aa-6': 'Continúa la tradición de marcadores solares equinocciales y calendáricos de Dzibilchaltún',
  'edge-gerardo-scot-filiacion': 'Recibe el corpus de traducciones arabo-latinas toledanas de Gerardo de Cremona',
  'edge-inbox-al-maqrizi-athanasius-kircher': 'Retoma las crónicas árabes de Surid e Idris/Hermes transmitidas por al-Maqrizi',
  'edge-inbox-annio-de-viterbo-gregorio-garcia': 'Adopta el molde genealógico noájida del Pseudo-Beroso de Annio de Viterbo',
  'edge-inbox-athanasius-kircher-antoine-court-de-geb': 'Deriva del Egipto hermético kircheriano hacia el alegorismo ilustrado de Le Monde primitif',
  'edge-inbox-athanasius-kircher-joseph-francois-lafi': 'Aplica el método comparativo jesuita de símbolos y ritos formulado por Athanasius Kircher',
  'edge-inbox-brasseur-de-bourbour-ignatius-donnelly': 'Toma la evidencia maya y mesoamericana de Brasseur de Bourbourg como sostén del puente atlante',
  'edge-inbox-charles-francois-dup-godfrey-higgins': 'Adopta el ciclo precesional y la mitología astral comparada de Charles-François Dupuis',
  'edge-inbox-godfrey-higgins-helena-blavatsky': 'Sistematiza en Isis Unveiled (1877) la matriz ocultista e histórica de Anacalypsis (Higgins, 1836)',
  'edge-inbox-gonzalo-fernandez-de-gregorio-garcia': 'Recoge la hipótesis de las Hespérides y la Atlántida indiana de Gonzalo Fernández de Oviedo',
  'edge-inbox-gregorio-garcia-athanasius-kircher': 'Retoma el catálogo de hipótesis sobre dispersión posdiluviana de Gregorio García',
  'edge-inbox-jean-sylvain-bailly-charles-francois-dup': 'Deriva de la tesis del pueblo astrónomo prehistórico de Bailly hacia el origen astral de los cultos',
  'edge-inbox-jose-de-acosta-francisco-javier-cla': 'Continúa la tradición jesuita crítica y la defensa del desarrollo endógeno americano de José de Acosta',
  'edge-inbox-lord-kingsborough-brasseur-de-bourbour': 'Parte de la compilación de códices mesoamericanos y difusionismo de Lord Kingsborough',
  'edge-inbox-menasseh-ben-israel-lord-kingsborough': 'Retoma la línea mesiánica de las Diez Tribus Perdidas en América de Menasseh ben Israel',
  'edge-inbox-olof-rudbeck-jean-sylvain-bailly': 'Reformula la hipótesis hiperbórea / septentrional de la Atlántida planteada por Olof Rudbeck',
  'edge-inbox-william-jones-friedrich-schlegel': 'Deriva de la hipótesis indoeuropea de William Jones hacia el Urvolk indio del Romanticismo',
  'edge-inbox-william-jones-godfrey-higgins': 'Incorpora la epigrafía y filología comparada de la Asiatic Society de William Jones',
  'edge-kircher-newton': 'Recibe influencia en estudios de óptica y cronología antigua de Athanasius Kircher',
  'edge-scot-alfonso-influyo': 'Articula su programa astronómico sobre la transmisión astrológica y averroísta de Michael Scot'
};

function classifyEdge(e) {
  const leg = String(e.legacy_relation_type || '').trim();
  const rt = String(e.relation_type || '').trim();

  if (rt === 'DERIVA_DE') {
    let alreadyV2 = false;
    try {
      const meta = e.metadata_json ? JSON.parse(e.metadata_json) : {};
      alreadyV2 = Boolean(meta?.deriva_direction_v2);
    } catch {
      alreadyV2 = false;
    }
    const sub = leg === 'Desarrolló el concepto' ? 'autoria_o_fuente' : 'genealogia_o_influencia';
    return {
      sub_arista: sub,
      nivel_certeza: 'verificado',
      invert: !alreadyV2, // Las 23 filas reales en D1 fueron cargadas como Precursor -> Receptor
      inversionGroup: leg || 'DERIVA_DE',
      newLabel: REWRITTEN_DERIVA_LABELS[e.id] || (alreadyV2 ? e.relation_label : `Deriva de: ${e.relation_label}`)
    };
  }

  if (rt === 'SITUADO_EN') {
    const isMarco = /peregrinaci|eje mercantil|correspondencia/i.test(`${leg} ${e.relation_label}`);
    return {
      sub_arista: isMarco ? 'marco_espacio_tiempo' : 'pertenece_a',
      nivel_certeza: 'verificado',
      invert: false
    };
  }

  if (rt === 'DESMONTA_A') {
    const isRefuta = /refut/i.test(leg);
    return {
      sub_arista: isRefuta ? 'refuta_o_corrige' : 'rompe_o_polemiza',
      nivel_certeza: 'verificado',
      invert: false
    };
  }

  if (rt === 'MUTA_EN') {
    const isCruceIa = /trasbordo/i.test(leg);
    return {
      sub_arista: isCruceIa ? 'metamorfosis_soporte' : 'reemplaza_o_retoma',
      nivel_certeza: isCruceIa ? 'interpretacion' : 'verificado',
      invert: false
    };
  }

  if (rt === 'RESUENA_CON') {
    const isTecnica = /tecnica|metod/i.test(e.relation_label || '');
    return {
      sub_arista: isTecnica ? 'tecnica_convergente' : 'paralelo_mitico_simbolico',
      nivel_certeza: 'interpretacion',
      invert: false
    };
  }

  return {
    sub_arista: 'simboliza',
    nivel_certeza: 'interpretacion',
    invert: false
  };
}

function loadReadOnlyData() {
  if (snapshotArg && fs.existsSync(snapshotArg)) {
    const buf = fs.readFileSync(snapshotArg);
    const txt = buf[0] === 0xff || buf[0] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8');
    const parsed = JSON.parse(txt.slice(txt.indexOf('[')));
    return { nodes: parsed[0].results, edges: parsed[1].results };
  }
  const cmd =
    'npx wrangler d1 execute tgp-bento-graph --remote --json --command "SELECT id, label, type, wikidata_qid, year_start, year_end, status FROM bento_nodes ORDER BY id; SELECT id, source_id, target_id, layer, relation_type, legacy_relation_type, relation_label, book_or_source_title, evidence_note, metadata_json FROM bento_edges ORDER BY relation_type, id;"';
  const out = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const parsed = JSON.parse(out.slice(out.indexOf('[')));
  return { nodes: parsed[0].results, edges: parsed[1].results };
}

const { nodes, edges } = loadReadOnlyData();
const nodeById = new Map(nodes.map((n) => [n.id, n]));

// 1. Calcular slugs y verificar unicidad
const usedSlugs = new Map();
const usedQids = new Map();
const slugCollisions = [];
const qidCollisions = [];

const plannedNodes = nodes.map((n) => {
  let base = slugify(n.label);
  let slug = base;
  let seq = 2;
  while (usedSlugs.has(slug)) {
    slugCollisions.push({ id: n.id, base });
    slug = `${base}-${seq++}`;
  }
  usedSlugs.set(slug, n.id);

  const qid = n.wikidata_qid && String(n.wikidata_qid).trim() !== '' ? String(n.wikidata_qid).trim() : null;
  if (qid) {
    if (usedQids.has(qid)) qidCollisions.push({ qid, a: usedQids.get(qid), b: n.id });
    usedQids.set(qid, n.id);
  }

  // En los 42 actuales: los 35 'autor' son personas; los 7 'acontecimiento' son ciudades/sitios mayas (node-geo-*),
  // pero recordemos que en bento_nodes.type se conserva intacto ('autor' | 'acontecimiento') y subtipo_entidad
  // guarda la categoría fina ('persona' vs 'lugar').
  const subtipo = n.type === 'autor' ? 'persona' : n.id.startsWith('node-geo-') ? 'lugar' : 'hecho';
  return { id: n.id, label: n.label, type: n.type, subtipo_entidad: subtipo, slug, wikidata_qid: qid };
});

// 2. Clasificar las 49 aristas y verificar idx_vinculos_dedup
const dedupSet = new Map();
const edgeCollisions = [];

const plannedEdges = edges.map((e) => {
  const plan = classifyEdge(e);
  const finalSource = plan.invert ? e.target_id : e.source_id;
  const finalTarget = plan.invert ? e.source_id : e.target_id;
  const finalLabel = plan.invert ? plan.newLabel : e.relation_label;
  const dedupKey = `${finalSource}|${e.relation_type}|${plan.sub_arista || ''}|${finalTarget}|${plan.nivel_certeza}`;

  if (dedupSet.has(dedupKey)) {
    edgeCollisions.push({ key: dedupKey, first: dedupSet.get(dedupKey), second: e.id });
  }
  dedupSet.set(dedupKey, e.id);

  return {
    id: e.id,
    source_id: finalSource,
    target_id: finalTarget,
    relation_type: e.relation_type,
    legacy_relation_type: e.legacy_relation_type,
    sub_arista: plan.sub_arista,
    nivel_certeza: plan.nivel_certeza,
    estado_revision: 'aprobado',
    inverted: plan.invert,
    oldPair: `${nodeById.get(e.source_id)?.label} -> ${nodeById.get(e.target_id)?.label}`,
    newPair: `${nodeById.get(finalSource)?.label} -> ${nodeById.get(finalTarget)?.label}`,
    oldLabel: e.relation_label,
    newLabel: finalLabel
  };
});

if (isApply) {
  if (qidCollisions.length > 0 || edgeCollisions.length > 0) {
    console.error('ABORTADO: Hay colisiones detectadas antes de aplicar.', { qidCollisions, edgeCollisions });
    process.exit(1);
  }
  const stmts = [
    '-- Backfill Fase 1 generado por scripts/backfill-grafo-puzzles.mjs --apply',
    ...plannedNodes.map(
      (n) =>
        `UPDATE bento_nodes SET slug = ${sqlStr(n.slug)}, subtipo_entidad = ${sqlStr(n.subtipo_entidad)}, actualizado_en = datetime('now') WHERE id = ${sqlStr(n.id)};`
    ),
    ...plannedEdges.map((e) => {
      if (e.inverted) {
        return `UPDATE bento_edges SET source_id = ${sqlStr(e.source_id)}, target_id = ${sqlStr(e.target_id)}, relation_label = ${sqlStr(e.newLabel)}, sub_arista = ${sqlStr(e.sub_arista)}, nivel_certeza = ${sqlStr(e.nivel_certeza)}, estado_revision = 'aprobado', metadata_json = json_set(CASE WHEN json_valid(metadata_json) THEN metadata_json ELSE '{}' END, '$.deriva_direction_v2', json('true')) WHERE id = ${sqlStr(e.id)};`;
      }
      return `UPDATE bento_edges SET sub_arista = ${sqlStr(e.sub_arista)}, nivel_certeza = ${sqlStr(e.nivel_certeza)}, estado_revision = 'aprobado' WHERE id = ${sqlStr(e.id)};`;
    })
  ];

  const outFile = path.resolve('scratch/backfill_apply.sql');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, stmts.join('\n') + '\n', 'utf8');
  console.log(`SQL de backfill generado en ${outFile} (${stmts.length - 1} sentencias). Ejecutando en D1 remoto...`);
  execSync(`npx wrangler d1 execute tgp-bento-graph --remote --yes --file "${outFile}"`, { stdio: 'inherit' });
  console.log('BACKFILL APLICADO CON EXITO EN tgp-bento-graph.');
} else {
  console.log(JSON.stringify({
    mode: 'DRY-RUN (0 escrituras en D1)',
    totals: {
      nodes: plannedNodes.length,
      edges: plannedEdges.length,
      inverted_deriva_de: plannedEdges.filter((e) => e.inverted).length
    },
    collisions: {
      slug_collisions_resolved: slugCollisions.length,
      wikidata_qid_duplicates: qidCollisions.length,
      idx_vinculos_dedup_collisions: edgeCollisions.length
    },
    plannedNodes,
    plannedEdges
  }, null, 2));
}
