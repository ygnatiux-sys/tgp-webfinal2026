/**
 * functions/api/bento-graph/shared/connectors.js
 * Ontología Unificada de 2 Capas Encendibles × 6 Conectores Cerrados + Memoria Sináptica (HeLa-Mem JS)
 *
 * - Capa Analítica (hecho, cronología, archivo): SITUADO_EN, DERIVA_DE, DESMONTA_A
 * - Capa Analógica (puentes de sentido TGP): RESUENA_CON, MUTA_EN, ENCARNA_HIPOTESIS
 */

export const CLOSED_LAYERS = {
  analitica: ['SITUADO_EN', 'DERIVA_DE', 'DESMONTA_A'],
  analogica: ['RESUENA_CON', 'MUTA_EN', 'ENCARNA_HIPOTESIS']
};

export const ALL_CLOSED_CONNECTORS = [
  ...CLOSED_LAYERS.analitica,
  ...CLOSED_LAYERS.analogica
];

const CONNECTOR_TO_LAYER = {
  SITUADO_EN: 'analitica',
  DERIVA_DE: 'analitica',
  DESMONTA_A: 'analitica',
  RESUENA_CON: 'analogica',
  MUTA_EN: 'analogica',
  ENCARNA_HIPOTESIS: 'analogica'
};

/**
 * Tabla de equivalencia determinista de los 15 conectores heredados hacia los 6 conectores cerrados.
 */
const LEGACY_TO_CLOSED_MAP = {
  'fue discípulo de': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'fue discipulo de': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'influyó en': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'influyo en': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'tradujo / comentó a': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'tradujo / comento a': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'sistematizó a': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'sistematizo a': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'escribió / fue autor de': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'escribio / fue autor de': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'desarrolló el concepto': { layer: 'analitica', relationType: 'DERIVA_DE' },
  'desarrollo el concepto': { layer: 'analitica', relationType: 'DERIVA_DE' },

  'mantuvo correspondencia con': { layer: 'analitica', relationType: 'SITUADO_EN' },
  'colaboró con': { layer: 'analitica', relationType: 'SITUADO_EN' },
  'colaboro con': { layer: 'analitica', relationType: 'SITUADO_EN' },
  'mecenó / financió a': { layer: 'analitica', relationType: 'SITUADO_EN' },
  'meceno / financio a': { layer: 'analitica', relationType: 'SITUADO_EN' },
  'perteneció a': { layer: 'analitica', relationType: 'SITUADO_EN' },
  'pertenecio a': { layer: 'analitica', relationType: 'SITUADO_EN' },
  'contiene': { layer: 'analitica', relationType: 'SITUADO_EN' },

  'polemizó con': { layer: 'analitica', relationType: 'DESMONTA_A' },
  'polemizo con': { layer: 'analitica', relationType: 'DESMONTA_A' },
  'refutó / se opuso a': { layer: 'analitica', relationType: 'DESMONTA_A' },
  'refuto / se opuso a': { layer: 'analitica', relationType: 'DESMONTA_A' },
  'fue censurado por': { layer: 'analitica', relationType: 'DESMONTA_A' },
  'rompió con (cisma)': { layer: 'analitica', relationType: 'DESMONTA_A' },
  'rompio con (cisma)': { layer: 'analitica', relationType: 'DESMONTA_A' },

  'se cruza con (puente ia)': { layer: 'analogica', relationType: 'RESUENA_CON' },
  'conecta entre tesis con': { layer: 'analogica', relationType: 'RESUENA_CON' },
  'trasbordo / convergencia con': { layer: 'analogica', relationType: 'MUTA_EN' },
  'sintetizó / sincretizó': { layer: 'analogica', relationType: 'MUTA_EN' },
  'sintetizo / sincretizo': { layer: 'analogica', relationType: 'MUTA_EN' }
};

