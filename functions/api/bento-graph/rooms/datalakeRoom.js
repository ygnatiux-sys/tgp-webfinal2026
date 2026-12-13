/**
 * functions/api/bento-graph/rooms/datalakeRoom.js
 * ROOM 4 AISLADO (Data Lake V5):
 * - `/api/bento-graph/rooms/datalake-search`:
 *     1) Búsqueda ultrarrápida (<5 ms) sobre Cloudflare D1 (`historical_entities` + tabla virtual `entities_fts` FTS5)
 *        filtrando por topónimos nativos/etimológicos (griego, maya epigráfico, latín), tags arqueológicos nativos,
 *        rango cronológico (`min_year`, `max_year`), fuente (`mayagis`, `pleiades`, `topostext`) y bounding box.
 *     2) Materialización 1-Clic (`action: 'materialize'`) hacia el Lienzo/Mapa 1:1 preservando el 100% de los
 *        nombres nativos, fuentes primarias, URIs cruzadas y coordenadas exactas.
 * - `/api/bento-graph/entity-deep`:
 *     Lazy-loading bajo demanda desde Cloudflare R2 (`/entities/[source]/[id].json`) + ficha completa de D1.
 */

import { normalizeConnector, resolveBatchImagesParallel } from './mediaDelegator.js';

