#!/usr/bin/env node
/**
 * scripts/ingest-grafo-batch.mjs
 * Ingesta directa por backend hacia Cloudflare D1 (tgp-bento-graph) en una sola transacción SQL.
 * Resuelve cuellos de botella de la botonera web para lotes grandes (50-200+ nodos/aristas).
 *
 * Uso:
 *   node scripts/ingest-grafo-batch.mjs --file=ruta/lote.json --dry-run
 *   node scripts/ingest-grafo-batch.mjs --file=ruta/lote.json --apply
 *   node scripts/ingest-grafo-batch.mjs --file=ruta/lote.json --apply --approve
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const WRANGLER_BIN = path.join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

const VALID_TYPES = new Set(['autor', 'obra', 'concepto', 'acontecimiento']);
const VALID_SUBTIPOS = new Set([
  'persona', 'obra', 'lugar', 'hecho', 'institucion', 'concepto_simbolo', 'periodo'
]);
const SUBTIPO_ALIAS_MAP = {
  sistema_conceptual: 'concepto_simbolo',
  dispositivo_tecnico: 'concepto_simbolo',
  metodo: 'concepto_simbolo',
  teoria: 'concepto_simbolo',
  archivo: 'institucion',
};
const SUBTIPO_TO_TYPE = {
  persona: 'autor',
  obra: 'obra',
  hecho: 'acontecimiento',
  periodo: 'acontecimiento',
  lugar: 'concepto',
  institucion: 'concepto',
  concepto_simbolo: 'concepto',
};
const VALID_DOMINIOS = new Set([
  'mundo-antiguo-y-profundo',
  'sistemas-de-sentido-y-creencia',
  'poder-archivo-y-epistemologia',
  'artes-musica-y-sensibilidad',
  'ciencia-tecnica-y-soportes',
  'anomalias-y-fronteras',
]);
const VALID_CAPAS = new Set(['archivo_historico', 'canon_tgp']);
const VALID_ESTATUTOS = new Set([
  'consenso_documentado',
  'hipotesis_en_disputa',
  'refutado_con_archivo',
  'anomalia_abierta',
]);
const VALID_SOPORTES = new Set([
  'pieza_de_museo',
  'texto_primario',
  'registro_sonoro_visual',
  'sitio_arqueologico',
  'tradicion_oral',
]);
const MAESTRO_TO_SUB = {
  SITUADO_EN: ['marco_espacio_tiempo', 'pertenece_a'],
  DERIVA_DE: ['autoria_o_fuente', 'genealogia_o_influencia'],
  DESMONTA_A: ['refuta_o_corrige', 'rompe_o_polemiza'],
  MUTA_EN: ['metamorfosis_soporte', 'reemplaza_o_retoma'],
  RESUENA_CON: ['paralelo_mitico_simbolico', 'tecnica_convergente'],
  ENCARNA_HIPOTESIS: ['simboliza', 'sintoma_de'],
};

function parseArgs(argv) {
  const opts = {
    file: null,
    puzzle: null,
    apply: false,
    approve: false,
    strict: false,
    local: false,
    createRoom: false,
    publish: false,
  };
  for (const a of argv) {
    if (a.startsWith('--file=')) opts.file = a.slice('--file='.length).trim();
    else if (a.startsWith('--puzzle=')) opts.puzzle = a.slice('--puzzle='.length).trim().toLowerCase();
    else if (a === '--apply') opts.apply = true;
    else if (a === '--dry-run') opts.apply = false;
    else if (a === '--approve') opts.approve = true;
    else if (a === '--strict') opts.strict = true;
    else if (a === '--local') opts.local = true;
    else if (a === '--create-room') opts.createRoom = true;
    else if (a === '--publish') opts.publish = true;
  }
  return opts;
}

const JSONLD_REL_MAP = {
  DESMONTA_A: { relation_type: 'DESMONTA_A', sub_arista: 'refuta_o_corrige' },
  CONDENA_A: { relation_type: 'DESMONTA_A', sub_arista: 'rompe_o_polemiza', matiz_tecnico: 'CONDENA_A' },
  REVISA_A: { relation_type: 'DESMONTA_A', sub_arista: 'refuta_o_corrige', matiz_tecnico: 'REVISA_A' },
  SISTEMATIZA_A: { relation_type: 'DERIVA_DE', sub_arista: 'genealogia_o_influencia', matiz_tecnico: 'SISTEMATIZA_A' },
  DERIVA_DE: { relation_type: 'DERIVA_DE', sub_arista: 'genealogia_o_influencia' },
  SITUADO_EN: { relation_type: 'SITUADO_EN', sub_arista: 'marco_espacio_tiempo' },
  MUTA_EN: { relation_type: 'MUTA_EN', sub_arista: 'reemplaza_o_retoma' },
  RESUENA_CON: { relation_type: 'RESUENA_CON', sub_arista: 'tecnica_convergente' },
  ENCARNA_HIPOTESIS: { relation_type: 'ENCARNA_HIPOTESIS', sub_arista: 'simboliza' },
};

function stripLdPrefix(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  const idx = s.lastIndexOf('/');
  return idx >= 0 ? s.slice(idx + 1) : s.replace(/^tgp:/i, '');
}

function parsePeriodo(rawPeriodo) {
  const s = String(rawPeriodo || '').trim();
  if (!s) return { epoch: null, year_start: null, year_end: null };
  const rangeMatch = s.match(/^(-?\d{1,4})\s*[-–—]\s*(-?\d{1,4})$/);
  if (rangeMatch) {
    return {
      epoch: s,
      year_start: Number(rangeMatch[1]),
      year_end: Number(rangeMatch[2]),
    };
  }
  const singleMatch = s.match(/^(-?\d{1,4})$/);
  if (singleMatch) {
    return {
      epoch: s,
      year_start: Number(singleMatch[1]),
      year_end: null,
    };
  }
  return { epoch: s, year_start: null, year_end: null };
}

function normalizeJsonLdPayload(raw) {
  const isSpanishDialect =
    raw && (Array.isArray(raw.nodos) || Array.isArray(raw.aristas) || Boolean(raw.sala_puzzle));
  if (!raw || (!Array.isArray(raw['@graph']) && !raw['@context'] && !raw.room && !isSpanishDialect)) {
    return raw;
  }
  const roomObj = raw.room || raw.puzzle_meta || null;
  const roomSlug = slugify(
    raw.puzzle_slug || raw.sala_puzzle || stripLdPrefix(roomObj?.id || roomObj?.slug || '')
  );
  const rootDominio = VALID_DOMINIOS.has(String(raw.dominio || '').trim())
    ? String(raw.dominio).trim()
    : null;
  const rootCapa = VALID_CAPAS.has(String(raw.capa_editorial || '').trim())
    ? String(raw.capa_editorial).trim()
    : 'archivo_historico';

  const rawNodes = Array.isArray(raw.nodes)
    ? raw.nodes
    : Array.isArray(raw.nodos)
      ? raw.nodos
      : Array.isArray(raw['@graph'])
        ? raw['@graph']
        : [];
  const rawEdges = Array.isArray(raw.edges)
    ? raw.edges
    : Array.isArray(raw.aristas)
      ? raw.aristas
      : [];

  const nodes = rawNodes.map((n) => {
    const label = String(n.label || n.etiqueta || '').trim();
    const rawSub = String(n.subtipo_entidad || '').trim().toLowerCase();
    const aliasedSub = SUBTIPO_ALIAS_MAP[rawSub];
    let mappedSub = VALID_SUBTIPOS.has(rawSub)
      ? rawSub
      : aliasedSub || 'concepto_simbolo';
    const ldType = String(n.type || n['@type'] || '').toLowerCase();
    let mappedType = VALID_TYPES.has(ldType)
      ? ldType
      : SUBTIPO_TO_TYPE[mappedSub] || 'concepto';

    if (ldType.includes('work') || ldType.includes('obra')) {
      mappedType = 'obra';
      mappedSub = 'obra';
    } else if (ldType.includes('place') || ldType.includes('lugar')) {
      mappedType = 'concepto';
      mappedSub = 'lugar';
    } else if (ldType.includes('event') || ldType.includes('hecho')) {
      mappedType = 'acontecimiento';
      mappedSub = 'hecho';
    } else if (ldType.includes('concept') || ldType.includes('instit')) {
      mappedType = 'concepto';
      mappedSub = ldType.includes('instit') ? 'institucion' : 'concepto_simbolo';
    }

    const parsedPer = parsePeriodo(n.periodo);
    const yearStart = Number.isFinite(n.year_start)
      ? n.year_start
      : Number.isFinite(n.yearStart)
        ? n.yearStart
        : parsedPer.year_start;
    const yearEnd = Number.isFinite(n.year_end)
      ? n.year_end
      : Number.isFinite(n.yearEnd)
        ? n.yearEnd
        : parsedPer.year_end;

    const metaObj =
      n.metadata_json && typeof n.metadata_json === 'object'
        ? { ...n.metadata_json }
        : typeof n.metadata_json === 'string' && n.metadata_json.trim()
          ? (() => { try { return JSON.parse(n.metadata_json); } catch { return {}; } })()
          : {};
    if (aliasedSub) {
      metaObj.subtipo_fino = rawSub;
    }

    const dominio = VALID_DOMINIOS.has(String(n.dominio || '').trim())
      ? String(n.dominio).trim()
      : rootDominio;
    const capaEditorial = VALID_CAPAS.has(String(n.capa_editorial || '').trim())
      ? String(n.capa_editorial).trim()
      : rootCapa;
    const estatuto = VALID_ESTATUTOS.has(String(n.estatuto_epistemico || '').trim())
      ? String(n.estatuto_epistemico).trim()
      : 'consenso_documentado';
    const soporte = VALID_SOPORTES.has(String(n.soporte_evidencia || '').trim())
      ? String(n.soporte_evidencia).trim()
      : null;

    return {
      ...n,
      slug: slugify(n.slug || stripLdPrefix(n.id || n['@id']) || label),
      label,
      type: mappedType,
      subtipo_entidad: mappedSub,
      epoch: n.epoch || n.century || parsedPer.epoch || null,
      year_start: yearStart,
      year_end: yearEnd,
      summary: n.summary || n.resumen || null,
      dominio,
      capa_editorial: capaEditorial,
      estatuto_epistemico: estatuto,
      soporte_evidencia: soporte,
      metadata_json: metaObj,
    };
  });

  const edges = rawEdges.map((e) => {
    const rawRel = String(e.relation_type || e.conector_maestro || e.relation || '').trim().toUpperCase();
    const mapped = JSONLD_REL_MAP[rawRel] || { relation_type: rawRel, sub_arista: e.sub_arista || '' };
    const srcRaw = e.source_ref || e.origen || e.source || '';
    const tgtRaw = e.target_ref || e.destino || e.target || '';
    const rawLayer = String(e.layer || e.capa || '').trim().toLowerCase();
    return {
      ...e,
      source_ref: slugify(stripLdPrefix(srcRaw)),
      target_ref: slugify(stripLdPrefix(tgtRaw)),
      relation_type: mapped.relation_type,
      sub_arista: e.sub_arista || mapped.sub_arista,
      layer: rawLayer === 'analogica' || rawLayer === 'analitica' ? rawLayer : undefined,
      relation_label: e.relation_label || e.relationLabel || rawRel,
      matiz_tecnico: e.matiz_tecnico || mapped.matiz_tecnico || null,
      fuente: e.fuente || e.book_or_source_title || e.citation || '',
      nota_breve: e.nota_breve || e.evidence_note || e.citation || null,
    };
  });

  return {
    ...raw,
    puzzle_slug: roomSlug || raw.puzzle_slug,
    dominio: rootDominio,
    capa_editorial: rootCapa,
    room: roomObj
      ? {
          slug: roomSlug,
          titulo: roomObj.titulo || roomObj.label || roomSlug,
          descripcion: roomObj.descripcion || roomObj.description || roomObj.summary || '',
          categoria_hub: roomObj.categoria_hub || roomObj.eje || 'Historia de las Ideas',
          dominio: VALID_DOMINIOS.has(String(roomObj.dominio || '').trim())
            ? String(roomObj.dominio).trim()
            : rootDominio,
        }
      : null,
    nodes,
    edges,
  };
}

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sqlVal(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.file) {
    console.error('Uso: node scripts/ingest-grafo-batch.mjs --file=<ruta.json> [--apply] [--approve] [--strict] [--local]');
    process.exit(1);
  }

  const absFile = path.resolve(opts.file);
  if (!fs.existsSync(absFile)) {
    console.error(`No existe el archivo: ${absFile}`);
    process.exit(1);
  }

  const rawInput = JSON.parse(fs.readFileSync(absFile, 'utf8'));
  const raw = normalizeJsonLdPayload(rawInput);
  const puzzleSlug = (opts.puzzle || String(raw.puzzle_slug || '')).trim().toLowerCase();
  if (!puzzleSlug || !/^[a-z0-9-]+$/.test(puzzleSlug)) {
    console.error(`puzzle_slug inválido: '${puzzleSlug}'`);
    process.exit(1);
  }

  const nodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  const edges = Array.isArray(raw.edges) ? raw.edges : [];
  const warnings = [];
  const skipped = [];

  const validNodes = [];
  const refToSlug = new Map();

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] || {};
    const label = String(n.label || '').trim();
    const type = String(n.type || 'concepto').trim();
    const subtipo = String(n.subtipo_entidad || 'concepto_simbolo').trim();
    const qid = n.wikidata_qid ? String(n.wikidata_qid).trim().toUpperCase() : null;
    const slug = slugify(n.slug || label);

    if (!label || !slug) {
      skipped.push(`Nodo[${i}]: falta label o slug`);
      continue;
    }
    if (!VALID_TYPES.has(type)) {
      skipped.push(`Nodo[${i}] (${label}): type inválido '${type}'`);
      continue;
    }
    if (!VALID_SUBTIPOS.has(subtipo)) {
      skipped.push(`Nodo[${i}] (${label}): subtipo_entidad inválido '${subtipo}'`);
      continue;
    }
    if (qid && !/^Q[0-9]+$/.test(qid)) {
      warnings.push(`Nodo[${i}] (${label}): wikidata_qid '${qid}' ignorado por formato inválido`);
    }

    const cleanQid = qid && /^Q[0-9]+$/.test(qid) ? qid : null;
    validNodes.push({ ...n, label, slug, type, subtipo, qid: cleanQid });
    refToSlug.set(slug, slug);
    if (cleanQid) refToSlug.set(cleanQid, slug);
  }

  const validEdges = [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i] || {};
    const rel = String(e.relation_type || '').trim();
    const validSubs = MAESTRO_TO_SUB[rel];
    if (!validSubs) {
      skipped.push(`Arista[${i}]: relation_type inválido '${rel}'`);
      continue;
    }
    let sub = String(e.sub_arista || '').trim();
    if (!validSubs.includes(sub)) {
      if (opts.strict) {
        skipped.push(`Arista[${i}]: sub_arista '${sub}' inválida para '${rel}'`);
        continue;
      }
      warnings.push(`Arista[${i}]: sub_arista '${sub || 'vacía'}' normalizada a '${validSubs[0]}'`);
      sub = validSubs[0];
    }

    const fuente = String(e.fuente || e.book_or_source_title || '').trim();
    if (!fuente) {
      skipped.push(`Arista[${i}]: falta fuente`);
      continue;
    }
    if (fuente.includes('[CITAR FUENTE]')) {
      warnings.push(`Arista[${i}]: fuente contiene marcador [CITAR FUENTE]`);
    }

    const relLabel = String(e.relation_label || '').trim();
    if (!relLabel) {
      skipped.push(`Arista[${i}]: falta relation_label`);
      continue;
    }

    const srcRef = String(e.source_ref || e.source_qid || e.source_slug || e.source_id || '').trim();
    const tgtRef = String(e.target_ref || e.target_qid || e.target_slug || e.target_id || '').trim();
    if (!srcRef || !tgtRef) {
      skipped.push(`Arista[${i}]: falta source_ref o target_ref`);
      continue;
    }

    const certeza = ['verificado', 'interpretacion', 'hipotesis_alternativa'].includes(e.nivel_certeza)
      ? e.nivel_certeza
      : 'verificado';
    const layer =
      e.layer === 'analogica' || e.layer === 'analitica'
        ? e.layer
        : ['RESUENA_CON', 'MUTA_EN', 'ENCARNA_HIPOTESIS'].includes(rel)
          ? 'analogica'
          : 'analitica';

    validEdges.push({
      ...e,
      rel,
      sub,
      fuente,
      relLabel,
      srcRef,
      tgtRef,
      certeza,
      layer,
    });
  }

  console.log(`\n📦 Ingesta Backend D1 -> puzzle='${puzzleSlug}' (${opts.apply ? 'APPLY' : 'DRY-RUN'})`);
  console.log(`   Nodos válidos : ${validNodes.length}/${nodes.length}`);
  console.log(`   Aristas válidas: ${validEdges.length}/${edges.length}`);
  console.log(`   Estado destino : ${opts.approve ? 'grounded / aprobado' : 'auto_soma_pending / pendiente (Aduana)'}`);
  if (warnings.length) {
    console.log(`   ⚠️  Avisos (${warnings.length}):`);
    for (const w of warnings.slice(0, 10)) console.log(`      - ${w}`);
  }
  if (skipped.length) {
    console.log(`   ⛔ Omitidos (${skipped.length}):`);
    for (const s of skipped.slice(0, 10)) console.log(`      - ${s}`);
  }

  if (opts.strict && skipped.length > 0) {
    console.error('\n❌ Modo --strict activado y hay elementos inválidos. Abortando.');
    process.exit(1);
  }

  const nodeStatus = opts.approve ? 'grounded' : 'auto_soma_pending';
  const edgeStatus = opts.approve ? 'aprobado' : 'pendiente';
  const sqlLines = [];

  // Auto-registro de sala nueva (estado 'publicado' si --publish, sino 'borrador')
  const roomMeta = raw.room || raw.puzzle_meta || null;
  const roomDominio = VALID_DOMINIOS.has(String(roomMeta?.dominio || raw.dominio || '').trim())
    ? String(roomMeta?.dominio || raw.dominio).trim()
    : null;
  const roomEstado = opts.publish ? 'publicado' : 'borrador';
  if (roomMeta || opts.createRoom || opts.publish) {
    const roomTitle = String(roomMeta?.titulo || roomMeta?.label || puzzleSlug.replace(/-/g, ' ')).trim();
    const roomDesc = String(roomMeta?.descripcion || roomMeta?.description || '').trim();
    const roomCat = String(roomMeta?.categoria_hub || 'Historia de las Ideas').trim();
    sqlLines.push(
      `INSERT INTO bento_puzzles_registry (slug, titulo, descripcion, categoria_hub, dominio, estado) ` +
      `VALUES (${sqlVal(puzzleSlug)}, ${sqlVal(roomTitle)}, ${sqlVal(roomDesc)}, ${sqlVal(roomCat)}, ${sqlVal(roomDominio)}, ${sqlVal(roomEstado)}) ` +
      `ON CONFLICT(slug) DO UPDATE SET ` +
      `dominio = COALESCE(excluded.dominio, bento_puzzles_registry.dominio), ` +
      `titulo = COALESCE(NULLIF(bento_puzzles_registry.titulo, ''), excluded.titulo), ` +
      `descripcion = COALESCE(NULLIF(bento_puzzles_registry.descripcion, ''), excluded.descripcion), ` +
      (opts.publish ? `estado = 'publicado', ` : '') +
      `updated_at = CURRENT_TIMESTAMP;`
    );
    sqlLines.push(
      `INSERT OR IGNORE INTO bento_salas (id, slug, titulo, subtitulo, descripcion_breve, destino_editorial_principal, acceso, orden) ` +
      `VALUES (${sqlVal(`sala-${puzzleSlug}`)}, ${sqlVal(puzzleSlug)}, ${sqlVal(roomTitle)}, ${sqlVal(roomCat)}, ${sqlVal(roomDesc)}, 'atlas', ${sqlVal(opts.publish ? 'publica' : 'privada')}, 20);`
    );
  }

  for (const n of validNodes) {
    const candidateId = `node-colab-${n.slug}`;
    const conflictCol = n.qid ? 'wikidata_qid' : 'slug';
    const enrichedJson = n.enriched_data && typeof n.enriched_data === 'object'
      ? JSON.stringify(n.enriched_data)
      : (typeof n.enriched_data === 'string' && n.enriched_data.trim() ? n.enriched_data.trim() : null);
    const metaJson =
      n.metadata_json && typeof n.metadata_json === 'object' && Object.keys(n.metadata_json).length > 0
        ? JSON.stringify(n.metadata_json)
        : null;
    const nodeDominio = VALID_DOMINIOS.has(String(n.dominio || '').trim())
      ? String(n.dominio).trim()
      : roomDominio;
    const nodeCapa = VALID_CAPAS.has(String(n.capa_editorial || '').trim())
      ? String(n.capa_editorial).trim()
      : 'archivo_historico';
    const nodeEstatuto = VALID_ESTATUTOS.has(String(n.estatuto_epistemico || '').trim())
      ? String(n.estatuto_epistemico).trim()
      : 'consenso_documentado';
    const nodeSoporte = VALID_SOPORTES.has(String(n.soporte_evidencia || '').trim())
      ? String(n.soporte_evidencia).trim()
      : null;

    sqlLines.push(
      `INSERT INTO bento_nodes (id, slug, label, type, subtipo_entidad, wikidata_qid, primary_image_url, r2_thumb_key, img_autor, img_licencia, summary, epoch, year_start, year_end, region, city_name, lat, lng, metadata_json, dominio, capa_editorial, estatuto_epistemico, soporte_evidencia, enriched_data, enriched_at, status, actualizado_en) ` +
      `VALUES (${sqlVal(candidateId)}, ${sqlVal(n.slug)}, ${sqlVal(n.label)}, ${sqlVal(n.type)}, ${sqlVal(n.subtipo)}, ${sqlVal(n.qid)}, ${sqlVal(n.primary_image_url || null)}, ${sqlVal(n.r2_thumb_key || null)}, ${sqlVal(n.img_autor || null)}, ${sqlVal(n.img_licencia || null)}, ${sqlVal(n.summary || null)}, ${sqlVal(n.epoch || null)}, ${sqlVal(Number.isFinite(n.year_start) ? n.year_start : null)}, ${sqlVal(Number.isFinite(n.year_end) ? n.year_end : null)}, ${sqlVal(n.region || null)}, ${sqlVal(n.city_name || null)}, ${sqlVal(Number.isFinite(n.lat) ? n.lat : null)}, ${sqlVal(Number.isFinite(n.lng) ? n.lng : null)}, ${sqlVal(metaJson || '{}')}, ${sqlVal(nodeDominio)}, ${sqlVal(nodeCapa)}, ${sqlVal(nodeEstatuto)}, ${sqlVal(nodeSoporte)}, ${sqlVal(enrichedJson)}, ${enrichedJson ? "datetime('now')" : 'NULL'}, ${sqlVal(nodeStatus)}, datetime('now')) ` +
      `ON CONFLICT(${conflictCol}) DO UPDATE SET ` +
      `label = COALESCE(NULLIF(bento_nodes.label, ''), excluded.label), ` +
      `subtipo_entidad = COALESCE(bento_nodes.subtipo_entidad, excluded.subtipo_entidad), ` +
      `summary = COALESCE(NULLIF(bento_nodes.summary, ''), excluded.summary), ` +
      `epoch = COALESCE(NULLIF(bento_nodes.epoch, ''), excluded.epoch), ` +
      `year_start = COALESCE(bento_nodes.year_start, excluded.year_start), ` +
      `year_end = COALESCE(bento_nodes.year_end, excluded.year_end), ` +
      `primary_image_url = COALESCE(NULLIF(bento_nodes.primary_image_url, ''), excluded.primary_image_url), ` +
      `r2_thumb_key = COALESCE(NULLIF(bento_nodes.r2_thumb_key, ''), excluded.r2_thumb_key), ` +
      `img_autor = COALESCE(NULLIF(bento_nodes.img_autor, ''), excluded.img_autor), ` +
      `img_licencia = COALESCE(NULLIF(bento_nodes.img_licencia, ''), excluded.img_licencia), ` +
      `metadata_json = CASE WHEN bento_nodes.metadata_json IS NULL OR bento_nodes.metadata_json = '{}' THEN excluded.metadata_json ELSE bento_nodes.metadata_json END, ` +
      `dominio = COALESCE(bento_nodes.dominio, excluded.dominio), ` +
      `capa_editorial = CASE WHEN excluded.capa_editorial = 'canon_tgp' THEN 'canon_tgp' ELSE COALESCE(bento_nodes.capa_editorial, excluded.capa_editorial) END, ` +
      `estatuto_epistemico = COALESCE(bento_nodes.estatuto_epistemico, excluded.estatuto_epistemico), ` +
      `soporte_evidencia = COALESCE(bento_nodes.soporte_evidencia, excluded.soporte_evidencia), ` +
      `enriched_data = COALESCE(excluded.enriched_data, bento_nodes.enriched_data), ` +
      `enriched_at = CASE WHEN excluded.enriched_data IS NOT NULL THEN datetime('now') ELSE bento_nodes.enriched_at END, ` +
      `actualizado_en = datetime('now')` +
      (opts.approve ? `, status = 'grounded'` : '') +
      `;`
    );
  }

  const nodeLookupExpr = (ref) => {
    const clean = String(ref).trim();
    const upper = clean.toUpperCase();
    const lower = clean.toLowerCase();
    return `(SELECT id FROM bento_nodes WHERE wikidata_qid = ${sqlVal(upper)} OR slug = ${sqlVal(lower)} OR id = ${sqlVal(clean)} LIMIT 1)`;
  };

  for (const e of validEdges) {
    const srcExpr = nodeLookupExpr(e.srcRef);
    const tgtExpr = nodeLookupExpr(e.tgtRef);
    const edgeId = (e.id || `edge-${puzzleSlug}-${slugify(e.srcRef)}-${slugify(e.sub)}-${slugify(e.tgtRef)}`).slice(0, 96);
    const note = e.nota_breve || e.evidence_note || null;

    sqlLines.push(
      `INSERT INTO bento_edges (id, source_id, target_id, layer, category, relation_type, sub_arista, relation_label, matiz_tecnico, nivel_certeza, estado_revision, anio_inicio, anio_fin, book_or_source_title, evidence_note) ` +
      `SELECT ${sqlVal(edgeId)}, ${srcExpr}, ${tgtExpr}, ${sqlVal(e.layer)}, ${sqlVal(e.layer.toUpperCase())}, ${sqlVal(e.rel)}, ${sqlVal(e.sub)}, ${sqlVal(e.relLabel)}, ${sqlVal(e.matiz_tecnico || null)}, ${sqlVal(e.certeza)}, ${sqlVal(edgeStatus)}, ${sqlVal(e.anio_inicio ? String(e.anio_inicio) : null)}, ${sqlVal(e.anio_fin ? String(e.anio_fin) : null)}, ${sqlVal(e.fuente)}, ${sqlVal(note)} ` +
      `WHERE ${srcExpr} IS NOT NULL AND ${tgtExpr} IS NOT NULL ` +
      `ON CONFLICT(source_id, relation_type, COALESCE(sub_arista, ''), target_id, nivel_certeza) DO UPDATE SET ` +
      `layer = excluded.layer, category = excluded.category, relation_label = excluded.relation_label, ` +
      `book_or_source_title = excluded.book_or_source_title, evidence_note = COALESCE(excluded.evidence_note, bento_edges.evidence_note)` +
      (opts.approve ? `, estado_revision = 'aprobado'` : '') +
      `;`
    );

    sqlLines.push(
      `INSERT OR IGNORE INTO bento_edge_puzzles (puzzle_slug, edge_id) ` +
      `SELECT ${sqlVal(puzzleSlug)}, id FROM bento_edges ` +
      `WHERE source_id = ${srcExpr} AND relation_type = ${sqlVal(e.rel)} AND COALESCE(sub_arista, '') = ${sqlVal(e.sub)} AND target_id = ${tgtExpr} AND nivel_certeza = ${sqlVal(e.certeza)} LIMIT 1;`
    );
  }

  const outDir = path.join(ROOT_DIR, 'scratch');
  fs.mkdirSync(outDir, { recursive: true });
  const sqlFile = path.join(outDir, `ingest-batch-${puzzleSlug}.sql`);
  fs.writeFileSync(sqlFile, sqlLines.join('\n') + '\n', 'utf8');
  console.log(`\n📝 SQL generado (${sqlLines.length} sentencias): ${sqlFile}`);

  if (!opts.apply) {
    console.log('ℹ️  Modo --dry-run: no se ejecutó en D1. Agregá --apply para impactar.');
    return;
  }

  const targetFlag = opts.local ? '--local' : '--remote';
  console.log(`🚀 Ejecutando en D1 (${targetFlag})...`);
  execFileSync(
    process.execPath,
    [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', targetFlag, `--file=${sqlFile}`],
    { cwd: ROOT_DIR, stdio: 'inherit' }
  );
  console.log(`\n✅ Ingesta completada en D1 (${targetFlag}) para '${puzzleSlug}'.`);
}

main();