export function migrateLegacyConnector(rawRelationType, rawCategoryOrLayer, rawRelationLabel) {
  const cleanRaw = String(rawRelationType || '').trim();
  const upperRaw = cleanRaw.toUpperCase().replace(/\s+/g, '_');

  // 1. Si ya es uno de los 6 conectores cerrados
  if (CONNECTOR_TO_LAYER[upperRaw]) {
    const layer = CONNECTOR_TO_LAYER[upperRaw];
    return {
      layer,
      category: layer.toUpperCase(),
      relationType: upperRaw,
      legacyRelationType: null
    };
  }

  // 2. Si coincide con uno de los 15 conectores heredados
  const lowerKey = cleanRaw.toLowerCase();
  if (LEGACY_TO_CLOSED_MAP[lowerKey]) {
    const mapped = LEGACY_TO_CLOSED_MAP[lowerKey];
    return {
      layer: mapped.layer,
      category: mapped.layer.toUpperCase(),
      relationType: mapped.relationType,
      legacyRelationType: cleanRaw
    };
  }

  // 3. Inferencia semántica controlada hacia los 6 conectores cerrados
  const combined = `${cleanRaw} ${rawRelationLabel || ''}`.toLowerCase();
  const hintLayer = String(rawCategoryOrLayer || '').toLowerCase();

  if (/encarna|hip[oó]tesis|arquetipo|ejemplifica/.test(combined)) {
    return {
      layer: 'analogica',
      category: 'ANALOGICA',
      relationType: 'ENCARNA_HIPOTESIS',
      legacyRelationType: cleanRaw || null
    };
  }
  if (/muta|sincretiz|sintetiz|trasbordo|metamorf/.test(combined)) {
    return {
      layer: 'analogica',
      category: 'ANALOGICA',
      relationType: 'MUTA_EN',
      legacyRelationType: cleanRaw || null
    };
  }
  if (
    hintLayer === 'analogica' ||
    hintLayer === 'cruce_ia' ||
    /resuena|puente ia|se cruza con|conecta entre tesis|analog[ií]a/.test(combined)
  ) {
    return {
      layer: 'analogica',
      category: 'ANALOGICA',
      relationType: 'RESUENA_CON',
      legacyRelationType: cleanRaw || null
    };
  }
  if (/desmonta|refut|polemiz|opus|opuso|censur|cisma|rompi|contra/.test(combined)) {
    return {
      layer: 'analitica',
      category: 'ANALITICA',
      relationType: 'DESMONTA_A',
      legacyRelationType: cleanRaw || null
    };
  }
  if (/situado|colabor|mecen|financi|correspondencia|perteneci|corte|ciudad|contexto|contiene/.test(combined)) {
    return {
      layer: 'analitica',
      category: 'ANALITICA',
      relationType: 'SITUADO_EN',
      legacyRelationType: cleanRaw || null
    };
  }

  return {
    layer: 'analitica',
    category: 'ANALITICA',
    relationType: 'DERIVA_DE',
    legacyRelationType: cleanRaw && !CONNECTOR_TO_LAYER[upperRaw] ? cleanRaw : null
  };
}

// Alias retrocompatible para handlers existentes
export const normalizeConnector = migrateLegacyConnector;

/**
 * Regla HeLa-Mem en JS: Engrosamiento sináptico sin duplicados.
 * Si ya existe una arista con los mismos dos nodos (source_id, target_id) y el mismo conector cerrado (relation_type),
 * NO crea fila repetida: suma `evidence_count + 1`, aumenta `weight + 0.5`, agrega la nueva referencia (folio / #ING / libro)
 * en `evidence_refs_json` y actualiza `last_reinforced_at`.
 */
