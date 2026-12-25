/**
 * POST /api/v1/buzon-ingest
 * Buzón privado Multi-Ingesta para lotes grandes (JSON / Markdown / texto crudo + 1-10 capturas WebP).
 * Protegido con Zero Trust (cf-access-jwt-assertion en grafo/atlas) o Bearer COLAB_INGEST_TOKEN.
 *
 * Acciones:
 *  - rooms:     devuelve la lista real de salas existentes en bento_puzzles_registry
 *  - adapt:     traduce texto crudo, JSON libre o 1-10 capturas al contrato estricto D1 (009 + 6x12 + CHECKs)
 *               usando Gemini 2.5 Flash (env.GEMINI_API_KEY directo, o proxy servidor-a-servidor a tgp-mind-alternative),
 *               conservando capa_editorial="archivo_historico" por defecto, verbos exactos en relation_label y
 *               ejes analíticos locales (mecanismo, legitimidad, nodo_confusion, aclaracion_dialogo, etc.) en metadata_json.
 *  - validate:  parsea, normaliza y audita contra D1 (bento_puzzles_registry + slug/QID + 6x12 + CHECKs)
 *  - ingest:    sube capturas WebP a R2_PRIVATE_VAULT e ingesta en estado 'grounded' / 'aprobado'
 *  - blueprint: sube capturas WebP y guarda propuesta-{sala}-{NNN}_{YYYY-MM-DD}_buzon.md en R2_PRIVATE_VAULT
 *               (anexando también el texto crudo original si fue adaptado con Flash).
 */
