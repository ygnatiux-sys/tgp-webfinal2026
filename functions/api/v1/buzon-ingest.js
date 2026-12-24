/**
 * POST /api/v1/buzon-ingest
 * Buzón de ingesta para lotes grandes (JSON / Markdown) en /tgp-app/buzon-ingesta.
 * Protegido con Zero Trust (cf-access-jwt-assertion en grafo/atlas) o Bearer COLAB_INGEST_TOKEN.
 *
 * Acciones:
 *  - validate: parsea, normaliza y audita contra D1 (bento_puzzles_registry + slug/QID + 6x12 + CHECKs)
 *  - ingest:   ingesta directa en estado 'grounded' / 'aprobado' (solo si sala/facetas existen y pasa 100%)
 *  - blueprint: guarda propuesta-{sala}-{NNN}_{YYYY-MM-DD}_buzon.md en R2_PRIVATE_VAULT (tgp-private-vault)
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';

const VALID_TYPES = new Set(['autor', 'obra', 'concepto', 'acontecimiento']);
const VALID_SUBTIPOS = new Set([
  'persona', 'obra', 'lugar', 'hecho', 'institucion', 'concepto_simbolo', 'periodo'
]);
const SUBTIPO_ALIAS_MAP = {
  sistema_conceptual: 'concepto_simbolo',
  dispositivo_tecnico: 'concepto_simbolo',
  metodo: 'concepto_simbolo',
  teoria: 'concepto_simbolo',
  archivo: 'institucion'
};
const SUBTIPO_TO_TYPE = {
  persona: 'autor',
  obra: 'obra',
  hecho: 'acontecimiento',
  periodo: 'acontecimiento',
  lugar: 'concepto',
  institucion: 'concepto',
  concepto_simbolo: 'concepto'
};
const VALID_DOMINIOS = new Set([
  'mundo-antiguo-y-profundo',
  'sistemas-de-sentido-y-creencia',
  'poder-archivo-y-epistemologia',
  'artes-musica-y-sensibilidad',
  'ciencia-tecnica-y-soportes',
  'anomalias-y-fronteras'
]);
const VALID_CAPAS = new Set(['archivo_historico', 'canon_tgp']);
const VALID_ESTATUTOS = new Set([
  'consenso_documentado',
  'hipotesis_en_disputa',
  'refutado_con_archivo',
  'anomalia_abierta'
]);
const VALID_SOPORTES = new Set([
  'pieza_de_museo',
  'texto_primario',
  'registro_sonoro_visual',
  'sitio_arqueologico',
  'tradicion_oral'
]);
const MAESTRO_TO_SUB = {
  SITUADO_EN: new Set(['marco_espacio_tiempo', 'pertenece_a']),
  DERIVA_DE: new Set(['autoria_o_fuente', 'genealogia_o_influencia']),
  DESMONTA_A: new Set(['refuta_o_corrige', 'rompe_o_polemiza']),
  MUTA_EN: new Set(['metamorfosis_soporte', 'reemplaza_o_retoma']),
  RESUENA_CON: new Set(['paralelo_mitico_simbolico', 'tecnica_convergente']),
  ENCARNA_HIPOTESIS: new Set(['simboliza', 'sintoma_de'])
};
const NIVEL_CERTEZA_ALIAS = {
  verificado: 'verificado',
  consenso: 'verificado',
  consenso_documentado: 'verificado',
  documentado: 'verificado',
  interpretacion: 'interpretacion',
  'interpretación': 'interpretacion',
  analisis: 'interpretacion',
  hipotesis_alternativa: 'hipotesis_alternativa',
  hipotesis: 'hipotesis_alternativa',
  'hipótesis': 'hipotesis_alternativa',
  hipotesis_en_disputa: 'hipotesis_alternativa'
};

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractJsonFromText(rawText) {
  const txt = String(rawText || '').trim();
  if (!txt) return { ok: false, error: 'El buzón está vacío.' };

  const candidates = [];
  const fence = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) candidates.push(fence[1].trim());
  if (txt.startsWith('{') && txt.endsWith('}')) candidates.push(txt);
  const first = txt.indexOf('{');
  const last = txt.lastIndexOf('}');
  if (first >= 0 && last > first) candidates.push(txt.slice(first, last + 1));

  for (const cand of candidates) {
    try {
      const parsed = JSON.parse(cand.replace(/,\s*([}\]])/g, '$1'));
      if (parsed && typeof parsed === 'object') {
        return { ok: true, payload: parsed };
      }
    } catch {
      // probar siguiente candidato
    }
  }
  return { ok: false, error: 'No se encontró un bloque JSON válido en el texto o archivo.' };
}

function normalizeAndValidate(rawInput) {
  const raw = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const errors = [];
  const warnings = [];
  let proposesNewDomainOrFacet = false;

  const metaTitle = raw.metadata?.grafo ? slugify(raw.metadata.grafo).slice(0, 64) : '';
  const puzzleSlug = slugify(raw.puzzle_slug || raw.sala_puzzle || metaTitle || '');
  if (!puzzleSlug) {
    errors.push('Falta sala_puzzle / puzzle_slug.');
  }

  const rawRootDom = String(raw.dominio || '').trim();
  if (rawRootDom && !VALID_DOMINIOS.has(rawRootDom)) {
    proposesNewDomainOrFacet = true;
    warnings.push(`Dominio propuesto no estándar: "${rawRootDom}" (requiere Blueprint).`);
  }
  const rootDominio = VALID_DOMINIOS.has(rawRootDom) ? rawRootDom : null;

  const rawRootCapa = String(raw.capa_editorial || '').trim();
  if (rawRootCapa && !VALID_CAPAS.has(rawRootCapa)) {
    proposesNewDomainOrFacet = true;
    warnings.push(`Capa propuesta no estándar: "${rawRootCapa}" (requiere Blueprint).`);
  }
  const rootCapa = VALID_CAPAS.has(rawRootCapa) ? rawRootCapa : 'archivo_historico';

  const rawNodes = Array.isArray(raw.nodes)
    ? raw.nodes
    : Array.isArray(raw.nodos)
      ? raw.nodos
      : [];
  const rawEdges = Array.isArray(raw.edges)
    ? raw.edges
    : Array.isArray(raw.aristas)
      ? raw.aristas
      : [];

  if (rawNodes.length === 0 && rawEdges.length === 0) {
    errors.push('El lote debe incluir al menos 1 nodo o 1 arista.');
  }

  const nodes = [];
  for (let i = 0; i < rawNodes.length; i++) {
    const n = rawNodes[i] || {};
    const label = String(n.label || n.nombre || n.etiqueta || '').trim();
    const slug = slugify(n.slug || n.id || label);
    if (!label || !slug) {
      errors.push(`Nodo[${i}]: falta label/nombre o slug válido.`);
      continue;
    }

    const rawSub = String(n.subtipo_entidad || n.tipo || 'concepto_simbolo').trim().toLowerCase();
    const mappedSub = VALID_SUBTIPOS.has(rawSub)
      ? rawSub
      : SUBTIPO_ALIAS_MAP[rawSub] || (rawSub === 'organizacion' ? 'institucion' : rawSub === 'evento' ? 'hecho' : rawSub === 'lugar_ccd' ? 'lugar' : 'concepto_simbolo');
    const rawType = String(n.type || '').trim().toLowerCase();
    const mappedType = VALID_TYPES.has(rawType)
      ? rawType
      : SUBTIPO_TO_TYPE[mappedSub] || 'concepto';

    const qid = n.wikidata_qid ? String(n.wikidata_qid).trim().toUpperCase() : null;
    if (qid && !/^Q[0-9]+$/.test(qid)) {
      errors.push(`Nodo[${i}] (${label}): wikidata_qid inválido "${qid}".`);
    }

    const nodeDom = String(n.dominio || '').trim();
    if (nodeDom && !VALID_DOMINIOS.has(nodeDom)) {
      proposesNewDomainOrFacet = true;
      warnings.push(`Nodo "${label}" propone dominio "${nodeDom}" (requiere Blueprint).`);
    }
    const dominio = VALID_DOMINIOS.has(nodeDom) ? nodeDom : rootDominio;

    const nodeCapa = String(n.capa_editorial || '').trim();
    if (nodeCapa && !VALID_CAPAS.has(nodeCapa)) {
      proposesNewDomainOrFacet = true;
      warnings.push(`Nodo "${label}" propone capa "${nodeCapa}" (requiere Blueprint).`);
    }
    const capaEditorial = VALID_CAPAS.has(nodeCapa) ? nodeCapa : rootCapa;

    const rawEst = String(n.estatuto_epistemico || '').trim();
    if (rawEst && !VALID_ESTATUTOS.has(rawEst)) {
      proposesNewDomainOrFacet = true;
      warnings.push(`Nodo "${label}" propone estatuto "${rawEst}" (requiere Blueprint).`);
    }
    const estatuto = VALID_ESTATUTOS.has(rawEst) ? rawEst : 'consenso_documentado';

    const rawSop = String(n.soporte_evidencia || '').trim();
    if (rawSop && !VALID_SOPORTES.has(rawSop)) {
      proposesNewDomainOrFacet = true;
      warnings.push(`Nodo "${label}" propone soporte "${rawSop}" (requiere Blueprint).`);
    }
    const soporte = VALID_SOPORTES.has(rawSop) ? rawSop : null;

    const yearStart = Number.isFinite(Number(n.year_start)) ? Number(n.year_start) : null;
    const yearEnd = Number.isFinite(Number(n.year_end)) ? Number(n.year_end) : null;

    nodes.push({
      slug,
      label,
      type: mappedType,
      subtipo_entidad: mappedSub,
      wikidata_qid: qid,
      epoch: n.epoch || n.epoca ? String(n.epoch || n.epoca).trim() : null,
      year_start: yearStart,
      year_end: yearEnd,
      city_name: n.city_name ? String(n.city_name).trim() : null,
      region: n.region ? String(n.region).trim() : null,
      summary: n.summary || n.ficha_resumen || n.resumen ? String(n.summary || n.ficha_resumen || n.resumen).trim() : null,
      primary_image_url: n.primary_image_url ? String(n.primary_image_url).trim() : null,
      r2_thumb_key: n.r2_thumb_key ? String(n.r2_thumb_key).trim() : null,
      dominio,
      capa_editorial: capaEditorial,
      estatuto_epistemico: estatuto,
      soporte_evidencia: soporte
    });
  }

  const edges = [];
  for (let i = 0; i < rawEdges.length; i++) {
    const e = rawEdges[i] || {};
    const srcSlug = slugify(e.source_slug || e.source_ref || e.origen || e.source || '');
    const tgtSlug = slugify(e.target_slug || e.target_ref || e.destino || e.target || '');
    const relType = String(e.relation_type || e.conector_maestro || '').trim().toUpperCase();
    const subArista = String(e.sub_arista || '').trim().toLowerCase();
    const fuente = String(e.fuente || e.book_or_source_title || e.citation || '').trim();

    if (!srcSlug || !tgtSlug) {
      errors.push(`Arista[${i}]: faltan source_slug/target_slug.`);
      continue;
    }
    if (!MAESTRO_TO_SUB[relType]) {
      errors.push(`Arista[${i}] (${srcSlug}→${tgtSlug}): falta o es inválido conector maestro 6×12 ("${relType || e.relacion || 'vacío'}").`);
      continue;
    }
    if (!MAESTRO_TO_SUB[relType].has(subArista)) {
      errors.push(`Arista[${i}] (${srcSlug}→${tgtSlug}): sub_arista "${subArista}" no válida para ${relType}.`);
      continue;
    }
    if (!fuente || fuente.length < 3 || /\[citar fuente\]/i.test(fuente)) {
      errors.push(`Arista[${i}] (${srcSlug}→${tgtSlug}): falta fuente documental verificable.`);
      continue;
    }

    const rawLayer = String(e.layer || e.capa || '').trim().toLowerCase();
    const layer =
      rawLayer === 'analogica' || ['MUTA_EN', 'RESUENA_CON', 'ENCARNA_HIPOTESIS'].includes(relType)
        ? 'analogica'
        : 'analitica';

    const rawNivel = String(e.nivel_certeza || 'verificado').trim().toLowerCase();
    const nivelCerteza = NIVEL_CERTEZA_ALIAS[rawNivel] || null;
    if (!nivelCerteza) {
      errors.push(`Arista[${i}] (${srcSlug}→${tgtSlug}): nivel_certeza "${e.nivel_certeza}" no cumple CHECK D1 (verificado | interpretacion | hipotesis_alternativa).`);
      continue;
    }

    edges.push({
      source_slug: srcSlug,
      target_slug: tgtSlug,
      relation_type: relType,
      sub_arista: subArista,
      layer,
      relation_label: String(e.relation_label || e.relationLabel || relType).trim(),
      nivel_certeza: nivelCerteza,
      fuente,
      nota_breve: e.nota_breve || e.detalle ? String(e.nota_breve || e.detalle).trim() : null
    });
  }

  return {
    ok: errors.length === 0,
    proposesNewDomainOrFacet,
    errors,
    warnings,
    normalized: {
      puzzle_slug: puzzleSlug,
      dominio: rootDominio,
      capa_editorial: rootCapa,
      create_room: raw.create_room || raw.room || null,
      nodes,
      edges
    },
    rawInput: raw
  };
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestPost({ request, env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }

  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse(
      { ok: false, error: 'Unauthorized: requiere sesión Cloudflare Zero Trust o Bearer token.' },
      401,
      true
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Body JSON inválido.' }, 400, true);
  }

  const action = String(body?.action || 'validate').trim().toLowerCase();
  let parsedPayload = body?.payload || null;
  if (!parsedPayload && body?.rawText) {
    const ext = extractJsonFromText(body.rawText);
    if (!ext.ok) {
      return jsonResponse({ ok: false, error: ext.error }, 400, true);
    }
    parsedPayload = ext.payload;
  }
  if (!parsedPayload) {
    return jsonResponse({ ok: false, error: 'Debes enviar rawText o payload JSON.' }, 400, true);
  }

  const validation = normalizeAndValidate(parsedPayload);
  const { normalized } = validation;

  // Auditar contra D1
  const roomMeta = await db
    .prepare(`SELECT slug, titulo, estado, dominio FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1`)
    .bind(normalized.puzzle_slug)
    .first();

  const existingBySlug = [];
  const existingByQid = [];
  for (const n of normalized.nodes) {
    const bySlug = await db
      .prepare(`SELECT id, slug FROM bento_nodes WHERE slug = ?1 LIMIT 1`)
      .bind(n.slug)
      .first();
    if (bySlug) existingBySlug.push(n.slug);

    if (n.wikidata_qid) {
      const byQid = await db
        .prepare(`SELECT id, wikidata_qid FROM bento_nodes WHERE wikidata_qid = ?1 LIMIT 1`)
        .bind(n.wikidata_qid)
        .first();
      if (byQid) existingByQid.push(n.wikidata_qid);
    }
  }

  const roomExists = Boolean(roomMeta);
  const blockReasons = [];
  if (!roomExists) {
    blockReasons.push(`La sala "${normalized.puzzle_slug}" no existe aún en D1 (requiere Blueprint).`);
  }
  if (validation.proposesNewDomainOrFacet) {
    blockReasons.push('Propone Dominio, Capa o Faceta fuera del esquema cerrado (requiere Blueprint).');
  }
  if (normalized.create_room) {
    blockReasons.push('Incluye create_room para crear sala nueva (requiere Blueprint).');
  }
  if (!validation.ok) {
    blockReasons.push(...validation.errors);
  }

  const canDirectIngest = Boolean(
    validation.ok && roomExists && !validation.proposesNewDomainOrFacet && !normalized.create_room
  );

  if (action === 'validate') {
    return jsonResponse(
      {
        ok: true,
        canDirectIngest,
        roomExists,
        roomMeta: roomMeta || null,
        blockReasons,
        errors: validation.errors,
        warnings: validation.warnings,
        stats: {
          puzzle_slug: normalized.puzzle_slug,
          dominio: normalized.dominio,
          capa_editorial: normalized.capa_editorial,
          nodesCount: normalized.nodes.length,
          edgesCount: normalized.edges.length,
          existingBySlug,
          existingByQid
        }
      },
      200,
      true
    );
  }

  if (action === 'blueprint') {
    const bucket = env.R2_PRIVATE_VAULT;
    if (!bucket) {
      return jsonResponse({ ok: false, error: 'Binding R2_PRIVATE_VAULT no configurado.' }, 500, true);
    }
    const today = new Date().toISOString().slice(0, 10);
    const safeSala = normalized.puzzle_slug || 'nueva-sala';
    const prefix = `blueprints/pendientes/propuesta-${safeSala}-`;
    const listed = await bucket.list({ prefix });
    let maxNum = 0;
    for (const obj of listed.objects || []) {
      const m = obj.key.match(new RegExp(`propuesta-${safeSala}-(\\d{3})_`, 'i'));
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
    const seq = String(maxNum + 1).padStart(3, '0');
    const bpKey = `blueprints/pendientes/propuesta-${safeSala}-${seq}_${today}_buzon.md`;

    const md = [
      `# Propuesta de Blueprint · Sala \`${safeSala}\``,
      '',
      `- **Fecha:** ${new Date().toISOString()}`,
      `- **Origen:** Buzón Privado Web (/tgp-app/buzon-ingesta)`,
      `- **Dominio:** \`${normalized.dominio || 'por definir'}\` · **Capa:** \`${normalized.capa_editorial}\``,
      `- **Nodos:** ${normalized.nodes.length} · **Aristas:** ${normalized.edges.length}`,
      '',
      '## Diagnóstico de validación',
      blockReasons.length > 0
        ? blockReasons.map((r) => `- ${r}`).join('\n')
        : '- Validación completa (enviado a Blueprint por elección manual).',
      '',
      '## JSON preservado',
      '```json',
      JSON.stringify(validation.rawInput, null, 2),
      '```',
      ''
    ].join('\n');

    await bucket.put(bpKey, md, {
      httpMetadata: { contentType: 'text/markdown; charset=utf-8' }
    });

    return jsonResponse({ ok: true, action: 'blueprint', key: bpKey }, 200, true);
  }

  if (action === 'ingest') {
    if (!canDirectIngest) {
      return jsonResponse(
        { ok: false, error: 'Ingesta directa bloqueada; revisá los errores o guardalo como Blueprint.', blockReasons },
        400,
        true
      );
    }

    const resolvedIdBySlug = new Map();
    let nodesUpserted = 0;
    let edgesUpserted = 0;

    for (const n of normalized.nodes) {
      let existing = null;
      if (n.wikidata_qid) {
        existing = await db
          .prepare(`SELECT id FROM bento_nodes WHERE wikidata_qid = ?1 LIMIT 1`)
          .bind(n.wikidata_qid)
          .first();
      }
      if (!existing) {
        existing = await db
          .prepare(`SELECT id FROM bento_nodes WHERE slug = ?1 LIMIT 1`)
          .bind(n.slug)
          .first();
      }

      const nodeId = existing?.id || `node-buzon-${n.slug}`;
      const needsCuraduria = n.r2_thumb_key || n.primary_image_url ? 0 : 1;

      if (existing) {
        await db
          .prepare(
            `UPDATE bento_nodes
             SET label = COALESCE(?2, label),
                 summary = COALESCE(?3, summary),
                 epoch = COALESCE(?4, epoch),
                 year_start = COALESCE(?5, year_start),
                 year_end = COALESCE(?6, year_end),
                 city_name = COALESCE(?7, city_name),
                 region = COALESCE(?8, region),
                 dominio = COALESCE(?9, dominio),
                 capa_editorial = COALESCE(?10, capa_editorial),
                 estatuto_epistemico = COALESCE(?11, estatuto_epistemico),
                 soporte_evidencia = COALESCE(?12, soporte_evidencia),
                 status = 'grounded',
                 actualizado_en = datetime('now')
             WHERE id = ?1`
          )
          .bind(
            nodeId,
            n.label,
            n.summary,
            n.epoch,
            n.year_start,
            n.year_end,
            n.city_name,
            n.region,
            n.dominio,
            n.capa_editorial,
            n.estatuto_epistemico,
            n.soporte_evidencia
          )
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO bento_nodes (
               id, slug, label, type, subtipo_entidad, wikidata_qid,
               summary, epoch, year_start, year_end, city_name, region,
               dominio, capa_editorial, estatuto_epistemico, soporte_evidencia,
               r2_thumb_key, primary_image_url, imagen_requiere_curaduria, status, actualizado_en
             ) VALUES (
               ?1, ?2, ?3, ?4, ?5, ?6,
               ?7, ?8, ?9, ?10, ?11, ?12,
               ?13, ?14, ?15, ?16,
               ?17, ?18, ?19, 'grounded', datetime('now')
             )`
          )
          .bind(
            nodeId,
            n.slug,
            n.label,
            n.type,
            n.subtipo_entidad,
            n.wikidata_qid,
            n.summary,
            n.epoch,
            n.year_start,
            n.year_end,
            n.city_name,
            n.region,
            n.dominio,
            n.capa_editorial,
            n.estatuto_epistemico,
            n.soporte_evidencia,
            n.r2_thumb_key,
            n.primary_image_url,
            needsCuraduria
          )
          .run();
      }

      resolvedIdBySlug.set(n.slug, nodeId);
      nodesUpserted++;
    }

    for (const e of normalized.edges) {
      let sourceId = resolvedIdBySlug.get(e.source_slug);
      if (!sourceId) {
        const r = await db.prepare(`SELECT id FROM bento_nodes WHERE slug = ?1 LIMIT 1`).bind(e.source_slug).first();
        sourceId = r?.id || null;
      }
      let targetId = resolvedIdBySlug.get(e.target_slug);
      if (!targetId) {
        const r = await db.prepare(`SELECT id FROM bento_nodes WHERE slug = ?1 LIMIT 1`).bind(e.target_slug).first();
        targetId = r?.id || null;
      }
      if (!sourceId || !targetId) continue;

      const edgeId = `edge-buzon-${e.source_slug}-${e.relation_type.toLowerCase()}-${e.target_slug}`.slice(0, 120);
      const category = e.layer === 'analogica' ? 'ANALOGICA' : 'ANALITICA';

      await db
        .prepare(
          `INSERT INTO bento_edges (
             id, source_id, target_id, layer, category, relation_type, sub_arista,
             relation_label, nivel_certeza, book_or_source_title, evidence_note, estado_revision
           ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 'aprobado')
           ON CONFLICT(id) DO UPDATE SET
             sub_arista = excluded.sub_arista,
             relation_label = excluded.relation_label,
             nivel_certeza = excluded.nivel_certeza,
             book_or_source_title = excluded.book_or_source_title,
             evidence_note = COALESCE(excluded.evidence_note, bento_edges.evidence_note),
             estado_revision = 'aprobado'`
        )
        .bind(
          edgeId,
          sourceId,
          targetId,
          e.layer,
          category,
          e.relation_type,
          e.sub_arista,
          e.relation_label,
          e.nivel_certeza,
          e.fuente,
          e.nota_breve
        )
        .run();

      await db
        .prepare(`INSERT OR IGNORE INTO bento_edge_puzzles (edge_id, puzzle_slug) VALUES (?1, ?2)`)
        .bind(edgeId, normalized.puzzle_slug)
        .run();
      edgesUpserted++;
    }

    return jsonResponse(
      {
        ok: true,
        action: 'ingest',
        nodesUpserted,
        edgesUpserted,
        liveAtlasUrl: `https://atlas.thegreatpuzzleproject.com/sala/${encodeURIComponent(normalized.puzzle_slug)}`
      },
      200,
      true
    );
  }

  return jsonResponse({ ok: false, error: `Acción no soportada: ${action}` }, 400, true);
}