export async function upsertOrReinforceEdge(db, params) {
  const {
    id,
    source_id,
    target_id,
    relation_type,
    layer: rawLayer,
    category: rawCategory,
    relation_label,
    weight,
    book_or_source_title = '',
    evidence_book = '',
    edge_image_url = '',
    edge_images_array_json = '[]',
    evidence_note = '',
    evidence_ref = '',
    legacy_relation_type = null,
    external_sync_id = null,
    metadata = {}
  } = params;

  const norm = migrateLegacyConnector(relation_type, rawLayer || rawCategory, relation_label);
  const nowIso = new Date().toISOString();
  const cleanBook = String(book_or_source_title || evidence_book || '').trim();
  const refCandidate = String(evidence_ref || cleanBook || '').trim();

  // Buscar arista existente con los mismos 2 nodos y el mismo conector cerrado
  const existing = await db
    .prepare(
      `SELECT id, weight, evidence_count, evidence_refs_json, evidence_note, legacy_relation_type, metadata_json
       FROM bento_edges
       WHERE source_id = ? AND target_id = ? AND relation_type = ?
       LIMIT 1`
    )
    .bind(source_id, target_id, norm.relationType)
    .first();

  if (existing && existing.id) {
    let refs = [];
    try {
      const parsed = JSON.parse(existing.evidence_refs_json || '[]');
      if (Array.isArray(parsed)) refs = parsed.map((x) => String(x));
    } catch {}
    if (refCandidate && !refs.includes(refCandidate)) {
      refs.push(refCandidate);
    }

    const nextCount = Math.max(1, Number(existing.evidence_count || 1)) + 1;
    const prevWeight = Number(existing.weight) > 0 ? Number(existing.weight) : 1.0;
    const nextWeight = Number((prevWeight + 0.5).toFixed(2));
    const mergedNote =
      evidence_note && !String(existing.evidence_note || '').includes(evidence_note)
        ? [existing.evidence_note, evidence_note].filter(Boolean).join(' | ')
        : existing.evidence_note || evidence_note || '';

    await db
      .prepare(
        `UPDATE bento_edges
         SET weight = ?,
             evidence_count = ?,
             evidence_refs_json = ?,
             evidence_note = ?,
             last_reinforced_at = ?
         WHERE id = ?`
      )
      .bind(nextWeight, nextCount, JSON.stringify(refs), mergedNote, nowIso, existing.id)
      .run();

    return {
      id: existing.id,
      reinforced: true,
      layer: norm.layer,
      category: norm.category,
      relation_type: norm.relationType,
      weight: nextWeight,
      evidence_count: nextCount,
      evidence_refs: refs
    };
  }

  const finalId = id || `edge-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const initialWeight =
    weight !== undefined && weight !== null && Number(weight) > 0
      ? Number(weight) > 5
        ? Number((Number(weight) / 5).toFixed(2))
        : Number(Number(weight).toFixed(2))
      : 1.0;
  const initialRefs = refCandidate ? [refCandidate] : [];
  const finalLegacy = legacy_relation_type || norm.legacyRelationType || null;
  const metaObj = typeof metadata === 'string' ? (() => { try { return JSON.parse(metadata); } catch { return {}; } })() : { ...(metadata || {}) };
  if (finalLegacy && !metaObj.legacy_relation_type) {
    metaObj.legacy_relation_type = finalLegacy;
  }

  await db
    .prepare(
      `INSERT INTO bento_edges (
         id, source_id, target_id, layer, category, relation_type, legacy_relation_type, relation_label,
         weight, evidence_count, evidence_refs_json, last_reinforced_at, external_sync_id,
         book_or_source_title, evidence_book, edge_image_url, edge_images_array_json, evidence_note, metadata_json,
         estado_revision
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aprobado')
       ON CONFLICT(id) DO UPDATE SET
         layer=excluded.layer, category=excluded.category, relation_type=excluded.relation_type,
         relation_label=excluded.relation_label, weight=excluded.weight,
         book_or_source_title=excluded.book_or_source_title, evidence_book=excluded.evidence_book,
         edge_image_url=COALESCE(NULLIF(excluded.edge_image_url,''), bento_edges.edge_image_url),
         evidence_note=excluded.evidence_note, last_reinforced_at=excluded.last_reinforced_at,
         estado_revision='aprobado'`
    )
    .bind(
      finalId,
      source_id,
      target_id,
      norm.layer,
      norm.category,
      norm.relationType,
      finalLegacy,
      relation_label || norm.relationType,
      initialWeight,
      JSON.stringify(initialRefs),
      nowIso,
      external_sync_id,
      cleanBook,
      cleanBook,
      edge_image_url,
      typeof edge_images_array_json === 'string' ? edge_images_array_json : JSON.stringify(edge_images_array_json || []),
      evidence_note,
      JSON.stringify(metaObj)
    )
    .run();

  return {
    id: finalId,
    reinforced: false,
    layer: norm.layer,
    category: norm.category,
    relation_type: norm.relationType,
    weight: initialWeight,
    evidence_count: 1,
    evidence_refs: initialRefs
  };
}