import { PRIVATE_JSON_HEADERS, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';

const TGP_MIND_ALTERNATIVE_GENERATE_URL =
  'https://tgp-mind-alternative-713934653057.us-central1.run.app/generate';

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
  organizacion: 'institucion',
  evento: 'hecho',
  lugar_ccd: 'lugar'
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
const SUB_TO_MAESTRO = {
  marco_espacio_tiempo: 'SITUADO_EN',
  pertenece_a: 'SITUADO_EN',
  autoria_o_fuente: 'DERIVA_DE',
  genealogia_o_influencia: 'DERIVA_DE',
  refuta_o_corrige: 'DESMONTA_A',
  rompe_o_polemiza: 'DESMONTA_A',
  metamorfosis_soporte: 'MUTA_EN',
  reemplaza_o_retoma: 'MUTA_EN',
  paralelo_mitico_simbolico: 'RESUENA_CON',
  tecnica_convergente: 'RESUENA_CON',
  simboliza: 'ENCARNA_HIPOTESIS',
  sintoma_de: 'ENCARNA_HIPOTESIS'
};
const DEFAULT_SUB_FOR_MAESTRO = {
  SITUADO_EN: 'marco_espacio_tiempo',
  DERIVA_DE: 'genealogia_o_influencia',
  DESMONTA_A: 'refuta_o_corrige',
  MUTA_EN: 'reemplaza_o_retoma',
  RESUENA_CON: 'paralelo_mitico_simbolico',
  ENCARNA_HIPOTESIS: 'simboliza'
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

const STANDARD_NODE_KEYS = new Set([
  'slug',
  'id',
  'label',
  'nombre',
  'etiqueta',
  'type',
  'tipo',
  'subtipo_entidad',
  'wikidata_qid',
  'epoch',
  'epoca',
  'year_start',
  'year_end',
  'city_name',
  'region',
  'summary',
  'ficha_resumen',
  'resumen',
  'primary_image_url',
  'r2_thumb_key',
  'dominio',
  'capa_editorial',
  'estatuto_epistemico',
  'soporte_evidencia',
  'metadata_json'
]);

const STANDARD_EDGE_KEYS = new Set([
  'source_slug',
  'source_ref',
  'origen',
  'source',
  'target_slug',
  'target_ref',
  'destino',
  'target',
  'relation_type',
  'conector_maestro',
  'sub_arista',
  'layer',
  'capa',
  'relation_label',
  'relationLabel',
  'relacion',
  'nivel_certeza',
  'fuente',
  'book_or_source_title',
  'citation',
  'nota_breve',
  'detalle',
  'metadata_json'
]);

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function randomShortId() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function base64ToUint8Array(b64) {
  const clean = String(b64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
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

function parseMetadataObject(record, standardKeysSet) {
  let obj = {};
  if (record.metadata_json && typeof record.metadata_json === 'object' && !Array.isArray(record.metadata_json)) {
    obj = { ...record.metadata_json };
  } else if (typeof record.metadata_json === 'string' && record.metadata_json.trim()) {
    try {
      const p = JSON.parse(record.metadata_json);
      if (p && typeof p === 'object' && !Array.isArray(p)) obj = p;
    } catch {}
  }
  // Preservar automáticamente cualquier eje analítico particular (mecanismo, legitimidad, nodo_confusion, aclaracion_dialogo, bando_o_equipo, subsala, etc.)
  for (const [k, v] of Object.entries(record)) {
    if (!standardKeysSet.has(k) && v !== undefined && v !== null && v !== '') {
      obj[k] = v;
    }
  }
  return obj;
}

function normalizeAndValidate(rawInput, fallbackSala = '') {
  const raw = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const errors = [];
  const warnings = [];
  let proposesNewDomainOrFacet = false;

  const explicitSala = fallbackSala && fallbackSala !== '__new__' ? slugify(fallbackSala) : '';
  const metaTitle = raw.metadata?.grafo ? slugify(raw.metadata.grafo).slice(0, 64) : '';
  const puzzleSlug = explicitSala || slugify(raw.puzzle_slug || raw.sala_puzzle || metaTitle || '');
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
      : SUBTIPO_ALIAS_MAP[rawSub] || 'concepto_simbolo';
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

    const yearStart =
      n.year_start !== null && n.year_start !== undefined && n.year_start !== '' && Number.isFinite(Number(n.year_start))
        ? Number(n.year_start)
        : null;
    const yearEnd =
      n.year_end !== null && n.year_end !== undefined && n.year_end !== '' && Number.isFinite(Number(n.year_end))
        ? Number(n.year_end)
        : null;

    const metaObj = parseMetadataObject(n, STANDARD_NODE_KEYS);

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
      summary:
        n.summary || n.ficha_resumen || n.resumen
          ? String(n.summary || n.ficha_resumen || n.resumen).trim()
          : null,
      primary_image_url: n.primary_image_url ? String(n.primary_image_url).trim() : null,
      r2_thumb_key: n.r2_thumb_key ? String(n.r2_thumb_key).trim() : null,
      dominio,
      capa_editorial: capaEditorial,
      estatuto_epistemico: estatuto,
      soporte_evidencia: soporte,
      metadata_json: metaObj
    });
  }

  const edges = [];
  const draftEdgesForDisplay = [];
  for (let i = 0; i < rawEdges.length; i++) {
    const e = rawEdges[i] || {};
    const srcSlug = slugify(e.source_slug || e.source_ref || e.origen || e.source || '');
    const tgtSlug = slugify(e.target_slug || e.target_ref || e.destino || e.target || '');
    let relType = String(e.relation_type || e.conector_maestro || '').trim().toUpperCase();
    let subArista = String(e.sub_arista || '').trim().toLowerCase();
    const fuente = String(e.fuente || e.book_or_source_title || e.citation || '').trim();

    // Autorreparación 1-a-1 si el LLM puso la sub_arista en relation_type o viceversa
    if (!MAESTRO_TO_SUB[relType] && SUB_TO_MAESTRO[relType.toLowerCase()]) {
      subArista = relType.toLowerCase();
      relType = SUB_TO_MAESTRO[subArista];
    } else if (!MAESTRO_TO_SUB[relType] && SUB_TO_MAESTRO[subArista]) {
      relType = SUB_TO_MAESTRO[subArista];
    } else if (MAESTRO_TO_SUB[relType] && !MAESTRO_TO_SUB[relType].has(subArista)) {
      if (SUB_TO_MAESTRO[subArista]) {
        relType = SUB_TO_MAESTRO[subArista];
      } else if (!subArista) {
        subArista = DEFAULT_SUB_FOR_MAESTRO[relType];
      }
    }

    const rawLayer = String(e.layer || e.capa || '').trim().toLowerCase();
    const layer =
      rawLayer === 'analogica' || ['MUTA_EN', 'RESUENA_CON', 'ENCARNA_HIPOTESIS'].includes(relType)
        ? 'analogica'
        : 'analitica';
    const rawNivel = String(e.nivel_certeza || 'verificado').trim().toLowerCase();
    const nivelCerteza = NIVEL_CERTEZA_ALIAS[rawNivel] || null;
    const edgeMeta = parseMetadataObject(e, STANDARD_EDGE_KEYS);
    const candidateEdge = {
      source_slug: srcSlug,
      target_slug: tgtSlug,
      relation_type: relType,
      sub_arista: subArista,
      layer,
      relation_label: String(e.relation_label || e.relationLabel || e.relacion || relType).trim(),
      nivel_certeza: nivelCerteza || String(e.nivel_certeza || 'verificado'),
      fuente: fuente || '[CITAR FUENTE]',
      nota_breve: e.nota_breve || e.detalle ? String(e.nota_breve || e.detalle).trim() : null,
      ...(Object.keys(edgeMeta).length > 0 ? { metadata_json: edgeMeta } : {})
    };
    if (srcSlug && tgtSlug) {
      draftEdgesForDisplay.push(candidateEdge);
    }

    if (!srcSlug || !tgtSlug) {
      errors.push(`Arista[${i}]: faltan source_slug/target_slug.`);
      continue;
    }
    if (!MAESTRO_TO_SUB[relType]) {
      errors.push(
        `Arista[${i}] (${srcSlug}→${tgtSlug}): falta o es inválido conector maestro 6×12 ("${relType || e.relacion || 'vacío'}").`
      );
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
    if (!nivelCerteza) {
      errors.push(
        `Arista[${i}] (${srcSlug}→${tgtSlug}): nivel_certeza "${e.nivel_certeza}" no cumple CHECK D1 (verificado | interpretacion | hipotesis_alternativa).`
      );
      continue;
    }

    edges.push({ ...candidateEdge, nivel_certeza: nivelCerteza, fuente });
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
      edges,
      draftEdgesForDisplay
    },
    rawInput: raw
  };
}

async function auditAgainstD1(db, validation, forceNewBlueprint = false) {
  const { normalized } = validation;
  const roomMeta = normalized.puzzle_slug
    ? await db
        .prepare(`SELECT slug, titulo, estado, dominio FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1`)
        .bind(normalized.puzzle_slug)
        .first()
    : null;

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

  const roomExists = Boolean(roomMeta) && !forceNewBlueprint;
  const blockReasons = [];
  if (forceNewBlueprint) {
    blockReasons.push('Seleccionaste "Nueva sala (Blueprint)": el lote se guardará como propuesta en el Vault privado.');
  } else if (!roomMeta) {
    blockReasons.push(`La sala "${normalized.puzzle_slug || 'sin-slug'}" no existe aún en D1 (requiere Blueprint).`);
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

  return {
    ok: true,
    canDirectIngest,
    roomExists: Boolean(roomMeta),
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
  };
}

function buildFlashAdaptPrompt(rawText, targetSala) {
  const isForcedNew = targetSala === '__new__';
  const cleanSala = !isForcedNew && targetSala ? slugify(targetSala) : '';
  const salaInstruction = cleanSala
    ? `Usa OBLIGATORIAMENTE "sala_puzzle": "${cleanSala}".`
    : isForcedNew
      ? `El usuario eligió crear una NUEVA SALA: define un "sala_puzzle" nuevo y descriptivo en kebab-case acorde al tema del informe.`
      : `Define un "sala_puzzle" en kebab-case (si corresponde a una sala existente de D1, usa ese slug; si es un tema nuevo, propón un slug conciso).`;

  const asksCanonExplicitly = /\bcanon[ _-]?tgp\b/i.test(rawText || '');

  return [
    'Eres el curador ontológico de The Great Puzzle Project (TGP).',
    'Traduce el insumo recibido (texto crudo, ensayo, JSON en formato libre y/o capturas adjuntas) a un ÚNICO objeto JSON RFC 8259 válido que cumpla al 100% el contrato de Cloudflare D1 (migración 009 + ontología 6×12):',
    '',
    salaInstruction,
    '',
    'DIRECTIVAS EDITORIALES ESTRICTAS:',
    `1. "capa_editorial" POR DEFECTO: usa SIEMPRE "archivo_historico" en la raíz y en todos los nodos${asksCanonExplicitly ? ' (salvo en el nodo puntual donde el texto pida explícitamente "canon_tgp")' : ' (NO uses "canon_tgp" porque el usuario no lo pidió explícitamente)'}.`,
    '2. NO EMPOBRECER VERBOS ("relation_label"): conserva INTACTO el verbo o locución exacta y matizada del informe original en "relation_label" (ej. "historiza y critica", "relocaliza al norte", "sigue y depura", "racionaliza mito hesiódico", "desplazó de la conducción"), mientras usas "relation_type" y "sub_arista" únicamente para clasificar el riel ontológico global.',
    '3. PRESERVAR EJES ANALÍTICOS LOCALES ("metadata_json"): cualquier atributo analítico particular del informe (por ejemplo: "mecanismo", "legitimidad", "nodo_confusion", "aclaracion_dialogo", "bando_o_equipo", "subsala", "linaje", "paradigma", etc.) DEBE guardarse intacto dentro del objeto "metadata_json" del nodo (o de la arista) correspondiente. Jamás descartes esos campos.',
    '',
    'VALORES CERRADOS PERMITIDOS EN D1 (PROHIBIDO INVENTAR OTROS FUERA DE METADATA_JSON):',
    '- "dominio" (elige 1): "mundo-antiguo-y-profundo" | "sistemas-de-sentido-y-creencia" | "poder-archivo-y-epistemologia" | "artes-musica-y-sensibilidad" | "ciencia-tecnica-y-soportes" | "anomalias-y-fronteras"',
    '- "capa_editorial": "archivo_historico" | "canon_tgp"',
    '- Nodos ("nodos"):',
    '  * "slug": kebab-case limpio',
    '  * "label": nombre canónico',
    '  * "type": "autor" | "obra" | "concepto" | "acontecimiento"',
    '  * "subtipo_entidad": "persona" | "obra" | "lugar" | "hecho" | "institucion" | "concepto_simbolo" | "periodo"',
    '  * "wikidata_qid": "Q..." solo si tienes certeza absoluta, si no null',
    '  * "epoch": string breve (ej. "Siglo XX", "Antigüedad", "1976-1983")',
    '  * "year_start": entero o null, "year_end": entero o null',
    '  * "city_name": string o null, "region": string o null',
    '  * "summary": síntesis rigurosa verificable (máx 260 caracteres)',
    '  * "estatuto_epistemico": "consenso_documentado" | "hipotesis_en_disputa" | "refutado_con_archivo" | "anomalia_abierta"',
    '  * "soporte_evidencia": "pieza_de_museo" | "texto_primario" | "registro_sonoro_visual" | "sitio_arqueologico" | "tradicion_oral"',
    '  * "metadata_json": objeto JSON con todos los ejes analíticos locales del informe',
    '- Aristas ("aristas") — ATENCIÓN: "relation_type" ES EL CONECTOR MAESTRO EN MAYÚSCULAS y "sub_arista" ES LA SUB-ARISTA EN MINÚSCULAS (jamás pongas la sub_arista dentro de relation_type):',
    '  * relation_type: "SITUADO_EN"        -> sub_arista: "marco_espacio_tiempo" | "pertenece_a"',
    '  * relation_type: "DERIVA_DE"         -> sub_arista: "autoria_o_fuente" | "genealogia_o_influencia"',
    '  * relation_type: "DESMONTA_A"        -> sub_arista: "refuta_o_corrige" | "rompe_o_polemiza"',
    '  * relation_type: "MUTA_EN"           -> sub_arista: "metamorfosis_soporte" | "reemplaza_o_retoma"',
    '  * relation_type: "RESUENA_CON"       -> sub_arista: "paralelo_mitico_simbolico" | "tecnica_convergente"',
    '  * relation_type: "ENCARNA_HIPOTESIS" -> sub_arista: "simboliza" | "sintoma_de"',
    '  Ejemplo exacto: { "source_slug": "bailly", "target_slug": "rudbeck", "relation_type": "DESMONTA_A", "sub_arista": "refuta_o_corrige", "relation_label": "historiza y critica", "nivel_certeza": "verificado", "fuente": "Bailly, Lettres sur l Atlantide (1779)" }',
    '  Campos obligatorios de cada arista:',
    '  * "source_slug", "target_slug" (deben coincidir con slugs de "nodos")',
    '  * "relation_type", "sub_arista"',
    '  * "relation_label": verbo original rico del informe (sin empobrecer)',
    '  * "nivel_certeza": "verificado" | "interpretacion" | "hipotesis_alternativa"',
    '  * "fuente": referencia bibliográfica, primaria, judicial o archivística verificable (solo usa "[CITAR FUENTE]" si el texto advierte que aún no está verificada)',
    '  * "nota_breve": detalle probatorio conciso',
    '  * "metadata_json": opcional, para ejes locales de la arista',
    '',
    'Devuelve ÚNICAMENTE el objeto JSON válido (sin bloques markdown ni explicaciones).',
    rawText ? `\nINSUMO A TRADUCIR:\n${rawText}` : '\nExtrae las entidades y relaciones directamente de las capturas adjuntas.'
  ].join('\n');
}

async function adaptWithGeminiFlash(env, rawText, captures, targetSala) {
  const prompt = buildFlashAdaptPrompt(rawText, targetSala);
  const safeCaptures = Array.isArray(captures) ? captures.slice(0, 10) : [];
  const geminiKey = String(env?.GEMINI_API_KEY || '').trim();

  if (geminiKey) {
    const parts = [{ text: prompt }];
    for (const cap of safeCaptures) {
      const cleanB64 = String(cap?.dataBase64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
      if (cleanB64) {
        parts.push({
          inlineData: {
            mimeType: cap?.mimeType || 'image/webp',
            data: cleanB64
          }
        });
      }
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json'
        }
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || `Gemini API HTTP ${res.status}`;
      throw new Error(msg);
    }
    const textOut =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    const extracted = extractJsonFromText(textOut);
    if (!extracted.ok) {
      throw new Error('Gemini Flash no devolvió un bloque JSON válido.');
    }
    return { payload: extracted.payload, engine: 'cloudflare-gemini-2.5-flash' };
  }

  // Fallback servidor-a-servidor hacia tgp-mind-alternative en Cloud Run
  const masterKey = String(env?.TGP_MASTER_KEY || env?.VAULT_PIN || '2771').trim();
  const proxyRes = await fetch(TGP_MIND_ALTERNATIVE_GENERATE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-tgp-master-key': masterKey
    },
    body: JSON.stringify({ prompt })
  });
  const proxyData = await proxyRes.json().catch(() => ({}));
  if (!proxyRes.ok) {
    throw new Error(proxyData?.error || `Cloud Run proxy HTTP ${proxyRes.status}`);
  }
  const extracted = extractJsonFromText(proxyData?.text || '');
  if (!extracted.ok) {
    throw new Error('tgp-mind-alternative no devolvió un bloque JSON válido.');
  }
  return { payload: extracted.payload, engine: 'cloudrun-tgp-mind-alternative' };
}