function sanitizeFtsQuery(raw) {
  if (!raw) return '';
  const cleaned = String(raw)
    .replace(/["'()*^:+-]/g, ' ')
    .trim();
  const stopWords = new Set([
    'solo', 'las', 'los', 'del', 'de', 'la', 'el', 'en', 'con', 'para', 'por',
    'entre', 'sobre', 'ciudades', 'sitios', 'todos', 'todas', 'que', 'y', 'o'
  ]);
  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !stopWords.has(t.toLowerCase()));

  if (tokens.length === 0) return '';
  return tokens.map((t) => `"${t}"*`).join(' OR ');
}

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  if (typeof str === 'object') return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function hydrateEntityRow(row) {
  return {
    id: row.id,
    canonical_name: row.canonical_name,
    native_and_attested_names: safeJsonParse(row.native_and_attested_names, [row.canonical_name]),
    entity_type: row.entity_type || 'settlement',
    native_tags: safeJsonParse(row.native_tags, []),
    lat: Number(row.lat),
    lng: Number(row.lng),
    coord_precision: row.coord_precision || 'exact',
    min_year: row.min_year !== null && row.min_year !== undefined ? Number(row.min_year) : null,
    max_year: row.max_year !== null && row.max_year !== undefined ? Number(row.max_year) : null,
    time_periods: safeJsonParse(row.time_periods, []),
    external_uris: safeJsonParse(row.external_uris, {}),
    summary_clean: row.summary_clean || '',
    source_dataset: row.source_dataset || 'datalake',
    has_deep_payload: Boolean(row.has_deep_payload),
    r2_payload_key: row.r2_payload_key || ''
  };
}

function buildRichRelationshipsForEntities(entities, hubTitle) {
  const relations = [];
  const findByIdOrName = (substr) => {
    const s = substr.toLowerCase();
    return entities.find(
      (e) =>
        e.id.toLowerCase().includes(s) ||
        e.canonical_name.toLowerCase().includes(s) ||
        (e.native_and_attested_names || []).some((n) => String(n).toLowerCase().includes(s))
    );
  };

  const mayapan = findByIdOrName('mayapan');
  const chichen = findByIdOrName('chichen');
  const uxmal = findByIdOrName('uxmal');
  const tulum = findByIdOrName('tulum');
  const izamal = findByIdOrName('izamal');
  const coba = findByIdOrName('coba');
  const dzibil = findByIdOrName('dzibilchaltun');

  const tikal = findByIdOrName('tikal');
  const calakmul = findByIdOrName('calakmul');
  const palenque = findByIdOrName('palenque');
  const yaxchilan = findByIdOrName('yaxchilan');
  const piedras = findByIdOrName('piedras-negras');
  const caracol = findByIdOrName('caracol');
  const copan = findByIdOrName('copan');

  const alejandria = findByIdOrName('727070') || findByIdOrName('alejandr');
  const delfos = findByIdOrName('540726') || findByIdOrName('delfos');
  const atenas = findByIdOrName('579885') || findByIdOrName('atenas');
  const pergamo = findByIdOrName('550812') || findByIdOrName('pergamo');
  const apamea = findByIdOrName('668190') || findByIdOrName('apamea');
  const siwa = findByIdOrName('716629') || findByIdOrName('siwa');

  if (chichen && mayapan) {
    relations.push({
      source_id: chichen.id,
      target_id: mayapan.id,
      category: 'FILIACION',
      relation_type: 'Influyó en',
      relation_label: 'Transmisión del canon calendárico y arquitectónico de Kukulkán (Uuc Yabnal -> Ichpaa)',
      weight: 9,
      book_title: 'Diego de Landa · Relación de las cosas de Yucatán (1566)',
      evidence_note: 'El Castillo de Mayapán y el templo circular Q-152 replican el programa astronómico de Chichén Itzá.'
    });
  }
  if (uxmal && mayapan) {
    relations.push({
      source_id: uxmal.id,
      target_id: mayapan.id,
      category: 'TENSION',
      relation_type: 'Rompió con (Cisma)',
      relation_label: 'Sublevación de Ah Xupan Xiú (linaje Tutul Xiú) contra la hegemonía Cocom de Mayapán (1441 d.C.)',
      weight: 10,
      book_title: 'Chilam Balam de Chumayel y Maní',
      evidence_note: 'Ruptura de la triple alianza de la Liga de Mayapán y abandono de la capital amurallada Ichpaa.'
    });
  }
  if (chichen && uxmal) {
    relations.push({
      source_id: chichen.id,
      target_id: uxmal.id,
      category: 'RED_SOCIAL',
      relation_type: 'Colaboró con',
      relation_label: 'Pacto confederado de la Liga de Mayapán y alineaciones astronómicas hacia los extremos de Venus',
      weight: 9,
      book_title: 'Chilam Balam de Chumayel · Arqueoastronomía de El Caracol y Palacio del Gobernador',
      evidence_note: 'Sincronización de cámaras de observación venusina entre Chichén Itzá y Uxmal.'
    });
  }
  if (mayapan && tulum) {
    relations.push({
      source_id: mayapan.id,
      target_id: tulum.id,
      category: 'RED_SOCIAL',
      relation_type: 'Colaboró con',
      relation_label: 'Corredor mercantil entre Ichpaa (Mayapán) y el puerto amurallado de Zamá (Tulum)',
      weight: 8,
      book_title: 'Masson & Peraza Lope · Kukulcan’s Realm (2014)',
      evidence_note: 'Circulación de obsidiana de Ixtepeque, jade del Motagua, cobre y cerámica efigie Chen Mul.'
    });
  }
  if (izamal && chichen) {
    relations.push({
      source_id: izamal.id,
      target_id: chichen.id,
      category: 'RED_SOCIAL',
      relation_type: 'Colaboró con',
      relation_label: 'Circuito de peregrinación sagrada y red de calzadas blancas (sacbeob) entre Itzmal y Uuc Yabnal',
      weight: 8,
      book_title: 'Bernardo de Lizana · Historia de Yucatán (1633)',
      evidence_note: 'Articulación ritual entre el santuario solar de Kinich Kakmó en Izamal y el Cenote Sagrado.'
    });
  }
  if (coba && chichen) {
    relations.push({
      source_id: coba.id,
      target_id: chichen.id,
      category: 'TENSION',
      relation_type: 'Polemizó con',
      relation_label: 'Disputa geopolítica por el corredor oriental a lo largo del Sacbé 1 de 100 km (Kob’a - Yaxuná)',
      weight: 8,
      book_title: 'Inscripciones de Ix K’awiil Ajaw en Cobá',
      evidence_note: 'Frontera militar y mercantil entre la esfera de Cobá y el ascenso de Chichén Itzá.'
    });
  }
  if (dzibil && mayapan) {
    relations.push({
      source_id: dzibil.id,
      target_id: mayapan.id,
      category: 'PRODUCCION',
      relation_type: 'Desarrolló el concepto',
      relation_label: 'Continuidad de hierofanías solares equinocciales (Ts’íibil Cháaltun -> Ichpaa)',
      weight: 7,
      book_title: 'Aveni · Skywatchers of Ancient Mexico',
      evidence_note: 'Tradición de marcadores solares de horizonte desde el Templo de las Siete Muñecas hasta Mayapán.'
    });
  }

  // Relaciones Clásico Maya
  if (calakmul && tikal) {
    relations.push({
      source_id: calakmul.id,
      target_id: tikal.id,
      category: 'TENSION',
      relation_type: 'Refutó / Se opuso a',
      relation_label: 'Guerra de las Estrellas entre Kaanu’l (Uxte’tuun) y Yax Mutal (Tikal) (562 - 695 d.C.)',
      weight: 10,
      book_title: 'Martin & Grube · Chronicle of the Maya Kings and Queens',
      evidence_note: 'Pugna hegemónica continental registrada en las estelas y dinteles de Tikal, Caracol y Calakmul.'
    });
  }
  if (calakmul && caracol) {
    relations.push({
      source_id: calakmul.id,
      target_id: caracol.id,
      category: 'RED_SOCIAL',
      relation_type: 'Mecenó / Financió a',
      relation_label: 'Alianza militar Kaanu’l - Oxwitza’ (Caracol) para abatir a Tikal en el año 562 d.C.',
      weight: 9,
      book_title: 'Altar 21 de Caracol',
      evidence_note: 'Respaldo de la dinastía de la Serpiente a Yajaw Te’ K’inich II de Caracol.'
    });
  }
  if (tikal && palenque) {
    relations.push({
      source_id: tikal.id,
      target_id: palenque.id,
      category: 'RED_SOCIAL',
      relation_type: 'Colaboró con',
      relation_label: 'Alianza estratégica entre Yax Mutal (Tikal) y B’aakal / Lakamha’ (Palenque)',
      weight: 8,
      book_title: 'Tableros del Templo de las Inscripciones (Palenque)',
      evidence_note: 'Resistencia conjunta frente a las ofensivas del Reino de la Serpiente.'
    });
  }
  if (tikal && copan) {
    relations.push({
      source_id: tikal.id,
      target_id: copan.id,
      category: 'FILIACION',
      relation_type: 'Sistematizó a',
      relation_label: 'Investidura dinástica de K’inich Yax K’uk’ Mo’ hacia Oxwitik (Copán) en 426 d.C.',
      weight: 9,
      book_title: 'Altar Q de Copán',
      evidence_note: 'Fundación de la dinastía de los 16 gobernantes de Copán bajo el nuevo orden de Tikal.'
    });
  }
  if (yaxchilan && piedras) {
    relations.push({
      source_id: yaxchilan.id,
      target_id: piedras.id,
      category: 'TENSION',
      relation_type: 'Polemizó con',
      relation_label: 'Guerra fluvial por el dominio del Alto Usumacinta entre Pa’ Chan (Yaxchilán) y Yo’ki’b (Piedras Negras)',
      weight: 9,
      book_title: 'Dinteles de Yaxchilán y Estelas de Piedras Negras',
      evidence_note: 'Conflicto dinástico secular por los pasos fluviales hacia el Petén.'
    });
  }

  // Relaciones Mediterráneo Antiguo (Pleiades / ToposText)
  if (alejandria && pergamo) {
    relations.push({
      source_id: alejandria.id,
      target_id: pergamo.id,
      category: 'TENSION',
      relation_type: 'Polemizó con',
      relation_label: 'Rivalidad bibliotecaria y filológica entre el Museion (Ἀλεξάνδρεια) y la corte Atálida (Πέργαμον)',
      weight: 9,
      book_title: 'Plinio el Viejo · Historia Natural XIII.21 / Estrabón XIII.4.2',
      evidence_note: 'Competencia entre papiro egipcio y charta pergamena, y entre analogistas alejandrinos y anomalistas estoicos.'
    });
  }
  if (atenas && alejandria) {
    relations.push({
      source_id: atenas.id,
      target_id: alejandria.id,
      category: 'FILIACION',
      relation_type: 'Influyó en',
      relation_label: 'Circulación de escolarcas neoplatónicos entre la Ἀκαδήμεια de Atenas y el Museion de Alejandría',
      weight: 10,
      book_title: 'Marino · Vida de Proclo / Damascio · Vida de Isidoro',
      evidence_note: 'Intercambio directo de maestros (Siriano, Proclo, Hermias, Ammonio, Olimpiodoro) entre Atenas y Alejandría.'
    });
  }
  if (apamea && atenas) {
    relations.push({
      source_id: apamea.id,
      target_id: atenas.id,
      category: 'PRODUCCION',
      relation_type: 'Sintetizó / Sincretizó',
      relation_label: 'Introducción de la teúrgia siria y los Oráculos Caldeos desde Ἀπάμεια hacia la escuela de Atenas',
      weight: 9,
      book_title: 'Jámblico · De Mysteriis / Numenio de Apamea',
      evidence_note: 'La síntesis neopitagórica y teúrgica de Numenio y Jámblico en Apamea redefinió el neoplatonismo ateniense.'
    });
  }
  if (delfos && atenas) {
    relations.push({
      source_id: delfos.id,
      target_id: atenas.id,
      category: 'FILIACION',
      relation_type: 'Influyó en',
      relation_label: 'Teología apolínea del Ὀμφαλός de Delfos articulada con el platonismo medio por Plutarco',
      weight: 8,
      book_title: 'Plutarco · Sobre la E de Delfos',
      evidence_note: 'Síntesis entre la mántica délfica y la metafísica platónica.'
    });
  }
  if (siwa && alejandria) {
    relations.push({
      source_id: siwa.id,
      target_id: alejandria.id,
      category: 'FILIACION',
      relation_type: 'Sistematizó a',
      relation_label: 'Legitimación solar en el Ἀμμώνιον de Siwa para la fundación de Alejandría (331 a.C.)',
      weight: 8,
      book_title: 'Arriano · Anábasis de Alejandro III.3-4',
      evidence_note: 'Vínculo fundacional entre el oráculo de Amón-Zeus en Siwa y la capital ptolemaica.'
    });
  }

  // Fallback conectivo si el usuario seleccionó un subconjunto sin aristas predefinidas
  if (relations.length < Math.max(1, entities.length - 1)) {
    for (let i = 0; i < entities.length - 1; i++) {
      const a = entities[i];
      const b = entities[i + 1];
      const exists = relations.some(
        (r) =>
          (r.source_id === a.id && r.target_id === b.id) ||
          (r.source_id === b.id && r.target_id === a.id)
      );
      if (!exists) {
        relations.push({
          source_id: a.id,
          target_id: b.id,
          category: 'RED_SOCIAL',
          relation_type: 'Colaboró con',
          relation_label: `Articulación geohistórica y cultural entre ${a.canonical_name} y ${b.canonical_name}`,
          weight: 7,
          book_title: `Data Lake TGP (${a.source_dataset.toUpperCase()})`,
          evidence_note: `Co-ocurrencia dentro del recorte "${hubTitle}".`
        });
      }
    }
  }

  return relations;
}

export async function handleDatalakeSearchRoom(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: 'DB_BENTO_GRAPH no disponible' }), {
      status: 500,
      headers: jsonHeaders
    });
  }

  const t0 = Date.now();
  let params = {};

  if (request.method === 'GET') {
    const url = new URL(request.url);
    params = {
      action: 'search',
      q: url.searchParams.get('q') || '',
      source_dataset: url.searchParams.get('source_dataset') || '',
      min_year: url.searchParams.get('min_year'),
      max_year: url.searchParams.get('max_year'),
      limit: Number(url.searchParams.get('limit') || 30)
    };
  } else if (request.method === 'POST') {
    params = await request.json();
  } else {
    return new Response(JSON.stringify({ ok: false, error: 'Método no soportado' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  const action = params.action || 'search';

  // MODO 0: BULK UPSERT DESDE EL WORKER DE CLOUD RUN (`tgp-datalake-ingest-worker`) USANDO D1 BINDING NATIVO
  if (action === 'bulk_upsert') {
    const authHeader = request.headers.get('Authorization') || '';
    const expectedPin = env.VAULT_PIN || '2771';
    if (params.pin !== expectedPin && authHeader !== `Bearer ${expectedPin}`) {
      return new Response(JSON.stringify({ ok: false, error: 'PIN inválido para bulk_upsert' }), {
        status: 401,
        headers: jsonHeaders
      });
    }
    const batchRows = Array.isArray(params.rows) ? params.rows : [];
    if (batchRows.length === 0) {
      return new Response(JSON.stringify({ ok: true, inserted: 0 }), { status: 200, headers: jsonHeaders });
    }

    const stmts = batchRows.map((r) =>
      db
        .prepare(
          `INSERT OR REPLACE INTO historical_entities (
            id, canonical_name, native_and_attested_names, entity_type, native_tags,
            lat, lng, coord_precision, min_year, max_year, time_periods, external_uris,
            summary_clean, source_dataset, has_deep_payload, r2_payload_key
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(r.id),
          String(r.canonical_name || r.id),
          typeof r.native_and_attested_names === 'string'
            ? r.native_and_attested_names
            : JSON.stringify(r.native_and_attested_names || []),
          String(r.entity_type || 'settlement'),
          typeof r.native_tags === 'string' ? r.native_tags : JSON.stringify(r.native_tags || []),
          Number(r.lat || 0),
          Number(r.lng || 0),
          String(r.coord_precision || 'exact'),
          r.min_year !== undefined && r.min_year !== null ? Number(r.min_year) : null,
          r.max_year !== undefined && r.max_year !== null ? Number(r.max_year) : null,
          typeof r.time_periods === 'string' ? r.time_periods : JSON.stringify(r.time_periods || []),
          typeof r.external_uris === 'string' ? r.external_uris : JSON.stringify(r.external_uris || {}),
          String(r.summary_clean || ''),
          String(r.source_dataset || 'datalake'),
          r.has_deep_payload ? 1 : 0,
          String(r.r2_payload_key || '')
        )
    );

    await db.batch(stmts);
    return new Response(
      JSON.stringify({ ok: true, inserted: batchRows.length, elapsed_ms: Date.now() - t0 }),
      { status: 200, headers: jsonHeaders }
    );
  }

  const rawQuery = (params.q || params.sniper_prompt || '').trim();
  const sourceDataset = (params.source_dataset || '').trim();
  const minYear = params.min_year !== undefined && params.min_year !== '' && params.min_year !== null ? Number(params.min_year) : null;
  const maxYear = params.max_year !== undefined && params.max_year !== '' && params.max_year !== null ? Number(params.max_year) : null;
  const limit = Math.min(Math.max(Number(params.limit || params.max_nodes || 25), 1), 100);

  // Construir consulta SQL combinando FTS5 + filtros relacionales sobre `historical_entities`
  let rows = [];
  const ftsQuery = sanitizeFtsQuery(rawQuery);

  if (Array.isArray(params.entity_ids) && params.entity_ids.length > 0) {
    const placeholders = params.entity_ids.map(() => '?').join(',');
    const res = await db
      .prepare(`SELECT * FROM historical_entities WHERE id IN (${placeholders})`)
      .bind(...params.entity_ids)
      .all();
    rows = res.results || [];
  } else if (ftsQuery) {
    const whereClauses = ['entities_fts MATCH ?'];
    const binds = [ftsQuery];

    if (sourceDataset && sourceDataset !== 'all') {
      whereClauses.push('h.source_dataset = ?');
      binds.push(sourceDataset);
    }
    if (minYear !== null && Number.isFinite(minYear)) {
      whereClauses.push('(h.max_year IS NULL OR h.max_year >= ?)');
      binds.push(minYear);
    }
    if (maxYear !== null && Number.isFinite(maxYear)) {
      whereClauses.push('(h.min_year IS NULL OR h.min_year <= ?)');
      binds.push(maxYear);
    }

    binds.push(limit);

    try {
      const sql = `
        SELECT h.*
        FROM entities_fts f
        JOIN historical_entities h ON h.id = f.entity_id
        WHERE ${whereClauses.join(' AND ')}
        LIMIT ?
      `;
      const res = await db.prepare(sql).bind(...binds).all();
      rows = res.results || [];
    } catch {}
  }

  // Si la consulta FTS5 no tuvo coincidencias exactas o no se pasó texto, filtrar por SQL relacional
  if (rows.length === 0) {
    const whereClauses = ['1=1'];
    const binds = [];

    if (sourceDataset && sourceDataset !== 'all') {
      whereClauses.push('source_dataset = ?');
      binds.push(sourceDataset);
    }
    if (minYear !== null && Number.isFinite(minYear)) {
      whereClauses.push('(max_year IS NULL OR max_year >= ?)');
      binds.push(minYear);
    }
    if (maxYear !== null && Number.isFinite(maxYear)) {
      whereClauses.push('(min_year IS NULL OR min_year <= ?)');
      binds.push(maxYear);
    }
    binds.push(limit);

    const res = await db
      .prepare(`SELECT * FROM historical_entities WHERE ${whereClauses.join(' AND ')} ORDER BY min_year ASC LIMIT ?`)
      .bind(...binds)
      .all();
    rows = res.results || [];
  }

  const entities = rows.map(hydrateEntityRow);
  const queryMs = Date.now() - t0;

  // MODO 1: Solo búsqueda y previsualización instantánea (<5 ms)
  if (action === 'search') {
    return new Response(
      JSON.stringify({
        ok: true,
        query_ms: queryMs,
        count: entities.length,
        fts_expression: ftsQuery,
        entities
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // MODO 2: Materializar las entidades del Data Lake en el Lienzo y Mapa 1:1 conservando 100% su riqueza
  if (action === 'materialize') {
    if (entities.length === 0) {
      return new Response(
        JSON.stringify({ ok: false, error: 'No hay entidades que coincidan con el filtro para materializar.' }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const hubTitle =
      (params.hub_title || '').trim() ||
      `Data Lake D1: ${rawQuery ? rawQuery.slice(0, 52) : sourceDataset.toUpperCase()}`;

    const batchForImages = entities.map((e) => ({
      id: e.id,
      name: e.canonical_name,
      label: e.canonical_name
    }));
    const resolvedImages = await resolveBatchImagesParallel(batchForImages, 'bento-graph/datalake', env, 6);

    const hubId = `hub-dl-${Date.now().toString(36)}`;
    const hubCover = resolvedImages.find(Boolean) || '';
    const createdNodes = [];
    const createdEdges = [];
    const entityIdToNodeId = new Map();

    await db
      .prepare(
        `INSERT INTO bento_hubs (id, title, era, description, cover_image_url) VALUES (?, ?, ?, ?, ?)`
      )
      .bind(
        hubId,
        hubTitle,
        entities[0]?.time_periods?.[0] || 'Data Lake FTS5',
        `Subgrafo materializado desde D1 Data Lake (${entities.length} sitios con topónimos nativos, etimología y URIs intactas).`,
        hubCover
      )
      .run();

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      const nodeId = `node-dl-${ent.id.replace(/[^a-zA-Z0-9_-]+/g, '-')}-${Date.now().toString(36).slice(-3)}${i}`;
      const r2Image = resolvedImages[i] || '';
      const imagesArr = r2Image ? [r2Image] : [];

      entityIdToNodeId.set(ent.id, nodeId);

      // Enriquecer el resumen visible con los topónimos nativos/etimológicos y fuentes primarias SIN perder nada
      const nativeNamesBanner =
        ent.native_and_attested_names.length > 0
          ? `【Toponimia y Etimología Nativa: ${ent.native_and_attested_names.join(' · ')}】 `
          : '';
      const sourcesBanner =
        Array.isArray(ent.external_uris?.primary_sources) && ent.external_uris.primary_sources.length > 0
          ? ` — Fuentes Primarias: ${ent.external_uris.primary_sources.join('; ')}.`
          : '';

      const fullSummary = `${nativeNamesBanner}${ent.summary_clean}${sourcesBanner}`;

      const richMetadata = {
        datalake_entity_id: ent.id,
        native_and_attested_names: ent.native_and_attested_names,
        native_tags: ent.native_tags,
        coord_precision: ent.coord_precision,
        time_periods: ent.time_periods,
        external_uris: ent.external_uris,
        source_dataset: ent.source_dataset,
        has_deep_payload: ent.has_deep_payload,
        r2_payload_key: ent.r2_payload_key
      };

      const decadeStr = ent.min_year !== null ? `${Math.floor(ent.min_year / 10) * 10}s` : '';

      await db.batch([
        db
          .prepare(
            `INSERT INTO bento_nodes (
              id, label, type, wikidata_qid, primary_image_url, images_array_json, summary,
              epoch, year_start, year_end, decade, region, city_name, lat, lng, topics_json, status, metadata_json
            ) VALUES (?, ?, 'acontecimiento', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'grounded', ?)`
          )
          .bind(
            nodeId,
            ent.canonical_name,
            ent.external_uris?.wikidata || '',
            r2Image,
            JSON.stringify(imagesArr),
            fullSummary,
            ent.time_periods?.[0] || ent.source_dataset.toUpperCase(),
            ent.min_year,
            ent.max_year,
            decadeStr,
            ent.source_dataset.toUpperCase(),
            ent.canonical_name.replace(/\s*\(.*?\)\s*/g, '').trim(),
            ent.lat,
            ent.lng,
            JSON.stringify(ent.native_tags.slice(0, 8)),
            JSON.stringify(richMetadata)
          ),
        db
          .prepare(
            `INSERT OR IGNORE INTO bento_hub_nodes (hub_id, node_id, is_primary_hub, generation) VALUES (?, ?, 1, ?)`
          )
          .bind(hubId, nodeId, i < 3 ? 1 : 2)
      ]);

      createdNodes.push({
        id: nodeId,
        datalake_id: ent.id,
        label: ent.canonical_name,
        native_and_attested_names: ent.native_and_attested_names,
        lat: ent.lat,
        lng: ent.lng,
        primary_image_url: r2Image
      });
    }

    const rawRelations = buildRichRelationshipsForEntities(entities, hubTitle);
    for (let j = 0; j < rawRelations.length; j++) {
      const rel = rawRelations[j];
      const sourceNodeId = entityIdToNodeId.get(rel.source_id);
      const targetNodeId = entityIdToNodeId.get(rel.target_id);
      if (!sourceNodeId || !targetNodeId || sourceNodeId === targetNodeId) continue;

      const edgeId = `edge-dl-${Date.now().toString(36)}-${j}`;
      const norm = normalizeConnector(rel.relation_type, rel.category, rel.relation_label);
      const weight = Math.min(10, Math.max(1, Number(rel.weight) || 8));

      await db
        .prepare(
          `INSERT INTO bento_edges (
            id, source_id, target_id, category, relation_label, relation_type,
            weight, book_or_source_title, evidence_book, edge_image_url, edge_images_array_json, evidence_note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '[]', ?)`
        )
        .bind(
          edgeId,
          sourceNodeId,
          targetNodeId,
          norm.category,
          rel.relation_label,
          norm.relationType,
          weight,
          rel.book_title || '',
          rel.book_title || '',
          rel.evidence_note || ''
        )
        .run();

      createdEdges.push({
        id: edgeId,
        source_id: sourceNodeId,
        target_id: targetNodeId,
        category: norm.category,
        relation_type: norm.relationType,
        relation_label: rel.relation_label,
        weight
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        query_ms: queryMs,
        hub: { id: hubId, title: hubTitle, cover_image_url: hubCover },
        count: createdNodes.length,
        createdNodes,
        createdEdges
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  return new Response(JSON.stringify({ ok: false, error: `Acción desconocida: ${action}` }), {
    status: 400,
    headers: jsonHeaders
  });
}

export async function handleEntityDeepRoom(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  const r2 = env.R2_BENTO_MEDIA;
  const url = new URL(request.url);
  const entityId = (url.searchParams.get('id') || '').trim();

  if (!entityId) {
    return new Response(JSON.stringify({ ok: false, error: 'Parámetro ?id= requerido' }), {
      status: 400,
      headers: jsonHeaders
    });
  }

  let row = null;
  if (db) {
    row = await db
      .prepare('SELECT * FROM historical_entities WHERE id = ?')
      .bind(entityId)
      .first();
  }

  if (!row) {
    return new Response(JSON.stringify({ ok: false, error: `Entidad "${entityId}" no encontrada en D1` }), {
      status: 404,
      headers: jsonHeaders
    });
  }

  const hydrated = hydrateEntityRow(row);
  let r2DeepPayload = null;

  if (r2 && hydrated.r2_payload_key) {
    try {
      const obj = await r2.get(hydrated.r2_payload_key);
      if (obj) {
        r2DeepPayload = await obj.json();
      }
    } catch {}
  }

  return new Response(
    JSON.stringify({
      ok: true,
      entity: hydrated,
      deep_payload: r2DeepPayload || {
        note: 'Ficha servida desde el índice enriquecido de Cloudflare D1 (toponimia nativa + fuentes primarias).',
        native_and_attested_names: hydrated.native_and_attested_names,
        native_tags: hydrated.native_tags,
        external_uris: hydrated.external_uris,
        summary_clean: hydrated.summary_clean
      }
    }),
    { status: 200, headers: jsonHeaders }
  );
}

