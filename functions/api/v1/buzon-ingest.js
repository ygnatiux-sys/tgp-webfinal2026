/**
 * POST /api/v1/buzon-ingest
 * Buzón privado Multi-Ingesta con Triaje Rápido (1 paso) para lotes grandes + 1-10 capturas WebP.
 * Protegido con Zero Trust (cf-access-jwt-assertion en grafo/atlas) o Bearer COLAB_INGEST_TOKEN.
 *
 * Acciones:
 *  - rooms:     lista salas reales de bento_puzzles_registry
 *  - triage:    1 paso inteligente — corre validador determinista ($0) primero; si ya cumple 100%
 *               (6x12, 009, nivel_certeza, fuente) y no hay capturas, devuelve ficha sin gastar IA.
 *               Si viene texto crudo, JSON libre o capturas, invoca el motor Flash central (SMART -> FAST).
 *  - adapt / validate: alias compatibles hacia la misma lógica
 *  - ingest:    crea sala en bento_puzzles_registry si createRoomIfMissing=true, busca miniaturas
 *               800px en Wikidata/Wikimedia (3s timeout, concurrencia 4) hacia R2_BENTO_MEDIA (tgp-storage),
 *               archiva capturas WebP en R2_PRIVATE_VAULT y graba nodos grounded + aristas aprobado.
 *  - blueprint: guarda propuesta-{sala}-{NNN}_{YYYY-MM-DD}_buzon.md + capturas en R2_PRIVATE_VAULT
 */
import { PRIVATE_JSON_HEADERS, R2_PUBLIC_BASE, isAuthorizedGrafoRequest, jsonResponse } from './_utils.js';
import { embedText768, fetchGeminiWithFallback } from '../../_shared/geminiModels.js';

const TGP_MIND_ALTERNATIVE_GENERATE_URL =
  'https://tgp-mind-alternative-713934653057.us-central1.run.app/generate';
const WIKI_UA = 'TGP-Atlas-Buzon/1.0 (https://thegreatpuzzleproject.com)';

const VALID_TYPES = new Set(['autor', 'obra', 'concepto', 'acontecimiento']);
const VALID_SUBTIPOS = new Set([
  'persona', 'obra', 'lugar', 'hecho', 'institucion', 'concepto_simbolo', 'periodo'
]);
const SUBTIPO_ALIAS_MAP = {
  artefacto: 'obra',
  yacimiento: 'lugar',
  texto_fuente: 'obra',
  concepto: 'concepto_simbolo',
  sistema_conceptual: 'concepto_simbolo',
  dispositivo_tecnico: 'concepto_simbolo',
  metodo: 'concepto_simbolo',
  teoria: 'concepto_simbolo',
  archivo: 'institucion',
  organizacion: 'institucion',
  evento: 'hecho',
  lugar_ccd: 'lugar'
};
const VALID_FUNCIONES_EDITORIALES = new Set([
  'evidencia_material',
  'recepcion_y_mentalidades',
  'bisagra_genealogica',
  'controversia_critica',
  'contexto_filologico'
]);
const MATERIAL_ARTIFACT_RE =
  /\b(artefactos?|dagas?|hachas?|puntas?|brazaletes?|cuentas?|tablillas?|papiros?|estelas?|colgantes?|herramientas?|hojas?|estatuas?|piezas?|vasijas?|monedas?|manuscritos?|c[oó]dices?)\b/i;
const SOCIAL_PLATFORM_RE =
  /\b(quora|tiktok|instagram|reddit|facebook|youtube|twitter|x\.com)\b/i;
const MATCH_STOPWORDS = new Set([
  'de', 'la', 'las', 'los', 'el', 'en', 'y', 'del', 'al', 'un', 'una', 'con', 'por', 'para',
  'artefacto', 'artefactos', 'yacimiento', 'yacimientos', 'pieza', 'piezas', 'objeto', 'objetos',
  'sobre', 'entre', 'desde', 'hacia', 'siglo', 'siglos'
]);

function normalizeLabelKey(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function significantTokens(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !MATCH_STOPWORDS.has(w));
}

function findPossibleExistingMatch(nodeLabel, nodeSlug, roomNodes) {
  if (!Array.isArray(roomNodes) || roomNodes.length === 0) return null;
  const tokens = significantTokens(nodeLabel);
  if (tokens.length === 0) return null;
  const tokenSet = new Set(tokens);

  let best = null;
  let bestScore = 0;
  for (const rn of roomNodes) {
    if (!rn?.slug || rn.slug === nodeSlug) continue;
    const rTokens = significantTokens(rn.label);
    if (rTokens.length === 0) continue;
    const shared = rTokens.filter((t) => tokenSet.has(t));
    if (shared.length === 0) continue;
    const hasDistinctive = shared.some((t) => t.length >= 6);
    if (shared.length >= 2 || hasDistinctive) {
      const score = shared.length * 10 + shared.reduce((a, t) => a + t.length, 0);
      if (score > bestScore) {
        bestScore = score;
        best = { slug: rn.slug, label: rn.label };
      }
    }
  }
  return best;
}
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
const DOMINIO_TO_CATEGORIA_HUB = {
  'mundo-antiguo-y-profundo': 'Arqueología y Mundo Antiguo',
  'sistemas-de-sentido-y-creencia': 'Historia de las Ideas y Religiones',
  'poder-archivo-y-epistemologia': 'Archivo y Epistemología',
  'artes-musica-y-sensibilidad': 'Historia Cultural',
  'ciencia-tecnica-y-soportes': 'Ciencia y Técnica',
  'anomalias-y-fronteras': 'Anomalías y Fronteras'
};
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
  'slug', 'id', 'label', 'nombre', 'etiqueta', 'type', 'tipo', 'subtipo_entidad',
  'wikidata_qid', 'epoch', 'epoca', 'year_start', 'year_end', 'city_name', 'region',
  'lat', 'lng',
  'summary', 'ficha_resumen', 'resumen', 'primary_image_url', 'r2_thumb_key',
  'dominio', 'capa_editorial', 'estatuto_epistemico', 'soporte_evidencia', 'metadata_json'
]);

const STANDARD_EDGE_KEYS = new Set([
  'source_slug', 'source_ref', 'origen', 'source', 'target_slug', 'target_ref',
  'destino', 'target', 'relation_type', 'conector_maestro', 'sub_arista',
  'layer', 'capa', 'relation_label', 'relationLabel', 'relacion', 'nivel_certeza',
  'fuente', 'book_or_source_title', 'citation', 'nota_breve', 'detalle', 'metadata_json'
]);

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function humanizeSlug(slug) {
  return String(slug || '')
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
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
  return { ok: false, error: 'No se encontró un bloque JSON válido.' };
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
  for (const [k, v] of Object.entries(record)) {
    if (!standardKeysSet.has(k) && v !== undefined && v !== null && v !== '') {
      obj[k] = v;
    }
  }
  return obj;
}