async function uploadCapturesToPrivateVault(bucket, captures, batchId) {
  if (!bucket || !Array.isArray(captures) || captures.length === 0) return [];
  const today = new Date().toISOString().slice(0, 10);
  const limited = captures.slice(0, 10);
  const keys = [];

  for (let i = 0; i < limited.length; i++) {
    const cap = limited[i];
    if (!cap?.dataBase64) continue;
    const bytes = base64ToUint8Array(cap.dataBase64);
    const key = `evidencia/buzon/${today}/${batchId}/${i + 1}.webp`;
    await bucket.put(key, bytes, {
      httpMetadata: { contentType: 'image/webp' }
    });
    keys.push(key);
  }
  return keys;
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

  // 0. ACCIÓN ROOMS: Listar salas reales registradas en D1
  if (action === 'rooms') {
    const { results } = await db
      .prepare(
        `SELECT slug, titulo, estado, dominio
         FROM bento_puzzles_registry
         ORDER BY CASE WHEN estado = 'publicado' THEN 0 ELSE 1 END, titulo ASC`
      )
      .all();
    return jsonResponse({ ok: true, rooms: results || [] }, 200, true);
  }

  const targetSala = String(body?.targetSala || '').trim();
  const forceNewBlueprint = targetSala === '__new__';
  const captures = Array.isArray(body?.captures) ? body.captures.slice(0, 10) : [];
  const originalRawText = String(body?.originalRawText || '').trim();

  // 1. ACCIÓN ADAPT: Traducir insumo crudo / JSON libre / capturas con Gemini Flash + auditar D1
  if (action === 'adapt') {
    const rawText = String(body?.rawText || '').trim();
    if (!rawText && captures.length === 0) {
      return jsonResponse({ ok: false, error: 'Pegá texto/JSON o adjuntá al menos 1 captura para adaptar con Flash.' }, 400, true);
    }
    try {
      const { payload: adaptedPayload, engine } = await adaptWithGeminiFlash(
        env,
        rawText,
        captures,
        targetSala
      );
      const validation = normalizeAndValidate(adaptedPayload, targetSala);
      const preview = await auditAgainstD1(db, validation, forceNewBlueprint);
      const formattedPayload = {
        sala_puzzle: validation.normalized.puzzle_slug,
        dominio: validation.normalized.dominio,
        capa_editorial: validation.normalized.capa_editorial,
        ...(validation.normalized.create_room ? { create_room: validation.normalized.create_room } : {}),
        nodos: validation.normalized.nodes,
        aristas:
          validation.normalized.draftEdgesForDisplay.length >= validation.normalized.edges.length
            ? validation.normalized.draftEdgesForDisplay
            : validation.normalized.edges
      };

      return jsonResponse(
        {
          ok: true,
          action: 'adapt',
          engine,
          adaptedJson: JSON.stringify(formattedPayload, null, 2),
          preview
        },
        200,
        true
      );
    } catch (err) {
      return jsonResponse(
        { ok: false, error: `Error al adaptar con Flash: ${err?.message || 'Fallo desconocido'}` },
        500,
        true
      );
    }
  }

  // 2. ACCIONES DETERMINISTAS: validate | blueprint | ingest
  let parsedPayload = body?.payload || null;
  if (!parsedPayload && body?.rawText) {
    const ext = extractJsonFromText(body.rawText);
    if (!ext.ok) {
      return jsonResponse(
        {
          ok: false,
          error: `${ext.error} Si pegaste texto crudo, usá primero "✨ Adaptar con Flash".`
        },
        400,
        true
      );
    }
    parsedPayload = ext.payload;
  }
  if (!parsedPayload) {
    return jsonResponse({ ok: false, error: 'Debes enviar rawText o payload JSON.' }, 400, true);
  }

  const validation = normalizeAndValidate(parsedPayload, targetSala);
  const { normalized } = validation;
  const audit = await auditAgainstD1(db, validation, forceNewBlueprint);

  if (action === 'validate') {
    return jsonResponse(audit, 200, true);
  }

  if (action === 'blueprint') {
    const bucket = env.R2_PRIVATE_VAULT;
    if (!bucket) {
      return jsonResponse({ ok: false, error: 'Binding R2_PRIVATE_VAULT no configurado.' }, 500, true);
    }
    const batchId = randomShortId();
    const evidenceKeys = await uploadCapturesToPrivateVault(bucket, captures, batchId);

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

    const mdSections = [
      `# Propuesta de Blueprint · Sala \`${safeSala}\``,
      '',
      `- **Fecha:** ${new Date().toISOString()}`,
      `- **Origen:** PWA Buzón Multi-Ingesta (/tgp-app/buzon-ingesta)`,
      `- **Dominio:** \`${normalized.dominio || 'por definir'}\` · **Capa:** \`${normalized.capa_editorial}\``,
      `- **Nodos:** ${normalized.nodes.length} · **Aristas:** ${normalized.edges.length}`,
      evidenceKeys.length > 0
        ? `- **Evidencias privadas (tgp-private-vault):**\n${evidenceKeys.map((k) => `  - \`${k}\``).join('\n')}`
        : '- **Evidencias privadas:** ninguna adjunta',
      '',
      '## Diagnóstico de validación',
      audit.blockReasons.length > 0
        ? audit.blockReasons.map((r) => `- ${r}`).join('\n')
        : '- Validación completa (enviado a Blueprint por elección manual).',
      '',
      '## JSON estructurado para D1',
      '```json',
      JSON.stringify(validation.rawInput, null, 2),
      '```',
      ''
    ];

    if (originalRawText && originalRawText !== String(body?.rawText || '').trim()) {
      mdSections.push(
        '## Respaldo del texto crudo original',
        '```text',
        originalRawText,
        '```',
        ''
      );
    }

    await bucket.put(bpKey, mdSections.join('\n'), {
      httpMetadata: { contentType: 'text/markdown; charset=utf-8' }
    });

    return jsonResponse({ ok: true, action: 'blueprint', key: bpKey, evidenceKeys }, 200, true);
  }

  if (action === 'ingest') {
    if (!audit.canDirectIngest) {
      return jsonResponse(
        {
          ok: false,
          error: 'Ingesta directa bloqueada; revisá los errores o guardalo como Blueprint.',
          blockReasons: audit.blockReasons
        },
        400,
        true
      );
    }

    const batchId = randomShortId();
    const evidenceKeys = await uploadCapturesToPrivateVault(env.R2_PRIVATE_VAULT, captures, batchId);
    const primaryEvidenceKey = evidenceKeys[0] || null;

    const resolvedIdBySlug = new Map();
    let nodesUpserted = 0;
    let edgesUpserted = 0;

    for (const n of normalized.nodes) {
      let existing = null;
      if (n.wikidata_qid) {
        existing = await db
          .prepare(`SELECT id, metadata_json FROM bento_nodes WHERE wikidata_qid = ?1 LIMIT 1`)
          .bind(n.wikidata_qid)
          .first();
      }
      if (!existing) {
        existing = await db
          .prepare(`SELECT id, metadata_json FROM bento_nodes WHERE slug = ?1 LIMIT 1`)
          .bind(n.slug)
          .first();
      }

      const nodeId = existing?.id || `node-buzon-${n.slug}`;
      const needsCuraduria = n.r2_thumb_key || n.primary_image_url ? 0 : 1;

      const mergedMeta = { ...(n.metadata_json || {}) };
      if (evidenceKeys.length > 1) {
        mergedMeta.evidencia_r2_keys = evidenceKeys;
      }
      const metaJsonStr = Object.keys(mergedMeta).length > 0 ? JSON.stringify(mergedMeta) : null;

      if (existing) {
        let finalMetaStr = metaJsonStr;
        if (existing.metadata_json && metaJsonStr) {
          try {
            const prevObj = JSON.parse(existing.metadata_json);
            finalMetaStr = JSON.stringify({ ...prevObj, ...mergedMeta });
          } catch {}
        }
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
                 evidencia_r2_key = COALESCE(?13, evidencia_r2_key),
                 metadata_json = COALESCE(?14, metadata_json),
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
            n.soporte_evidencia,
            primaryEvidenceKey,
            finalMetaStr
          )
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO bento_nodes (
               id, slug, label, type, subtipo_entidad, wikidata_qid,
               summary, epoch, year_start, year_end, city_name, region,
               dominio, capa_editorial, estatuto_epistemico, soporte_evidencia,
               evidencia_r2_key, metadata_json, r2_thumb_key, primary_image_url,
               imagen_requiere_curaduria, status, actualizado_en
             ) VALUES (
               ?1, ?2, ?3, ?4, ?5, ?6,
               ?7, ?8, ?9, ?10, ?11, ?12,
               ?13, ?14, ?15, ?16,
               ?17, ?18, ?19, ?20,
               ?21, 'grounded', datetime('now')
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
            primaryEvidenceKey,
            metaJsonStr || '{}',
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
      const edgeMetaStr = e.metadata_json ? JSON.stringify(e.metadata_json) : '{}';

      await db
        .prepare(
          `INSERT INTO bento_edges (
             id, source_id, target_id, layer, category, relation_type, sub_arista,
             relation_label, nivel_certeza, book_or_source_title, evidence_note, metadata_json, estado_revision
           ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'aprobado')
           ON CONFLICT(id) DO UPDATE SET
             sub_arista = excluded.sub_arista,
             relation_label = excluded.relation_label,
             nivel_certeza = excluded.nivel_certeza,
             book_or_source_title = excluded.book_or_source_title,
             evidence_note = COALESCE(excluded.evidence_note, bento_edges.evidence_note),
             metadata_json = CASE WHEN excluded.metadata_json != '{}' THEN excluded.metadata_json ELSE bento_edges.metadata_json END,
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
          e.nota_breve,
          edgeMetaStr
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
        evidenceKeys,
        liveAtlasUrl: `https://atlas.thegreatpuzzleproject.com/sala/${encodeURIComponent(normalized.puzzle_slug)}`
      },
      200,
      true
    );
  }

  return jsonResponse({ ok: false, error: `Acción no soportada: ${action}` }, 400, true);
}