function normalizeAndValidate(rawInput, fallbackSala = '', opts = {}) {
  const raw = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const errors = [];
  const warnings = [];
  let proposesNewDomainOrFacet = false;
  const sourceTier = String(opts?.sourceTier || 'auto').trim().toLowerCase();
  const rawInputText = String(opts?.rawText || '');

  const explicitSala = fallbackSala && fallbackSala !== '__new__' ? slugify(fallbackSala) : '';
  const metaTitle = raw.metadata?.grafo ? slugify(raw.metadata.grafo).slice(0, 64) : '';
  const puzzleSlug = explicitSala || slugify(raw.puzzle_slug || raw.sala_puzzle || metaTitle || '');
  if (!puzzleSlug) {
    errors.push('Falta sala_puzzle / puzzle_slug.');
  }

  const rawRootDom = String(raw.dominio || '').trim();
  if (rawRootDom && !VALID_DOMINIOS.has(rawRootDom)) {
    proposesNewDomainOrFacet = true;
    warnings.push(`Dominio propuesto no estándar: "${rawRootDom}".`);
  }
  const rootDominio = VALID_DOMINIOS.has(rawRootDom) ? rawRootDom : null;

  const rawRootCapa = String(raw.capa_editorial || '').trim();
  if (rawRootCapa && !VALID_CAPAS.has(rawRootCapa)) {
    proposesNewDomainOrFacet = true;
    warnings.push(`Capa propuesta no estándar: "${rawRootCapa}".`);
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
    let mappedSub = VALID_SUBTIPOS.has(rawSub)
      ? rawSub
      : SUBTIPO_ALIAS_MAP[rawSub] || 'concepto_simbolo';
    const rawType = String(n.type || '').trim().toLowerCase();
    let mappedType = VALID_TYPES.has(rawType)
      ? rawType
      : SUBTIPO_TO_TYPE[mappedSub] || 'concepto';

    const qid = n.wikidata_qid ? String(n.wikidata_qid).trim().toUpperCase() : null;
    if (qid && !/^Q[0-9]+$/.test(qid)) {
      errors.push(`Nodo[${i}] (${label}): wikidata_qid inválido "${qid}".`);
    }

    const nodeDom = String(n.dominio || '').trim();
    if (nodeDom && !VALID_DOMINIOS.has(nodeDom)) {
      proposesNewDomainOrFacet = true;
      warnings.push(`Nodo "${label}" propone dominio "${nodeDom}".`);
    }
    const dominio = VALID_DOMINIOS.has(nodeDom) ? nodeDom : rootDominio;

    const nodeCapa = String(n.capa_editorial || '').trim();
    if (nodeCapa && !VALID_CAPAS.has(nodeCapa)) {
      proposesNewDomainOrFacet = true;
      warnings.push(`Nodo "${label}" propone capa "${nodeCapa}".`);
    }
    const capaEditorial = VALID_CAPAS.has(nodeCapa) ? nodeCapa : rootCapa;

    const rawEst = String(n.estatuto_epistemico || '').trim();
    if (rawEst && !VALID_ESTATUTOS.has(rawEst)) {
      proposesNewDomainOrFacet = true;
      warnings.push(`Nodo "${label}" propone estatuto "${rawEst}".`);
    }
    const estatuto = VALID_ESTATUTOS.has(rawEst) ? rawEst : 'consenso_documentado';

    const rawSop = String(n.soporte_evidencia || '').trim();
    if (rawSop && !VALID_SOPORTES.has(rawSop)) {
      proposesNewDomainOrFacet = true;
      warnings.push(`Nodo "${label}" propone soporte "${rawSop}".`);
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

    const rawLat =
      n.lat !== null && n.lat !== undefined && n.lat !== '' && Number.isFinite(Number(n.lat))
        ? Number(n.lat)
        : null;
    const rawLng =
      n.lng !== null && n.lng !== undefined && n.lng !== '' && Number.isFinite(Number(n.lng))
        ? Number(n.lng)
        : null;
    const lat = rawLat !== null && rawLat >= -90 && rawLat <= 90 ? rawLat : null;
    const lng = rawLng !== null && rawLng >= -180 && rawLng <= 180 ? rawLng : null;

    const metaObj = parseMetadataObject(n, STANDARD_NODE_KEYS);

    // Guardia determinista ($0): Objeto Material vs. Lugar (preservando lat/lng de procedencia)
    let subtipoSem = String(metaObj.subtipo_sem || rawSub || mappedSub).trim().toLowerCase();
    let finalSoporte = soporte;
    if (MATERIAL_ARTIFACT_RE.test(label) || rawSub === 'artefacto' || subtipoSem === 'artefacto') {
      mappedType = 'obra';
      mappedSub = 'obra'; // D1 CHECK en bento_nodes.subtipo_entidad solo permite 'obra'
      subtipoSem = 'artefacto';
      metaObj.subtipo_sem = 'artefacto';
      if (!finalSoporte) finalSoporte = 'pieza_de_museo';
    } else if (['artefacto', 'persona', 'yacimiento', 'texto_fuente', 'hecho', 'concepto', 'institucion'].includes(subtipoSem)) {
      metaObj.subtipo_sem = subtipoSem;
    }

    // Faceta editorial reutilizable (metadata_json.funcion_editorial)
    const rawFunc = String(metaObj.funcion_editorial || n.funcion_editorial || '').trim().toLowerCase();
    if (VALID_FUNCIONES_EDITORIALES.has(rawFunc)) {
      metaObj.funcion_editorial = rawFunc;
    } else if (metaObj.feed_despacho) {
      metaObj.funcion_editorial = 'recepcion_y_mentalidades';
    } else if (subtipoSem === 'artefacto' || finalSoporte === 'pieza_de_museo') {
      metaObj.funcion_editorial = 'evidencia_material';
    } else {
      metaObj.funcion_editorial = 'bisagra_genealogica';
    }

    nodes.push({
      slug,
      label,
      type: mappedType,
      subtipo_entidad: mappedSub,
      subtipo_sem: subtipoSem,
      wikidata_qid: qid,
      epoch: n.epoch || n.epoca ? String(n.epoch || n.epoca).trim() : null,
      year_start: yearStart,
      year_end: yearEnd,
      city_name: n.city_name ? String(n.city_name).trim() : null,
      region: n.region ? String(n.region).trim() : null,
      lat,
      lng,
      summary:
        n.summary || n.ficha_resumen || n.resumen
          ? String(n.summary || n.ficha_resumen || n.resumen).trim()
          : null,
      primary_image_url: n.primary_image_url ? String(n.primary_image_url).trim() : null,
      r2_thumb_key: n.r2_thumb_key ? String(n.r2_thumb_key).trim() : null,
      dominio,
      capa_editorial: capaEditorial,
      estatuto_epistemico: estatuto,
      soporte_evidencia: finalSoporte,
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
        `Arista[${i}] (${srcSlug}→${tgtSlug}): nivel_certeza "${e.nivel_certeza}" inválido (verificado | interpretacion | hipotesis_alternativa).`
      );
      continue;
    }

    edges.push({ ...candidateEdge, nivel_certeza: nivelCerteza, fuente });
  }

  const suggestedRoomTitle =
    String(
      raw.titulo_sala ||
        raw.room?.titulo ||
        raw.create_room?.titulo ||
        raw.metadata?.grafo ||
        humanizeSlug(puzzleSlug)
    ).trim() || humanizeSlug(puzzleSlug);

  let feedDespacho =
    raw.feed_despacho && typeof raw.feed_despacho === 'object' ? { ...raw.feed_despacho } : null;
  if (!feedDespacho) {
    const firstWithDispatch = nodes.find((n) => n.metadata_json?.feed_despacho);
    if (firstWithDispatch) {
      feedDespacho = { ...firstWithDispatch.metadata_json.feed_despacho };
    }
  }
  if (feedDespacho) {
    let nivel = String(feedDespacho.nivel_fuente || feedDespacho.escalon || 'divulgacion_secundaria')
      .trim()
      .toLowerCase();
    // Guardia determinista de Plataforma / Medio ($0): Quora/TikTok/Reddit/IG/FB/YT/X -> alternativo_o_refrito
    if (sourceTier === 'auto') {
      const platformHaystack = `${feedDespacho.medio || ''} ${feedDespacho.fuente_principal || ''} ${rawInputText}`;
      if (SOCIAL_PLATFORM_RE.test(platformHaystack)) {
        nivel = 'alternativo_o_refrito';
      }
    } else if (
      sourceTier === 'primaria_academica' ||
      sourceTier === 'divulgacion_secundaria' ||
      sourceTier === 'alternativo_o_refrito'
    ) {
      nivel = sourceTier;
    }
    const validNivel =
      nivel === 'primaria_academica' || nivel === 'divulgacion_secundaria' || nivel === 'alternativo_o_refrito'
        ? nivel
        : 'divulgacion_secundaria';
    feedDespacho.nivel_fuente = validNivel;
    feedDespacho.escalon = validNivel;
    const fecha = feedDespacho.fecha_publicacion || feedDespacho.fecha_real || null;
    if (fecha) {
      feedDespacho.fecha_publicacion = String(fecha).trim();
      feedDespacho.fecha_real = String(fecha).trim();
    }
    if (feedDespacho.lo_que_se_dice) {
      feedDespacho.lo_que_se_dice = String(feedDespacho.lo_que_se_dice).trim().slice(0, 260);
    }
    if (feedDespacho.lectura_mentalidades) {
      feedDespacho.lectura_mentalidades = String(feedDespacho.lectura_mentalidades).trim();
    }
    // Asegurar que al menos el nodo principal conserve metadata_json.feed_despacho en D1
    if (nodes.length > 0 && !nodes.some((n) => n.metadata_json?.feed_despacho)) {
      nodes[0].metadata_json = {
        ...(nodes[0].metadata_json || {}),
        feed_despacho: feedDespacho,
        funcion_editorial: nodes[0].metadata_json?.funcion_editorial || 'recepcion_y_mentalidades'
      };
    } else {
      for (const n of nodes) {
        if (n.metadata_json?.feed_despacho) {
          n.metadata_json.feed_despacho = {
            ...n.metadata_json.feed_despacho,
            nivel_fuente: validNivel,
            escalon: validNivel,
            ...(feedDespacho.lectura_mentalidades ? { lectura_mentalidades: feedDespacho.lectura_mentalidades } : {})
          };
        }
      }
    }
  }

  const rawFit = Number(raw.sala_fit_score);
  const salaFitScore =
    Number.isFinite(rawFit) && rawFit >= 1 && rawFit <= 10 ? Math.round(rawFit) : null;
  const salaFitReason = raw.sala_fit_reason ? String(raw.sala_fit_reason).trim().slice(0, 220) : null;

  return {
    ok: errors.length === 0,
    proposesNewDomainOrFacet,
    errors,
    warnings,
    normalized: {
      puzzle_slug: puzzleSlug,
      suggestedRoomTitle,
      sala_fit_score: salaFitScore,
      sala_fit_reason: salaFitReason,
      dominio: rootDominio,
      capa_editorial: rootCapa,
      create_room: raw.create_room || raw.room || null,
      feed_despacho: feedDespacho,
      nodes,
      edges,
      draftEdgesForDisplay
    },
    rawInput: raw
  };
}

async function auditAgainstD1(db, validation, forceNewRoom = false) {
  const { normalized } = validation;
  const roomMeta = normalized.puzzle_slug
    ? await db
        .prepare(`SELECT slug, titulo, estado, dominio FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1`)
        .bind(normalized.puzzle_slug)
        .first()
    : null;

  const existingBySlug = [];
  const existingByQid = [];
  let roomExistingNodes = [];
  if (roomMeta && normalized.puzzle_slug) {
    try {
      const rnRes = await db
        .prepare(
          `SELECT DISTINCT n.slug, n.label
           FROM bento_nodes n
           JOIN bento_edges e ON (e.source_id = n.id OR e.target_id = n.id)
           JOIN bento_edge_puzzles ep ON ep.edge_id = e.id
           WHERE ep.puzzle_slug = ?1`
        )
        .bind(normalized.puzzle_slug)
        .all();
      roomExistingNodes = rnRes?.results || [];
    } catch {
      roomExistingNodes = [];
    }
  }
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

  const roomExists = Boolean(roomMeta) && !forceNewRoom;
  const blockReasons = [];
  if (validation.proposesNewDomainOrFacet) {
    blockReasons.push('Propone Dominio, Capa o Faceta fuera del esquema cerrado.');
  }
  if (!validation.ok) {
    blockReasons.push(...validation.errors);
  }

  // En modo Triaje, si la sala es nueva se puede crear automáticamente al confirmar "Directo al Grafo"
  const canIngestWithAutoRoom = Boolean(validation.ok && !validation.proposesNewDomainOrFacet && normalized.puzzle_slug);
  const canDirectIngest = Boolean(canIngestWithAutoRoom && roomExists);

  const labelBySlug = new Map(normalized.nodes.map((n) => [n.slug, n.label]));
  const displayEdges =
    normalized.draftEdgesForDisplay.length >= normalized.edges.length
      ? normalized.draftEdgesForDisplay
      : normalized.edges;

  return {
    ok: true,
    canDirectIngest,
    canIngestWithAutoRoom,
    roomExists: Boolean(roomMeta),
    roomMeta: roomMeta || null,
    suggestedRoomTitle: roomMeta?.titulo || normalized.suggestedRoomTitle,
    salaFitScore: normalized.sala_fit_score ?? (roomMeta ? 9 : null),
    salaFitReason: normalized.sala_fit_reason || null,
    blockReasons,
    errors: validation.errors,
    warnings: validation.warnings,
    feedDespacho: normalized.feed_despacho || null,
    nodesPreview: normalized.nodes.map((n) => {
      const existsInD1 =
        existingBySlug.includes(n.slug) || (n.wikidata_qid ? existingByQid.includes(n.wikidata_qid) : false);
      return {
        slug: n.slug,
        label: n.label,
        type: n.type,
        subtipo_entidad: n.subtipo_entidad,
        subtipo_sem: n.subtipo_sem || n.metadata_json?.subtipo_sem || n.subtipo_entidad,
        funcion_editorial: n.metadata_json?.funcion_editorial || 'bisagra_genealogica',
        epoch: n.epoch || (n.year_start ? String(n.year_start) : ''),
        wikidata_qid: n.wikidata_qid,
        existsInD1,
        possibleExistingMatch: existsInD1 ? null : findPossibleExistingMatch(n.label, n.slug, roomExistingNodes)
      };
    }),
    edgesPreview: displayEdges.map((e) => ({
      source_label: labelBySlug.get(e.source_slug) || e.source_slug,
      target_label: labelBySlug.get(e.target_slug) || e.target_slug,
      relation_type: e.relation_type,
      sub_arista: e.sub_arista,
      relation_label: e.relation_label,
      nivel_certeza: e.nivel_certeza,
      fuente: e.fuente
    })),
    stats: {
      puzzle_slug: normalized.puzzle_slug,
      dominio: normalized.dominio,
      capa_editorial: normalized.capa_editorial,
      nodesCount: normalized.nodes.length,
      edgesCount: displayEdges.length,
      existingBySlug,
      existingByQid
    }
  };
}

function buildFlashAdaptPrompt(rawText, targetSala, mode = 'archivo', existingRooms = []) {
  const isForcedNew = targetSala === '__new__';
  const cleanSala = !isForcedNew && targetSala ? slugify(targetSala) : '';

  const roomsCatalogText =
    Array.isArray(existingRooms) && existingRooms.length > 0
      ? existingRooms
          .map((r) => `  - "${r.slug}" | ${r.titulo || r.slug} | dominio: ${r.dominio || 'sin definir'}`)
          .join('\n')
      : '  (sin salas listadas)';

  const salaInstruction = cleanSala
    ? `Usa OBLIGATORIAMENTE "sala_puzzle": "${cleanSala}".`
    : isForcedNew
      ? [
          `El usuario pidió evaluar una sala nueva, pero igual calcula "sala_fit_score" (1 a 10) frente a las salas existentes y explica en "sala_fit_reason" por qué encaja o no.`,
          `SALAS EXISTENTES EN D1:\n${roomsCatalogText}`,
          `Define un "sala_puzzle" nuevo y descriptivo en kebab-case y un "titulo_sala" editorial elegante en español.`
        ].join('\n')
      : [
          `REGLA ANTI-PROLIFERACIÓN DE SALAS (TAXATIVA):`,
          `Revisa primero la lista real de SALAS EXISTENTES EN D1:\n${roomsCatalogText}`,
          `- SIEMPRE encaja el lote en una sala existente cuando sea temáticamente compatible (ej. hierro meteorítico o Sanxingdui -> "hierro-celeste-metalurgia-meteoritica" o "arqueosemiotica-material"; NUNCA inventes micro-salas como "metal-extraterrestre-sanxingdui").`,
          `- Calcula "sala_fit_score" (entero de 1 a 10: 6-10 = encaje válido en una Macro-Sala existente, 1-5 = sin encaje claro) y "sala_fit_reason" (máx. 180 caracteres).`,
          `- Si "sala_fit_score" >= 6, usa OBLIGATORIAMENTE el "slug" exacto de esa Macro-Sala existente en "sala_puzzle". Si el contenido también cruza una segunda Macro-Sala existente de la lista, incluyela en "sala_secundaria" (slug exacto o null).`,
          `- Si "sala_fit_score" <= 5, usa "sala_puzzle": "semillero-transito" y propón un nombre corto en "tema_sugerido" (NUNCA inventes micro-salas nuevas).`
        ].join('\n');

  const asksCanonExplicitly = /\bcanon[ _-]?tgp\b/i.test(rawText || '');
  const feedInstruction =
    mode === 'feed'
      ? [
          '4. MODO FEED 2 COL ("feed_despacho") — REGLA DE SOBRIEDAD Y HISTORIA DE LAS MENTALIDADES:',
          '   - PROHIBIDO validar titulares sensacionalistas, clickbait o de misterio (NUNCA escribas frases como "tensiona los límites de la cronología metalúrgica oficial" o "desafía a la ciencia").',
          '   - "reencuadre_tgp" DEBE aportar aclaración técnica/histórica sobria, SIN burla ni tono policíaco.',
          '   - "lectura_mentalidades" (1–2 líneas): lee la afirmación viral o alternativa con respeto analítico como síntoma de Historia de las Mentalidades (qué matriz simbólica, intuición antigua o necesidad contemporánea de sentido activa esa interpretación).',
          '   - Mantén "summary" de cada nodo 100 % limpio (solo síntesis verificable; NUNCA copies "lo_que_se_dice" dentro de "summary").',
          '   - Incluye "feed_despacho" en la raíz Y también dentro de "metadata_json.feed_despacho" del nodo principal, con TODOS estos campos exactos:',
          '     "feed_despacho": {',
          '       "nivel_fuente": "primaria_academica" | "divulgacion_secundaria" | "alternativo_o_refrito",',
          '       "medio": "Nombre del medio, revista, Quora, red o autor",',
          '       "fecha_publicacion": "YYYY-MM-DD o año/mes visible",',
          '       "estado_temporal": "Actual | Viral reciclado | Estudio vigente | Refrito antiguo",',
          '       "lo_que_se_dice": "Cita literal exacta del titular o afirmación central entre comillas (máx. 250 caracteres)",',
          '       "nucleo_verificable": "Dato arqueológico, químico o documental estrictamente comprobable",',
          '       "reencuadre_tgp": "Aclaración técnica/histórica sobria, sin burla ni tono policíaco",',
          '       "lectura_mentalidades": "Lectura respetuosa desde la Historia de las Mentalidades (1–2 líneas)"',
          '     }'
        ].join('\n')
      : '4. Si el insumo ya trae un bloque "feed_despacho", presérvalo en la raíz y en "metadata_json.feed_despacho" del nodo principal.';

  return [
    'Eres el curador ontológico de The Great Puzzle Project (TGP).',
    'Traduce el insumo recibido (texto crudo, ensayo, JSON en formato libre y/o capturas adjuntas) a un ÚNICO objeto JSON RFC 8259 válido que cumpla al 100% el contrato de Cloudflare D1 (migración 009 + ontología 6×12):',
    '',
    salaInstruction,
    '',
    'DIRECTIVAS EDITORIALES ESTRICTAS:',
    `1. "capa_editorial" POR DEFECTO: usa SIEMPRE "archivo_historico" en la raíz y en todos los nodos${asksCanonExplicitly ? ' (salvo donde se pida explícitamente "canon_tgp")' : ' (NO uses "canon_tgp")'}.`,
    '2. NO EMPOBRECER VERBOS ("relation_label"): conserva INTACTO el verbo exacto del informe original (ej. "historiza y critica", "relocaliza al norte", "sigue y depura"), mientras usas "relation_type" y "sub_arista" para el riel global 6×12.',
    '3. PRESERVAR EJES ANALÍTICOS LOCALES ("metadata_json"): guarda cualquier atributo particular (ej. "mecanismo", "legitimidad", "nodo_confusion", "aclaracion_dialogo", "bando_o_equipo", "subsala") dentro de "metadata_json".',
    feedInstruction,
    '5. PROHIBICIÓN ABSOLUTA DE QIDs INVENTADOS: NUNCA adivines ni inventes "wikidata_qid" de memoria. Devuelve SIEMPRE "wikidata_qid": null, salvo que un código "Q..." aparezca escrito LITERALMENTE en el texto pegado por el usuario.',
    '6. COORDENADAS GEOGRÁFICAS ("lat", "lng") Y OBJETOS MATERIALES: cuando un nodo represente un lugar, yacimiento, ciudad o artefacto con procedencia geográfica conocida (ej. Egipto, Anatolia, Sichuan/Sanxingdui, Suiza, Groenlandia, Buenos Aires), completa "lat" y "lng" aproximados en números decimales (ej. 30.99, 104.22). REGLA TAXATIVA: tener coordenadas ("lat"/"lng") indica lugar de hallazgo o procedencia, NUNCA convierte un artefacto ni una persona en type: "lugar". Todo objeto/artefacto material lleva type: "obra" y metadata_json.subtipo_sem: "artefacto".',
    '7. FACETA EDITORIAL ("metadata_json.funcion_editorial"): en TODOS los nodos, asigna en "metadata_json.funcion_editorial" exactamente uno de estos 5 valores: "evidencia_material" | "recepcion_y_mentalidades" | "bisagra_genealogica" | "controversia_critica" | "contexto_filologico".',
    '',
    'VALORES CERRADOS PERMITIDOS EN D1:',
    '- "dominio": "mundo-antiguo-y-profundo" | "sistemas-de-sentido-y-creencia" | "poder-archivo-y-epistemologia" | "artes-musica-y-sensibilidad" | "ciencia-tecnica-y-soportes" | "anomalias-y-fronteras"',
    '- "capa_editorial": "archivo_historico" | "canon_tgp"',
    '- Nodos ("nodos"): slug, label, type (autor|obra|concepto|acontecimiento), subtipo_entidad (persona|obra|lugar|hecho|institucion|concepto_simbolo|periodo), wikidata_qid (SIEMPRE null salvo que figure literal en el insumo), epoch, year_start, year_end, city_name, region, lat (número o null), lng (número o null), summary (<=260 chars), estatuto_epistemico (consenso_documentado|hipotesis_en_disputa|refutado_con_archivo|anomalia_abierta), soporte_evidencia (pieza_de_museo|texto_primario|registro_sonoro_visual|sitio_arqueologico|tradicion_oral), metadata_json.',
    '- Aristas ("aristas") — "relation_type" ES EL CONECTOR MAESTRO EN MAYÚSCULAS y "sub_arista" LA SUB-ARISTA EN MINÚSCULAS:',
    '  * relation_type: "SITUADO_EN"        -> sub_arista: "marco_espacio_tiempo" | "pertenece_a"',
    '  * relation_type: "DERIVA_DE"         -> sub_arista: "autoria_o_fuente" | "genealogia_o_influencia"',
    '  * relation_type: "DESMONTA_A"        -> sub_arista: "refuta_o_corrige" | "rompe_o_polemiza"',
    '  * relation_type: "MUTA_EN"           -> sub_arista: "metamorfosis_soporte" | "reemplaza_o_retoma"',
    '  * relation_type: "RESUENA_CON"       -> sub_arista: "paralelo_mitico_simbolico" | "tecnica_convergente"',
    '  * relation_type: "ENCARNA_HIPOTESIS" -> sub_arista: "simboliza" | "sintoma_de"',
    '  Ejemplo: { "source_slug": "bailly", "target_slug": "rudbeck", "relation_type": "DESMONTA_A", "sub_arista": "refuta_o_corrige", "relation_label": "historiza y critica", "nivel_certeza": "verificado", "fuente": "Bailly, Lettres sur l Atlantide (1779)" }',
    '  nivel_certeza: "verificado" | "interpretacion" | "hipotesis_alternativa". fuente: referencia verificable (nunca vacío).',
    '',
    'Devuelve ÚNICAMENTE el objeto JSON válido.',
    rawText ? `\nINSUMO A TRADUCIR:\n${rawText}` : '\nExtrae entidades y relaciones de las capturas adjuntas.'
  ].join('\n');
}

function stripHallucinatedQids(payload, rawText) {
  if (!payload || typeof payload !== 'object') return payload;
  const literalQids = new Set(
    (String(rawText || '').match(/\bQ[0-9]+\b/gi) || []).map((q) => q.toUpperCase())
  );
  const list = Array.isArray(payload.nodos)
    ? payload.nodos
    : Array.isArray(payload.nodes)
      ? payload.nodes
      : [];
  for (const n of list) {
    if (n && n.wikidata_qid) {
      const q = String(n.wikidata_qid).trim().toUpperCase();
      if (!literalQids.has(q)) {
        n.wikidata_qid = null;
      }
    }
  }
  return payload;
}

async function adaptWithGeminiFlash(env, rawText, captures, targetSala, mode = 'archivo', existingRooms = []) {
  const prompt = buildFlashAdaptPrompt(rawText, targetSala, mode, existingRooms);
  const safeCaptures = Array.isArray(captures) ? captures.slice(0, 10) : [];
  const geminiKey = String(env?.GEMINI_API_KEY || '').trim();

  if (geminiKey) {
    const parts = [{ text: prompt }];
    for (const cap of safeCaptures) {
      const cleanB64 = String(cap?.dataBase64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
      if (cleanB64) {
        parts.push({
          inlineData: { mimeType: cap?.mimeType || 'image/webp', data: cleanB64 }
        });
      }
    }

    const { data, modelUsed } = await fetchGeminiWithFallback(
      env,
      'FAST',
      { contents: [{ role: 'user', parts }] },
      {
        maxOutputTokens: 8192,
        responseMimeType: 'application/json'
      }
    );
    const textOut = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    const extracted = extractJsonFromText(textOut);
    if (!extracted.ok) {
      throw new Error('Gemini Flash no devolvió un bloque JSON válido.');
    }
    return { payload: stripHallucinatedQids(extracted.payload, rawText), engine: `cloudflare-${modelUsed}` };
  }

  const masterKey = String(env?.TGP_MASTER_KEY || env?.VAULT_PIN || '2771').trim();
  const proxyRes = await fetch(TGP_MIND_ALTERNATIVE_GENERATE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-tgp-master-key': masterKey },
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
  return { payload: stripHallucinatedQids(extracted.payload, rawText), engine: 'cloudrun-tgp-mind-alternative' };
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
    await bucket.put(key, bytes, { httpMetadata: { contentType: 'image/webp' } });
    keys.push(key);
  }
  return keys;
}

const NON_HISTORICAL_WIKIDATA_DESC =
  /\b(taxon|species|genus|family of|subfamily|order of|plant|flora|flower|fungus|insect|beetle|moth|bird|fish|mammal|bacteria|virus|especie|g[eé]nero de|familia de|planta|flor|hongo|insecto|ave|pez|mam[ií]fero|desambiguaci[oó]n|disambiguation|wikimedia|category|template|list of|anexo)\b/i;

async function searchVerifiedWikidataQid(node) {
  if (!node?.label) return null;
  const hints = [node.label, node.region || node.city_name || ''].filter(Boolean).join(' ').trim();
  const queries = hints !== node.label ? [node.label, hints] : [node.label];

  for (const lang of ['es', 'en']) {
    for (const q of queries) {
      try {
        const sRes = await fetch(
          `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q)}&language=${lang}&limit=5&format=json`,
          { headers: { 'User-Agent': WIKI_UA }, signal: AbortSignal.timeout(3000) }
        );
        if (!sRes.ok) continue;
        const sData = await sRes.json();
        const items = Array.isArray(sData?.search) ? sData.search : [];
        for (const item of items) {
          const desc = String(item?.description || '').trim();
          if (desc && NON_HISTORICAL_WIKIDATA_DESC.test(desc)) continue;
          if (item?.id && /^Q[0-9]+$/i.test(item.id)) {
            return item.id.toUpperCase();
          }
        }
      } catch {
        continue;
      }
    }
  }
  return null;
}

/**
 * Busca miniatura libre de 800px en Wikidata (P18) / Wikimedia Commons (timeout estricto 3s por paso)
 * y la guarda en el bucket público R2_BENTO_MEDIA (`tgp-storage`) sin sharp.
 * Nunca frena la ingesta: si falla o vence el timeout, devuelve null.
 */
async function resolveAndStoreOpenThumb(node, publicBucket) {
  if (!publicBucket) return null;
  try {
    let imgUrl = null;
    let author = 'Wikimedia Commons';
    let license = 'Wikimedia Commons';

    let targetQid = node.wikidata_qid && /^Q\d+$/i.test(node.wikidata_qid) ? node.wikidata_qid : null;
    if (!targetQid) {
      targetQid = await searchVerifiedWikidataQid(node);
    }

    if (targetQid) {
      const wdRes = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${encodeURIComponent(targetQid)}&property=P18&format=json`,
        { headers: { 'User-Agent': WIKI_UA }, signal: AbortSignal.timeout(3000) }
      );
      if (wdRes.ok) {
        const wdData = await wdRes.json();
        const fileName = wdData?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
        if (fileName) {
          const cRes = await fetch(
            `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(`File:${fileName}`)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800&format=json`,
            { headers: { 'User-Agent': WIKI_UA }, signal: AbortSignal.timeout(3000) }
          );
          if (cRes.ok) {
            const cData = await cRes.json();
            const firstPage = Object.values(cData?.query?.pages || {})[0];
            const info = firstPage?.imageinfo?.[0];
            imgUrl = info?.thumburl || info?.url || null;
            if (info?.extmetadata?.Artist?.value) {
              author = String(info.extmetadata.Artist.value).replace(/<[^>]+>/g, '').trim().slice(0, 120) || author;
            }
            if (info?.extmetadata?.LicenseShortName?.value) {
              license = String(info.extmetadata.LicenseShortName.value).trim().slice(0, 80) || license;
            }
          }
        }
      }
    }

    if (!imgUrl && node.label) {
      const sRes = await fetch(
        `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(node.label)}&gsrnamespace=6&gsrlimit=2&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800&format=json`,
        { headers: { 'User-Agent': WIKI_UA }, signal: AbortSignal.timeout(3000) }
      );
      if (sRes.ok) {
        const sData = await sRes.json();
        for (const p of Object.values(sData?.query?.pages || {})) {
          const info = p?.imageinfo?.[0];
          const cand = info?.thumburl || info?.url;
          if (cand && !/\.(svg|pdf|tif|tiff)$/i.test(cand)) {
            imgUrl = cand;
            if (info?.extmetadata?.Artist?.value) {
              author = String(info.extmetadata.Artist.value).replace(/<[^>]+>/g, '').trim().slice(0, 120) || author;
            }
            if (info?.extmetadata?.LicenseShortName?.value) {
              license = String(info.extmetadata.LicenseShortName.value).trim().slice(0, 80) || license;
            }
            break;
          }
        }
      }
    }

    if (!imgUrl) return null;

    const imgRes = await fetch(imgUrl, {
      headers: { 'User-Agent': WIKI_UA },
      redirect: 'follow',
      signal: AbortSignal.timeout(3000)
    });
    if (!imgRes.ok) return null;
    const ct = (imgRes.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return null;

    const ext = ct.includes('webp') ? 'webp' : ct.includes('png') ? 'png' : 'jpg';
    const key = `vault-media/entidades/${node.slug}.${ext}`;
    const buf = await imgRes.arrayBuffer();
    if (!buf || buf.byteLength === 0) return null;

    await publicBucket.put(key, buf, {
      httpMetadata: {
        contentType: ct.split(';')[0].trim(),
        cacheControl: 'public, max-age=31536000, immutable'
      }
    });

    return {
      r2Key: key,
      publicUrl: `${R2_PUBLIC_BASE}/${key}`,
      author,
      license
    };
  } catch {
    return null;
  }
}

async function resolveThumbsInBatches(nodes, publicBucket, concurrency = 4) {
  const results = new Map();
  if (!publicBucket || !nodes.length) return results;
  for (let i = 0; i < nodes.length; i += concurrency) {
    const slice = nodes.slice(i, i + concurrency);
    const settled = await Promise.allSettled(
      slice.map(async (n) => {
        const res = await resolveAndStoreOpenThumb(n, publicBucket);
        if (res) results.set(n.slug, res);
      })
    );
    void settled;
  }
  return results;
}

function buildFormattedJson(validation) {
  const { normalized } = validation;
  return JSON.stringify(
    {
      sala_puzzle: normalized.puzzle_slug,
      titulo_sala: normalized.suggestedRoomTitle,
      dominio: normalized.dominio,
      capa_editorial: normalized.capa_editorial,
      ...(normalized.feed_despacho ? { feed_despacho: normalized.feed_despacho } : {}),
      nodos: normalized.nodes,
      aristas:
        normalized.draftEdgesForDisplay.length >= normalized.edges.length
          ? normalized.draftEdgesForDisplay
          : normalized.edges
    },
    null,
    2
  );
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

function stripHtmlToCleanText(html) {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|nav|footer|header|aside|iframe|form|button)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/section|\/article)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function extractMetaContent(html, attrName, attrVal) {
  const esc = attrVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(`<meta[^>]+${attrName}=["']${esc}["'][^>]+content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${esc}["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

function extractJsonLdArticle(html) {
  const scripts = [...String(html || '').matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const candidates = [];

  const collectObjects = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(collectObjects);
      return;
    }
    if (Array.isArray(node['@graph'])) {
      node['@graph'].forEach(collectObjects);
    }
    const rawType = node['@type'];
    const types = Array.isArray(rawType) ? rawType : [rawType];
    if (types.some((t) => /Article|NewsArticle|ReportageNewsArticle|BlogPosting/i.test(String(t || '')))) {
      candidates.push(node);
    }
  };

  for (const m of scripts) {
    try {
      const parsed = JSON.parse(m[1].trim());
      collectObjects(parsed);
    } catch {}
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => String(b.articleBody || '').length - String(a.articleBody || '').length);
  const best = candidates[0];

  let imageUrl = '';
  const img = best.image;
  if (typeof img === 'string') imageUrl = img;
  else if (Array.isArray(img) && img.length > 0) {
    imageUrl = typeof img[0] === 'string' ? img[0] : String(img[0]?.url || '');
  } else if (img && typeof img === 'object') {
    imageUrl = String(img.url || img.contentUrl || '');
  }

  const publisher =
    typeof best.publisher === 'string'
      ? best.publisher
      : String(best.publisher?.name || (Array.isArray(best.author) ? best.author[0]?.name : best.author?.name) || '').trim();

  return {
    headline: decodeHtmlEntities(best.headline || best.name || '').trim(),
    description: decodeHtmlEntities(best.description || '').trim(),
    articleBody: decodeHtmlEntities(best.articleBody || '').trim(),
    imageUrl: imageUrl.trim(),
    publisher,
    datePublished: String(best.datePublished || '').slice(0, 10)
  };
}

function detectStandaloneOrPrimaryUrl(rawText) {
  const txt = String(rawText || '').trim();
  if (!txt) return null;
  const match = txt.match(/https?:\/\/[^\s"'<>]+/i);
  if (!match) return null;
  const urlStr = match[0].replace(/[),.;]+$/, '');
  const withoutUrl = txt.replace(match[0], '').trim();
  // Si el usuario pegó solo una URL (o una URL + nota muy corta < 400 chars), debemos leer el artículo real
  if (withoutUrl.length < 400) {
    return { url: urlStr, userNote: withoutUrl };
  }
  return null;
}

async function fetchAndExtractArticleFromUrl(urlStr) {
  let domain = 'el sitio';
  try {
    domain = new URL(urlStr).hostname.replace(/^www\./i, '');
  } catch {
    return { ok: false, domain, reason: 'URL inválida', charsRead: 0 };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const res = await fetch(urlStr, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-AR,es;q=0.9,en;q=0.8'
      }
    });

    if (!res.ok) {
      const reason =
        res.status === 401 || res.status === 403
          ? `acceso bloqueado (HTTP ${res.status})`
          : res.status === 429
            ? 'límite de solicitudes del sitio (HTTP 429)'
            : `error HTTP ${res.status}`;
      return { ok: false, domain, reason, charsRead: 0 };
    }

    const html = await res.text();
    const isAntiBot =
      /cf-browser-verification|Just a moment\.\.\.|Checking your browser|captcha-delivery|Access Denied|enable javascript and cookies/i.test(
        html.slice(0, 6000)
      );

    const ld = extractJsonLdArticle(html);
    const ogTitle = extractMetaContent(html, 'property', 'og:title') || extractMetaContent(html, 'name', 'twitter:title');
    const ogDesc =
      extractMetaContent(html, 'property', 'og:description') ||
      extractMetaContent(html, 'name', 'description') ||
      extractMetaContent(html, 'name', 'twitter:description');
    const ogImage =
      extractMetaContent(html, 'property', 'og:image') ||
      extractMetaContent(html, 'name', 'twitter:image');
    const ogSite = extractMetaContent(html, 'property', 'og:site_name');
    const ogDate = extractMetaContent(html, 'property', 'article:published_time').slice(0, 10);

    const title = ld?.headline || ogTitle || (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim();
    const description = ld?.description || ogDesc || '';
    const publisher = ld?.publisher || ogSite || domain;
    const datePublished = ld?.datePublished || ogDate || '';
    const editorialImageUrl = ld?.imageUrl || ogImage || '';

    let bodyText = ld?.articleBody || '';
    if (bodyText.length < 400) {
      const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
      const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
      const targetHtml = articleMatch?.[1] || mainMatch?.[1] || html;
      const pMatches = [...targetHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
        .map((m) => stripHtmlToCleanText(m[1]))
        .filter((p) => p.length >= 35);
      const joinedP = pMatches.join('\n\n');
      const fallbackClean = joinedP.length >= 250 ? joinedP : stripHtmlToCleanText(targetHtml);
      if (fallbackClean.length > bodyText.length) {
        bodyText = fallbackClean;
      }
    }

    const combinedText = [
      title ? `Título: ${title}` : '',
      publisher ? `Medio: ${publisher} (${domain})` : `Fuente: ${domain}`,
      datePublished ? `Fecha: ${datePublished}` : '',
      `URL: ${urlStr}`,
      description && !bodyText.includes(description.slice(0, 60)) ? `Bajada: ${description}` : '',
      '',
      bodyText
    ]
      .filter(Boolean)
      .join('\n')
      .trim();

    const cleanBodyChars = bodyText.trim().length;
    if (cleanBodyChars < 400) {
      const reason = isAntiBot
        ? 'acceso bloqueado / protección anti-bot'
        : `texto insuficiente (${cleanBodyChars} caracteres extraídos)`;
      return { ok: false, domain, reason, charsRead: cleanBodyChars };
    }

    return {
      ok: true,
      domain,
      publisher,
      title,
      datePublished,
      editorialImageUrl: editorialImageUrl && /^https?:\/\//i.test(editorialImageUrl) ? editorialImageUrl : '',
      extractedText: combinedText.slice(0, 14000),
      charsRead: cleanBodyChars
    };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'tiempo de espera agotado' : 'no se pudo conectar al sitio';
    return { ok: false, domain, reason, charsRead: 0 };
  } finally {
    clearTimeout(timer);
  }
}

async function findTopCandidateRoomsViaVectorize(env, rawText, allRooms) {
  const macroRooms = (allRooms || []).filter((r) => r.slug && r.slug !== 'semillero-transito');
  if (!macroRooms.length) return [];
  if (!env?.VECTORIZE_GRAFO || !rawText) return macroRooms;

  try {
    const vec = await embedText768(env, rawText.slice(0, 3000), 'RETRIEVAL_QUERY', 8000);
    if (!vec) return macroRooms;
    const qRes = await env.VECTORIZE_GRAFO.query(vec, {
      topK: 3,
      filter: { kind: 'room' },
      returnMetadata: 'all'
    });
    const matches = Array.isArray(qRes?.matches) ? qRes.matches : [];
    if (!matches.length) return macroRooms;

    const bySlug = new Map(macroRooms.map((r) => [r.slug, r]));
    const top = [];
    for (const m of matches) {
      const slug = String(m?.metadata?.slug || String(m?.id || '').replace(/^room:/, '')).trim();
      const found = bySlug.get(slug);
      if (found && !top.some((x) => x.slug === found.slug)) {
        top.push({ ...found, vectorScore: Number(m.score || 0) });
      }
    }
    return top.length > 0 ? top : macroRooms;
  } catch {
    return macroRooms;
  }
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

  const action = String(body?.action || 'triage').trim().toLowerCase();

  // 0. ROOMS: listar salas reales de D1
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
  const forceNewRoom = targetSala === '__new__';
  const mode = body?.mode === 'feed' ? 'feed' : 'archivo';
  const captures = Array.isArray(body?.captures) ? body.captures.slice(0, 10) : [];
  const originalRawText = String(body?.originalRawText || '').trim();

  // 1. TRIAJE EN 1 PASO (determinista $0 primero -> fallback automático a Gemini 2.5 Flash)
  if (action === 'triage' || action === 'adapt') {
    const rawText = String(body?.rawText || '').trim();
    if (!rawText && captures.length === 0) {
      return jsonResponse({ ok: false, error: 'Pegá un texto/JSON o adjuntá al menos 1 captura.' }, 400, true);
    }

    // Camino $0: solo en 'triage' cuando no hay capturas nuevas y el texto ya es JSON 100% válido
    if (action === 'triage' && captures.length === 0 && rawText) {
      const ext = extractJsonFromText(rawText);
      if (ext.ok) {
        const detVal = normalizeAndValidate(ext.payload, targetSala);
        if (detVal.ok && !detVal.proposesNewDomainOrFacet) {
          const preview = await auditAgainstD1(db, detVal, forceNewRoom);
          return jsonResponse(
            {
              ok: true,
              action: 'triage',
              usedAi: false,
              engine: 'deterministic-zero-cost',
              adaptedJson: buildFormattedJson(detVal),
              preview
            },
            200,
            true
          );
        }
      }
    }

    // Camino Flash automático: consultar salas reales en D1 para frenar proliferación de salas
    try {
      const roomsRes = await db
        .prepare(
          `SELECT slug, titulo, dominio
           FROM bento_puzzles_registry
           ORDER BY CASE WHEN estado = 'publicado' THEN 0 ELSE 1 END, titulo ASC`
        )
        .all();
      const existingRooms = roomsRes?.results || [];

      const { payload: adaptedPayload, engine } = await adaptWithGeminiFlash(
        env,
        rawText,
        captures,
        targetSala,
        mode,
        existingRooms
      );
      const validation = normalizeAndValidate(adaptedPayload, targetSala, {
        rawText,
        sourceTier: body?.sourceTier || 'auto'
      });
      const preview = await auditAgainstD1(db, validation, forceNewRoom);

      return jsonResponse(
        {
          ok: true,
          action,
          usedAi: true,
          engine,
          adaptedJson: buildFormattedJson(validation),
          preview
        },
        200,
        true
      );
    } catch (err) {
      return jsonResponse(
        { ok: false, error: `Error en Triaje con Flash: ${err?.message || 'Fallo desconocido'}` },
        500,
        true
      );
    }
  }

  // 2. ACCIONES SOBRE JSON YA ESTRUCTURADO O CORRIDA ÚNICA 1-CLIC: publish_auto | validate | blueprint | ingest
  const isAutoPublish = action === 'publish_auto';
  let parsedPayload = body?.payload || null;
  let usedAiInAuto = false;
  let engineUsedInAuto = 'deterministic-zero-cost';
  let allExistingRooms = [];
  let effectiveRawText = String(body?.rawText || '').trim();
  let articleReadMeta = null;

  if (isAutoPublish) {
    if (!effectiveRawText && captures.length === 0) {
      return jsonResponse({ ok: false, semaforo: 'rojo', error: 'Pegá un enlace, texto o adjuntá al menos una imagen.' }, 400, true);
    }

    // FASE 1B-FIX: Si el insumo es una URL (sin texto largo pegado), leer HTML real ANTES de llamar a IA
    const detectedUrlObj = captures.length === 0 ? detectStandaloneOrPrimaryUrl(effectiveRawText) : null;
    if (detectedUrlObj) {
      const fetched = await fetchAndExtractArticleFromUrl(detectedUrlObj.url);
      if (!fetched.ok) {
        return jsonResponse(
          {
            ok: false,
            semaforo: 'rojo',
            error: `No pude leer el contenido de ${fetched.domain} (${fetched.reason}). No se guardó nada en el grafo. Copiá y pegá el texto de la nota.`,
            fetchStats: { domain: fetched.domain, charsRead: fetched.charsRead, reason: fetched.reason }
          },
          422,
          true
        );
      }
      effectiveRawText = detectedUrlObj.userNote
        ? `${detectedUrlObj.userNote}\n\n${fetched.extractedText}`
        : fetched.extractedText;
      articleReadMeta = {
        domain: fetched.domain,
        publisher: fetched.publisher,
        charsRead: fetched.charsRead,
        editorialImageUrl: fetched.editorialImageUrl,
        hasEditorialPhoto: Boolean(fetched.editorialImageUrl)
      };
    }

    const roomsRes = await db
      .prepare(
        `SELECT slug, titulo, dominio, estado
         FROM bento_puzzles_registry
         ORDER BY CASE WHEN estado = 'publicado' THEN 0 ELSE 1 END, titulo ASC`
      )
      .all();
    allExistingRooms = roomsRes?.results || [];

    if (!parsedPayload && captures.length === 0 && effectiveRawText) {
      const ext = extractJsonFromText(effectiveRawText);
      if (ext.ok) {
        const detVal = normalizeAndValidate(ext.payload, targetSala);
        if (detVal.ok && !detVal.proposesNewDomainOrFacet) {
          parsedPayload = ext.payload;
        }
      }
    }

    if (!parsedPayload) {
      try {
        const candidateRooms = targetSala
          ? allExistingRooms.filter((r) => r.slug === targetSala)
          : await findTopCandidateRoomsViaVectorize(env, effectiveRawText, allExistingRooms);
        const { payload: adaptedPayload, engine } = await adaptWithGeminiFlash(
          env,
          effectiveRawText,
          captures,
          targetSala,
          mode,
          candidateRooms.length ? candidateRooms : allExistingRooms
        );
        parsedPayload = adaptedPayload;
        usedAiInAuto = true;
        engineUsedInAuto = engine || 'cloudflare-fast';
      } catch (err) {
        return jsonResponse(
          { ok: false, semaforo: 'rojo', error: `No se pudo procesar el contenido: ${err?.message || 'error interno'}` },
          500,
          true
        );
      }
    }
  } else if (!parsedPayload && body?.rawText) {
    const ext = extractJsonFromText(body.rawText);
    if (!ext.ok) {
      return jsonResponse(
        { ok: false, error: `${ext.error} Usá "Procesar y publicar" para analizar texto libre.` },
        400,
        true
      );
    }
    parsedPayload = ext.payload;
  }
  if (!parsedPayload) {
    return jsonResponse({ ok: false, error: 'Ingresá un texto o contenido válido.' }, 400, true);
  }

  const validation = normalizeAndValidate(parsedPayload, targetSala, {
    rawText: String(body?.rawText || ''),
    sourceTier: body?.sourceTier || 'auto'
  });
  const { normalized } = validation;
  const audit = await auditAgainstD1(db, validation, forceNewRoom);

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
      `- **Origen:** PWA Triaje Multi-Ingesta (/tgp-app/buzon-ingesta)`,
      `- **Dominio:** \`${normalized.dominio || 'por definir'}\` · **Capa:** \`${normalized.capa_editorial}\``,
      `- **Nodos:** ${normalized.nodes.length} · **Aristas:** ${normalized.edges.length}`,
      evidenceKeys.length > 0
        ? `- **Evidencias privadas (tgp-private-vault):**\n${evidenceKeys.map((k) => `  - \`${k}\``).join('\n')}`
        : '- **Evidencias privadas:** ninguna adjunta',
      '',
      '## Diagnóstico de triaje',
      audit.blockReasons.length > 0
        ? audit.blockReasons.map((r) => `- ${r}`).join('\n')
        : '- Validación completa (dejado en espera por decisión editorial).',
      '',
      '## JSON estructurado para D1',
      '```json',
      JSON.stringify(validation.rawInput, null, 2),
      '```',
      ''
    ];

    if (originalRawText && originalRawText !== String(body?.rawText || '').trim()) {
      mdSections.push('## Respaldo del texto crudo original', '```text', originalRawText, '```', '');
    }

    await bucket.put(bpKey, mdSections.join('\n'), {
      httpMetadata: { contentType: 'text/markdown; charset=utf-8' }
    });

    return jsonResponse({ ok: true, action: 'blueprint', key: bpKey, evidenceKeys }, 200, true);
  }

  if (action === 'ingest' || isAutoPublish) {
    const createRoomIfMissing = isAutoPublish ? false : Boolean(body?.createRoomIfMissing);
    const newRoomEstado = 'publicado';
    let customRoomTitle = String(body?.roomTitle || normalized.suggestedRoomTitle || humanizeSlug(normalized.puzzle_slug)).trim();
    let temaSugerido = String(parsedPayload?.tema_sugerido || '').trim().slice(0, 140) || null;
    let secondaryRoomSlug = null;

    if (!validation.ok || validation.proposesNewDomainOrFacet) {
      return jsonResponse(
        {
          ok: false,
          error: 'No se pudo publicar: faltan datos obligatorios o la estructura contiene errores.',
          blockReasons: audit.blockReasons
        },
        400,
        true
      );
    }

    // REGLA ANTI-PROLIFERACIÓN (FASE 1B): en publish_auto JAMÁS crear micro-salas nuevas
    const ingestWarnings = [];
    if (isAutoPublish) {
      const validMacroSlugs = new Set(
        allExistingRooms.filter((r) => r.slug !== 'semillero-transito').map((r) => r.slug)
      );
      const fitScoreRaw = Number(parsedPayload?.sala_fit_score);
      const hasExplicitScore = Number.isFinite(fitScoreRaw) && fitScoreRaw > 0;
      const roomIsExistingMacro = validMacroSlugs.has(normalized.puzzle_slug);
      const explicitTargetSelected = Boolean(targetSala && validMacroSlugs.has(targetSala));

      if (!explicitTargetSelected && (!roomIsExistingMacro || (hasExplicitScore && fitScoreRaw <= 5))) {
        if (!temaSugerido && normalized.puzzle_slug && normalized.puzzle_slug !== 'semillero-transito') {
          temaSugerido = customRoomTitle || humanizeSlug(normalized.puzzle_slug);
        }
        normalized.puzzle_slug = 'semillero-transito';
        customRoomTitle = 'Semillero / Tránsito';
        ingestWarnings.push(
          `Derivado a Semillero / Tránsito${temaSugerido ? ` (tema sugerido: ${temaSugerido})` : ''}.`
        );
      } else {
        const candSec = slugify(parsedPayload?.sala_secundaria || '');
        if (candSec && candSec !== normalized.puzzle_slug && validMacroSlugs.has(candSec)) {
          secondaryRoomSlug = candSec;
        }
      }
    }

    if (!isAutoPublish && !audit.roomExists && !createRoomIfMissing) {
      return jsonResponse(
        {
          ok: false,
          error: `La sala "${normalized.puzzle_slug}" todavía no existe.`
        },
        400,
        true
      );
    }

    if (!Array.isArray(normalized.nodes) || normalized.nodes.length === 0) {
      return jsonResponse(
        { ok: false, error: 'No se detectaron entidades válidas para publicar.' },
        400,
        true
      );
    }

    const batchId = randomShortId();
    const nodosEsperados = normalized.nodes.length;
    const aristasEsperadas = Array.isArray(normalized.edges) ? normalized.edges.length : 0;

    let evidenceKeys = [];
    const mediosLicencia = [];
    if (articleReadMeta?.editorialImageUrl) {
      mediosLicencia.push({
        url: articleReadMeta.editorialImageUrl,
        fuente_credito: articleReadMeta.publisher || articleReadMeta.domain,
        estado_licencia: 'prensa_restringida',
        visibilidad_maxima: 'solo_privada'
      });
    }
    try {
      evidenceKeys = await uploadCapturesToPrivateVault(env.R2_PRIVATE_VAULT, captures, batchId);
      const pressCredit = String(
        articleReadMeta?.publisher || parsedPayload?.feed_despacho?.medio || 'Prensa / Captura privada'
      ).trim();
      for (const evKey of evidenceKeys) {
        mediosLicencia.push({
          key: evKey,
          fuente_credito: pressCredit,
          estado_licencia: 'prensa_restringida',
          visibilidad_maxima: 'solo_privada'
        });
      }
    } catch {
      ingestWarnings.push('No se pudieron adjuntar las imágenes originales.');
    }
    const primaryEvidenceKey = evidenceKeys[0] || null;

    let roomCreated = false;
    let roomEstado = 'publicado';
    if (isAutoPublish && normalized.puzzle_slug === 'semillero-transito') {
      await db
        .prepare(
          `INSERT OR IGNORE INTO bento_puzzles_registry (
             slug, titulo, descripcion, categoria_hub, estado, vista_sugerida, dominio, updated_at
           ) VALUES ('semillero-transito', 'Semillero / Tránsito', 'Sala transitoria para ingresos sin Macro-Sala asignada.', 'Archivo Editorial', 'borrador', 'mapa_mental', NULL, datetime('now'))`
        )
        .run();
      roomEstado = 'borrador';
    } else if (!audit.roomExists && createRoomIfMissing) {
      const categoriaHub = DOMINIO_TO_CATEGORIA_HUB[normalized.dominio || ''] || 'Historia de las Ideas';
      await db
        .prepare(
          `INSERT OR IGNORE INTO bento_puzzles_registry (
             slug, titulo, descripcion, categoria_hub, estado, vista_sugerida, dominio, updated_at
           ) VALUES (?1, ?2, ?3, ?4, ?5, 'mapa_mental', ?6, datetime('now'))`
        )
        .bind(
          normalized.puzzle_slug,
          customRoomTitle,
          `Sala creada automáticamente (${normalized.nodes.length} entidades).`,
          categoriaHub,
          newRoomEstado,
          normalized.dominio
        )
        .run();
      roomCreated = true;
    } else {
      const roomRow = await db
        .prepare(`SELECT estado, titulo FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1`)
        .bind(normalized.puzzle_slug)
        .first();
      if (roomRow?.estado) roomEstado = roomRow.estado;
      if (roomRow?.titulo) customRoomTitle = roomRow.titulo;
      if (roomEstado === 'borrador' && normalized.puzzle_slug !== 'semillero-transito') {
        ingestWarnings.push(`La sala "${customRoomTitle}" está en borrador.`);
      }
    }

    // FASE 1A: Resolver deduplicación y guardar PRIMERO en D1 (100% desacoplado de thumbnails Wikimedia)
    const nodesNeedingThumb = [];
    const existingRowBySlug = new Map();
    const nodesByTypeCache = new Map();

    async function findExistingByNormalizedLabel(label, type) {
      const targetKey = normalizeLabelKey(label);
      if (!targetKey || !type) return null;
      let rows = nodesByTypeCache.get(type);
      if (!rows) {
        const res = await db
          .prepare(
            `SELECT id, slug, label, metadata_json, r2_thumb_key, primary_image_url
             FROM bento_nodes
             WHERE type = ?1`
          )
          .bind(type)
          .all();
        rows = res?.results || [];
        nodesByTypeCache.set(type, rows);
      }
      return rows.find((r) => normalizeLabelKey(r.label) === targetKey) || null;
    }

    for (const n of normalized.nodes) {
      let existing = null;
      if (n.wikidata_qid) {
        existing = await db
          .prepare(`SELECT id, slug, metadata_json, r2_thumb_key, primary_image_url FROM bento_nodes WHERE wikidata_qid = ?1 LIMIT 1`)
          .bind(n.wikidata_qid)
          .first();
      }
      if (!existing) {
        existing = await db
          .prepare(`SELECT id, slug, metadata_json, r2_thumb_key, primary_image_url FROM bento_nodes WHERE slug = ?1 LIMIT 1`)
          .bind(n.slug)
          .first();
      }
      if (!existing) {
        existing = await findExistingByNormalizedLabel(n.label, n.type);
      }
      if (existing) existingRowBySlug.set(n.slug, existing);
      const hasThumb = Boolean(n.r2_thumb_key || n.primary_image_url || existing?.r2_thumb_key || existing?.primary_image_url);
      if (!hasThumb) {
        nodesNeedingThumb.push(n);
      }
    }

    const resolvedIdBySlug = new Map();
    const resolvedIdByCleanSlug = new Map();
    const resolvedIdByNormLabel = new Map();
    const canonicalSlugByInput = new Map();
    const persistedNodeIds = [];
    const persistedEdgeIds = [];
    const persistedNodesMeta = [];
    let nodesUpserted = 0;
    let edgesUpserted = 0;
    let sqlFailureMsg = '';

    try {
      for (const n of normalized.nodes) {
        const existing = existingRowBySlug.get(n.slug) || null;
        const nodeId = existing?.id || `node-buzon-${n.slug}`;
        const canonicalSlug = existing?.slug || n.slug;
        canonicalSlugByInput.set(n.slug, canonicalSlug);

        const initialR2Key = n.r2_thumb_key || null;
        const initialImgUrl = n.primary_image_url || null;
        const hasAnyThumb = Boolean(initialR2Key || initialImgUrl || existing?.r2_thumb_key || existing?.primary_image_url);
        const needsCuraduria = hasAnyThumb ? 0 : 1;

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
              const mergedObj = { ...prevObj, ...mergedMeta };
              if (prevObj.feed_despacho && mergedMeta.feed_despacho) {
                mergedObj.feed_despacho = { ...prevObj.feed_despacho, ...mergedMeta.feed_despacho };
              }
              finalMetaStr = JSON.stringify(mergedObj);
            } catch {}
          }
          await db
            .prepare(
              `UPDATE bento_nodes
               SET label = COALESCE(NULLIF(TRIM(label), ''), ?2),
                   summary = COALESCE(NULLIF(TRIM(summary), ''), ?3),
                   epoch = COALESCE(NULLIF(TRIM(epoch), ''), ?4),
                   year_start = COALESCE(year_start, ?5),
                   year_end = COALESCE(year_end, ?6),
                   city_name = COALESCE(NULLIF(TRIM(city_name), ''), ?7),
                   region = COALESCE(NULLIF(TRIM(region), ''), ?8),
                   dominio = COALESCE(NULLIF(TRIM(dominio), ''), ?9),
                   capa_editorial = COALESCE(NULLIF(TRIM(capa_editorial), ''), ?10),
                   estatuto_epistemico = COALESCE(NULLIF(TRIM(estatuto_epistemico), ''), ?11),
                   soporte_evidencia = COALESCE(NULLIF(TRIM(soporte_evidencia), ''), ?12),
                   evidencia_r2_key = COALESCE(NULLIF(TRIM(evidencia_r2_key), ''), ?13),
                   metadata_json = COALESCE(?14, metadata_json),
                   r2_thumb_key = COALESCE(NULLIF(TRIM(r2_thumb_key), ''), ?15),
                   primary_image_url = COALESCE(NULLIF(TRIM(primary_image_url), ''), ?16),
                   imagen_requiere_curaduria = CASE WHEN COALESCE(NULLIF(TRIM(r2_thumb_key), ''), NULLIF(TRIM(primary_image_url), ''), ?15, ?16) IS NOT NULL THEN 0 ELSE imagen_requiere_curaduria END,
                   lat = COALESCE(lat, ?17),
                   lng = COALESCE(lng, ?18),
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
              finalMetaStr,
              initialR2Key,
              initialImgUrl,
              n.lat ?? null,
              n.lng ?? null
            )
            .run();
        } else {
          const nodeEstatuto = isAutoPublish ? 'semilla_chat' : 'canonico';
          await db
            .prepare(
              `INSERT INTO bento_nodes (
                 id, slug, label, type, subtipo_entidad, wikidata_qid,
                 summary, epoch, year_start, year_end, city_name, region, lat, lng,
                 dominio, capa_editorial, estatuto_epistemico, soporte_evidencia,
                 evidencia_r2_key, metadata_json, r2_thumb_key, primary_image_url,
                 imagen_requiere_curaduria, estatuto_grafo, status, actualizado_en
               ) VALUES (
                 ?1, ?2, ?3, ?4, ?5, ?6,
                 ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14,
                 ?15, ?16, ?17, ?18,
                 ?19, ?20, ?21, ?22,
                 ?23, ?24, 'grounded', datetime('now')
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
              n.lat ?? null,
              n.lng ?? null,
              n.dominio,
              n.capa_editorial,
              n.estatuto_epistemico,
              n.soporte_evidencia,
              primaryEvidenceKey,
              metaJsonStr || '{}',
              initialR2Key,
              initialImgUrl,
              needsCuraduria,
              nodeEstatuto
            )
            .run();
        }

        resolvedIdBySlug.set(n.slug, nodeId);
        resolvedIdByCleanSlug.set(slugify(n.slug), nodeId);
        resolvedIdByNormLabel.set(normalizeLabelKey(n.label), nodeId);
        persistedNodeIds.push(nodeId);
        persistedNodesMeta.push({
          id: nodeId,
          slug: canonicalSlug,
          label: n.label,
          type: n.type,
          epoch: n.epoch || null,
          summary: (n.summary || '').slice(0, 220)
        });
        nodesUpserted++;
      }

      async function resolveEndpointNodeId(rawRef) {
        const ref = String(rawRef || '').trim();
        if (!ref) return null;
        if (resolvedIdBySlug.has(ref)) return resolvedIdBySlug.get(ref);
        const clean = slugify(ref);
        if (clean && resolvedIdByCleanSlug.has(clean)) return resolvedIdByCleanSlug.get(clean);
        const norm = normalizeLabelKey(ref);
        if (norm && resolvedIdByNormLabel.has(norm)) return resolvedIdByNormLabel.get(norm);

        const bySlug = await db
          .prepare(`SELECT id, slug FROM bento_nodes WHERE slug = ?1 OR slug = ?2 OR id = ?1 LIMIT 1`)
          .bind(ref, clean || ref)
          .first();
        if (bySlug?.id) {
          resolvedIdBySlug.set(ref, bySlug.id);
          if (bySlug.slug) canonicalSlugByInput.set(ref, bySlug.slug);
          return bySlug.id;
        }
        return null;
      }

      for (const e of normalized.edges) {
        const sourceId = await resolveEndpointNodeId(e.source_slug);
        const targetId = await resolveEndpointNodeId(e.target_slug);
        if (!sourceId || !targetId) {
          const missingPart = !sourceId && !targetId
            ? `origen "${e.source_slug}" y destino "${e.target_slug}"`
            : !sourceId
              ? `origen "${e.source_slug}"`
              : `destino "${e.target_slug}"`;
          ingestWarnings.push(`Arista omitida (${e.source_slug} → ${e.target_slug}): no se encontró ${missingPart} en el lote ni en D1.`);
          continue;
        }
        if (sourceId === targetId) {
          ingestWarnings.push(`Vínculo reflexivo omitido (${e.source_slug} → ${e.target_slug}).`);
          continue;
        }

        const srcSlugCanonical = canonicalSlugByInput.get(e.source_slug) || slugify(e.source_slug);
        const tgtSlugCanonical = canonicalSlugByInput.get(e.target_slug) || slugify(e.target_slug);
        const edgeId = `edge-buzon-${srcSlugCanonical}-${e.relation_type.toLowerCase()}-${tgtSlugCanonical}`.slice(0, 120);
        const category = e.layer === 'analogica' ? 'ANALOGICA' : 'ANALITICA';
        const edgeMetaStr = e.metadata_json ? JSON.stringify(e.metadata_json) : '{}';

        const edgeEstatuto = isAutoPublish ? 'semilla_chat' : 'canonico';
        await db
          .prepare(
            `INSERT INTO bento_edges (
               id, source_id, target_id, layer, category, relation_type, sub_arista,
               relation_label, nivel_certeza, book_or_source_title, evidence_note, metadata_json, estado_revision, estatuto_grafo
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'aprobado', ?13)
             ON CONFLICT(id) DO UPDATE SET
               sub_arista = excluded.sub_arista,
               relation_label = excluded.relation_label,
               nivel_certeza = excluded.nivel_certeza,
               book_or_source_title = excluded.book_or_source_title,
               evidence_note = COALESCE(excluded.evidence_note, bento_edges.evidence_note),
               metadata_json = CASE WHEN excluded.metadata_json != '{}' THEN excluded.metadata_json ELSE bento_edges.metadata_json END,
               estado_revision = CASE WHEN bento_edges.estado_revision = 'aprobado' THEN 'aprobado' ELSE excluded.estado_revision END`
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
            edgeMetaStr,
            edgeEstatuto
          )
          .run();

        await db
          .prepare(`INSERT OR IGNORE INTO bento_edge_puzzles (edge_id, puzzle_slug) VALUES (?1, ?2)`)
          .bind(edgeId, normalized.puzzle_slug)
          .run();
        if (secondaryRoomSlug) {
          await db
            .prepare(`INSERT OR IGNORE INTO bento_edge_puzzles (edge_id, puzzle_slug) VALUES (?1, ?2)`)
            .bind(edgeId, secondaryRoomSlug)
            .run();
        }
        persistedEdgeIds.push(edgeId);
        edgesUpserted++;
      }

      // PROHIBIR ENTIDADES HUÉRFANAS INVISIBLES EN RASERO (0 vínculos en la sala)
      if (isAutoPublish && edgesUpserted === 0 && persistedNodeIds.length > 0) {
        let anchorSrc = persistedNodeIds[0];
        let anchorTgt = persistedNodeIds.length >= 2 ? persistedNodeIds[1] : null;
        let anchorLabel = 'se vincula en la nota con';

        if (!anchorTgt) {
          const roomHub = await db
            .prepare(
              `SELECT e.source_id AS nid, COUNT(*) AS deg
               FROM bento_edge_puzzles ep
               JOIN bento_edges e ON e.id = ep.edge_id
               WHERE ep.puzzle_slug = ?1 AND e.source_id != ?2
               GROUP BY e.source_id
               ORDER BY deg DESC
               LIMIT 1`
            )
            .bind(normalized.puzzle_slug, anchorSrc)
            .first();
          if (roomHub?.nid) {
            anchorTgt = roomHub.nid;
            anchorLabel = 'se asocia temáticamente en la sala con';
          }
        }

        if (anchorSrc && anchorTgt && anchorSrc !== anchorTgt) {
          const anchorEdgeId = `edge-buzon-anchor-${slugify(anchorSrc).slice(0, 42)}-${slugify(anchorTgt).slice(0, 42)}`.slice(0, 120);
          const fuenteAnchor = articleReadMeta?.publisher || articleReadMeta?.domain || 'Nota ingresada';
          await db
            .prepare(
              `INSERT INTO bento_edges (
                 id, source_id, target_id, layer, category, relation_type, sub_arista,
                 relation_label, nivel_certeza, book_or_source_title, evidence_note, metadata_json, estado_revision, estatuto_grafo
               ) VALUES (?1, ?2, ?3, 'analogica', 'ANALOGICA', 'RESUENA_CON', 'paralelo_mitico_simbolico', ?4, 'interpretacion', ?5, 'Vínculo automático de anclaje en sala.', '{}', 'aprobado', 'semilla_chat')
               ON CONFLICT(id) DO NOTHING`
            )
            .bind(anchorEdgeId, anchorSrc, anchorTgt, anchorLabel, fuenteAnchor)
            .run();
          await db
            .prepare(`INSERT OR IGNORE INTO bento_edge_puzzles (edge_id, puzzle_slug) VALUES (?1, ?2)`)
            .bind(anchorEdgeId, normalized.puzzle_slug)
            .run();
          persistedEdgeIds.push(anchorEdgeId);
          edgesUpserted++;
        } else {
          ingestWarnings.push('La entidad quedó sola en la sala; agregá una segunda entidad para enlazarla.');
        }
      }
    } catch (sqlErr) {
      sqlFailureMsg = sqlErr?.message || String(sqlErr);
      ingestWarnings.push(`Error SQL durante la escritura en D1: ${sqlFailureMsg}`);
    }

    // FASE 1A: Thumbnails desacoplados (timeout global 8s, jamás bloquean ni abortan la ingesta)
    let thumbsResolved = 0;
    let thumbsPending = 0;
    if (!sqlFailureMsg && nodesNeedingThumb.length > 0 && env.R2_BENTO_MEDIA) {
      try {
        const fetchedThumbs = await Promise.race([
          resolveThumbsInBatches(nodesNeedingThumb, env.R2_BENTO_MEDIA, 4),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout global 8s en thumbnails')), 8000))
        ]);
        for (const n of nodesNeedingThumb) {
          const thumb = fetchedThumbs.get(n.slug) || null;
          const nodeId = resolvedIdBySlug.get(n.slug);
          if (thumb && nodeId) {
            await db
              .prepare(
                `UPDATE bento_nodes
                 SET r2_thumb_key = COALESCE(NULLIF(TRIM(r2_thumb_key), ''), ?2),
                     primary_image_url = COALESCE(NULLIF(TRIM(primary_image_url), ''), ?3),
                     img_autor = COALESCE(NULLIF(TRIM(img_autor), ''), ?4),
                     img_licencia = COALESCE(NULLIF(TRIM(img_licencia), ''), ?5),
                     imagen_requiere_curaduria = 0,
                     actualizado_en = datetime('now')
                 WHERE id = ?1`
              )
              .bind(nodeId, thumb.r2Key || null, thumb.publicUrl || null, thumb.author || null, thumb.license || null)
              .run();
            thumbsResolved++;
            mediosLicencia.push({
              key: thumb.r2Key || null,
              url: thumb.publicUrl || null,
              node_id: nodeId,
              fuente_credito: thumb.author || 'Wikimedia Commons',
              estado_licencia: /public domain|cc0/i.test(thumb.license || '') ? 'dominio_publico' : 'libre_cc',
              visibilidad_maxima: 'publica'
            });
          } else {
            thumbsPending++;
          }
        }
        if (thumbsPending > 0) {
          ingestWarnings.push(`${thumbsPending} entidades sin imagen (pendientes de curaduría).`);
        }
      } catch {
        thumbsPending = nodesNeedingThumb.length;
        ingestWarnings.push(`${thumbsPending} entidades sin imagen (pendientes de curaduría).`);
      }
    }

    // FASE 1A: Verificación post-escritura REAL en D1
    let nodosGuardadosReal = 0;
    let aristasGuardadasReal = 0;
    let edgePuzzlesGuardadosReal = 0;

    if (persistedNodeIds.length > 0) {
      const uniqNodes = Array.from(new Set(persistedNodeIds));
      const placeholders = uniqNodes.map((_, i) => `?${i + 1}`).join(', ');
      const cntRow = await db
        .prepare(`SELECT COUNT(*) AS cnt FROM bento_nodes WHERE id IN (${placeholders})`)
        .bind(...uniqNodes)
        .first();
      nodosGuardadosReal = Number(cntRow?.cnt || 0);
    }

    if (persistedEdgeIds.length > 0) {
      const uniqEdges = Array.from(new Set(persistedEdgeIds));
      const placeholders = uniqEdges.map((_, i) => `?${i + 1}`).join(', ');
      const [eCntRow, epCntRow] = await Promise.all([
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM bento_edges WHERE id IN (${placeholders})`)
          .bind(...uniqEdges)
          .first(),
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM bento_edge_puzzles WHERE puzzle_slug = ?1 AND edge_id IN (${uniqEdges.map((_, i) => `?${i + 2}`).join(', ')})`
          )
          .bind(normalized.puzzle_slug, ...uniqEdges)
          .first()
      ]);
      aristasGuardadasReal = Number(eCntRow?.cnt || 0);
      edgePuzzlesGuardadosReal = Number(epCntRow?.cnt || 0);
    }

    // Evitar salas huérfanas con 0 nodos si acabamos de crearla y la escritura falló
    if (roomCreated && nodosGuardadosReal === 0) {
      await db.prepare(`DELETE FROM bento_puzzles_registry WHERE slug = ?1`).bind(normalized.puzzle_slug).run().catch(() => {});
      roomCreated = false;
      ingestWarnings.push(`Se revirtió la creación de la sala "${normalized.puzzle_slug}" para evitar una sala vacía en D1.`);
    }

    if (aristasEsperadas > 0 && edgePuzzlesGuardadosReal < aristasGuardadasReal) {
      ingestWarnings.push(`Solo ${edgePuzzlesGuardadosReal}/${aristasGuardadasReal} aristas quedaron asociadas en bento_edge_puzzles.`);
    }

    // Entidades 1.º grado (del lote) y 2.º grado (vecinos existentes en D1)
    let segundoGrado = [];
    if (persistedNodeIds.length > 0) {
      try {
        const uniqNodes = Array.from(new Set(persistedNodeIds)).slice(0, 40);
        const ph = uniqNodes.map((_, i) => `?${i + 1}`).join(', ');
        const ph2 = uniqNodes.map((_, i) => `?${i + 1 + uniqNodes.length}`).join(', ');
        const neighborsRes = await db
          .prepare(
            `SELECT DISTINCT n.id, n.slug, n.label, n.type, n.epoch
             FROM bento_edges e
             JOIN bento_nodes n ON (n.id = e.source_id OR n.id = e.target_id)
             WHERE (e.source_id IN (${ph}) OR e.target_id IN (${ph2}))
               AND n.id NOT IN (${ph})
             LIMIT 12`
          )
          .bind(...uniqNodes, ...uniqNodes)
          .all();
        segundoGrado = (neighborsRes?.results || []).map((r) => ({
          id: r.id,
          slug: r.slug,
          label: r.label,
          type: r.type,
          epoch: r.epoch || null
        }));
      } catch {}
    }

    // Calcular semáforo real
    let semaforo = 'verde';
    if (sqlFailureMsg || nodosGuardadosReal === 0 || (aristasEsperadas > 0 && aristasGuardadasReal === 0)) {
      semaforo = 'rojo';
    } else if (
      ingestWarnings.length > 0 ||
      nodosGuardadosReal < nodosEsperados ||
      aristasGuardadasReal < aristasEsperadas ||
      edgePuzzlesGuardadosReal < aristasEsperadas
    ) {
      semaforo = 'amarillo';
    }

    const esCompartible = semaforo === 'verde' ? 1 : 0;
    const informeId = `inf-${Date.now().toString(36)}-${batchId}`;
    const firstNode = persistedNodesMeta[0] || null;
    const baseTitle =
      customRoomTitle && customRoomTitle !== normalized.puzzle_slug
        ? `${customRoomTitle} · ${firstNode?.label || 'Lote de ingesta'}`
        : firstNode?.label
          ? `${firstNode.label} (${normalized.puzzle_slug})`
          : `Informe de ingesta · ${normalized.puzzle_slug}`;
    const informeSlug = `${slugify(firstNode?.slug || normalized.puzzle_slug).slice(0, 48)}-${batchId}`;
    const resumenEditorial = persistedNodesMeta
      .slice(0, 4)
      .map((n) => `${n.label}${n.epoch ? ` (${n.epoch})` : ''}: ${n.summary || 'Entidad incorporada al archivo.'}`)
      .join('\n');

    try {
      await db
        .prepare(
          `INSERT INTO ingesta_informes (
             id, slug, titulo, sala_slug, semaforo, es_compartible,
             resumen_editorial, nodos_esperados, nodos_guardados,
             aristas_esperadas, aristas_guardadas, entidades_json,
             warnings_json, payload_crudo_r2_key, tema_sugerido, medios_licencia_json
           ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`
        )
        .bind(
          informeId,
          informeSlug,
          baseTitle,
          normalized.puzzle_slug,
          semaforo,
          esCompartible,
          resumenEditorial,
          nodosEsperados,
          nodosGuardadosReal,
          aristasEsperadas,
          aristasGuardadasReal,
          JSON.stringify({ primer_grado: persistedNodesMeta, segundo_grado: segundoGrado }),
          JSON.stringify(ingestWarnings),
          primaryEvidenceKey,
          temaSugerido,
          JSON.stringify(mediosLicencia)
        )
        .run();
    } catch (infErr) {
      ingestWarnings.push(`No se pudo registrar el informe: ${infErr?.message || 'error interno'}`);
      semaforo = 'rojo';
    }

    // Upsert automático en Vectorize para nodos nuevos (no bloqueante)
    if (!sqlFailureMsg && isAutoPublish && env.VECTORIZE_GRAFO && persistedNodesMeta.length > 0) {
      try {
        const toEmbed = persistedNodesMeta.slice(0, 10);
        const vectors = [];
        for (const nm of toEmbed) {
          const vecText = `${nm.label} (${nm.type}${nm.epoch ? `, ${nm.epoch}` : ''}). Sala: ${normalized.puzzle_slug}. ${nm.summary || ''}`;
          const values = await embedText768(env, vecText, 'RETRIEVAL_DOCUMENT', 6000);
          if (values) {
            vectors.push({
              id: `node:${nm.id}`,
              values,
              metadata: {
                kind: 'node',
                node_id: nm.id,
                slug: nm.slug || '',
                label: String(nm.label || '').slice(0, 120),
                type: nm.type || 'concepto',
                dominio: normalized.dominio || '',
                salas: normalized.puzzle_slug
              }
            });
          }
        }
        if (vectors.length > 0) {
          await env.VECTORIZE_GRAFO.upsert(vectors);
        }
      } catch {
        ingestWarnings.push('Indexación vectorial diferida para los nodos nuevos.');
      }
    }

    const firstNodeId = firstNode?.id || '';
    const readSummary = articleReadMeta
      ? `Leídos ${articleReadMeta.charsRead.toLocaleString('es-AR')} caracteres de ${articleReadMeta.domain} · Foto: ${articleReadMeta.hasEditorialPhoto ? 'privada' : 'sin foto'}`
      : null;

    const informePayload = {
      id: informeId,
      slug: informeSlug,
      titulo: baseTitle,
      sala_slug: normalized.puzzle_slug,
      sala_secundaria: secondaryRoomSlug,
      tema_sugerido: temaSugerido,
      semaforo,
      es_compartible: esCompartible === 1,
      nodos_esperados: nodosEsperados,
      nodos_guardados: nodosGuardadosReal,
      aristas_esperadas: aristasEsperadas,
      aristas_guardadas: aristasGuardadasReal,
      edge_puzzles_guardados: edgePuzzlesGuardadosReal,
      warnings: ingestWarnings,
      medios_licencia: mediosLicencia,
      engine: engineUsedInAuto,
      readSummary,
      firstNodeId,
      links: {
        informePrivado: `/tgp-app/informes/${encodeURIComponent(informeSlug)}`,
        informePublico: `https://atlas.thegreatpuzzleproject.com/informes/${encodeURIComponent(informeSlug)}`,
        grafo: `https://grafo.thegreatpuzzleproject.com/?sala=${encodeURIComponent(normalized.puzzle_slug)}${firstNodeId ? `&node=${encodeURIComponent(firstNodeId)}` : ''}&estatuto=todos`,
        rasero: `/tgp-app/rasero/?sala=${encodeURIComponent(normalized.puzzle_slug)}&estatuto=todos`
      }
    };

    if (semaforo === 'rojo') {
      return jsonResponse(
        {
          ok: false,
          action: 'ingest',
          error: sqlFailureMsg || 'La verificación post-escritura en D1 confirmó 0 filas persistidas.',
          informe: informePayload
        },
        500,
        true
      );
    }

    return jsonResponse(
      {
        ok: true,
        action: 'ingest',
        roomCreated,
        nodesUpserted: nodosGuardadosReal,
        edgesUpserted: aristasGuardadasReal,
        thumbsResolved,
        thumbsPending,
        evidenceKeys,
        informe: informePayload,
        liveAtlasUrl: `https://atlas.thegreatpuzzleproject.com/atlas/sala/${encodeURIComponent(normalized.puzzle_slug)}`
      },
      200,
      true
    );
  }

  return jsonResponse({ ok: false, error: `Acción no soportada: ${action}` }, 400, true);
}
