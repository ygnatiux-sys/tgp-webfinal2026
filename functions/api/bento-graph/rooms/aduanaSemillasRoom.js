/**
 * functions/api/bento-graph/rooms/aduanaSemillasRoom.js
 * Aduana IA para Semillas TGP (Carril 2 -> Red Bento Hubs D1):
 * - POST /api/bento-graph/aduana-ia: cruza 1 semilla contra hasta 500 nodos de `bento_nodes` (con prefiltro por relevancia + grado si supera 500)
 *   y sugiere 3 a 5 puentes candidatos usando estrictamente las 2 capas y los 6 conectores cerrados. NADA se guarda automáticamente.
 * - POST /api/bento-graph/aduana-aprobar: valida Cero Nodos Huérfanos (>= 2 puentes salvo excepción explícita) y escribe en D1 aplicando
 *   la regla HeLa-Mem de engrosamiento sináptico sin duplicados (`evidence_count + 1`, `weight + 0.5`, `evidence_refs_json`).
 */

import { ensureSchema } from '../shared/schema.js';
import { migrateLegacyConnector, upsertOrReinforceEdge } from '../shared/connectors.js';
import { findSeedByFolioReadOnly } from './semillasBridgeRoom.js';

const MAX_ADUANA_NODES = 500;

function tokenizeForPrefilter(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
}

function selectContextNodes(allNodes, edgeDegreeMap, seedText) {
  if (allNodes.length <= MAX_ADUANA_NODES) {
    return allNodes.map((n) => ({
      id: n.id,
      label: n.label,
      type: n.type || 'concepto',
      epoch: n.epoch || (n.year_start ? String(n.year_start) : '')
    }));
  }

  const tokens = new Set(tokenizeForPrefilter(seedText));
  const scored = allNodes.map((n) => {
    const hay = `${n.label || ''} ${n.summary || ''} ${n.topics_json || ''} ${n.epoch || ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    let overlap = 0;
    for (const tk of tokens) {
      if (hay.includes(tk)) overlap += 10;
    }
    const deg = edgeDegreeMap.get(n.id) || 0;
    return { node: n, score: overlap + deg };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, MAX_ADUANA_NODES).map(({ node: n }) => ({
    id: n.id,
    label: n.label,
    type: n.type || 'concepto',
    epoch: n.epoch || (n.year_start ? String(n.year_start) : '')
  }));
}

export async function handleAduanaIa(request, env, jsonHeaders) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Método POST requerido' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }), {
      status: 500,
      headers: jsonHeaders
    });
  }

  await ensureSchema(db);
  const body = await request.json();
  const folio = String(body.folio || '').trim();
  if (!folio && !body.titulo) {
    return new Response(JSON.stringify({ ok: false, error: 'Folio o título de semilla requerido' }), {
      status: 400,
      headers: jsonHeaders
    });
  }

  const fullSeed = folio ? await findSeedByFolioReadOnly(env, folio) : null;
  const seed = {
    folio: folio || fullSeed?.folio || `SEED-${Date.now().toString(36)}`,
    source: String(body.source || fullSeed?.source || 'gemini'),
    anio: Number(body.anio || fullSeed?.anio || 2025),
    fecha_original: String(body.fecha_original || fullSeed?.fecha_original || ''),
    titulo: String(body.titulo || fullSeed?.titulo || ''),
    ejes_tgp: String(body.ejes_tgp || fullSeed?.ejes_tgp || ''),
    ficha_md: String(body.ficha_md || fullSeed?.ficha_md || '').slice(0, 4200)
  };

  const [nodesRes, edgesRes] = await Promise.all([
    db.prepare('SELECT id, label, type, epoch, year_start, summary, topics_json FROM bento_nodes ORDER BY created_at DESC').all(),
    db.prepare('SELECT id, source_id, target_id, relation_type, weight, evidence_count FROM bento_edges').all()
  ]);

  const allNodes = nodesRes.results || [];
  const allEdges = edgesRes.results || [];

  const degreeMap = new Map();
  for (const e of allEdges) {
    degreeMap.set(e.source_id, (degreeMap.get(e.source_id) || 0) + 1);
    degreeMap.set(e.target_id, (degreeMap.get(e.target_id) || 0) + 1);
  }

  const contextNodes = selectContextNodes(
    allNodes,
    degreeMap,
    `${seed.titulo} ${seed.ejes_tgp} ${seed.ficha_md}`
  );
  const nodeById = new Map(allNodes.map((n) => [n.id, n]));
  const nodeByLowerLabel = new Map(allNodes.map((n) => [String(n.label || '').toLowerCase().trim(), n]));

  // Detectar si ya existe un nodo con exactamente el mismo título o external_sync_id
  const existingSameNode =
    allNodes.find((n) => String(n.label || '').toLowerCase().trim() === seed.titulo.toLowerCase().trim()) || null;

  const geminiKey = env.GEMINI_API_KEY || '';
  if (!geminiKey) {
    return new Response(JSON.stringify({ ok: false, error: 'GEMINI_API_KEY no configurada en el entorno de Cloudflare Pages' }), {
      status: 500,
      headers: jsonHeaders
    });
  }

  const prompt = `Sos el curador ontológico de la Aduana IA de The Great Puzzle Project (TGP).
Tu tarea es evaluar una Semilla de Pensamiento Propio (Carril 2) frente al catálogo real de nodos existentes en el Grafo y proponer entre 3 y 5 puentes candidatos de alta precisión conceptual o histórica.

REGLAS INQUEBRANTABLES:
1. Criterio epistémico no peyorativo: tratá fuentes clásicas, académicas, de tradición alternativa y pensamiento propio según su función documental en la historia de las ideas, jamás con tono de debunking ni descalificación.
2. Vocabulario cerrado obligatorio de 2 capas y 6 conectores:
   - layer = "analitica" (hecho documental, transmisión, contexto geohistórico o polémica histórica):
     * "SITUADO_EN"
     * "DERIVA_DE"
     * "DESMONTA_A"
   - layer = "analogica" (puentes de sentido TGP, isomorfismos estructurales, metamorfosis simbólica):
     * "RESUENA_CON"
     * "MUTA_EN"
     * "ENCARNA_HIPOTESIS"
3. Elegí "target_node_id" EXCLUSIVAMENTE de la lista [CATALOGO_NODOS_GRAFO]. Prohibido inventar IDs que no estén en esa lista.
4. Proponé entre 3 y 5 puentes variados y bien justificados.

[SEMILLA_TGP]:
- Folio: ${seed.folio}
- Origen: ${seed.source.toUpperCase()} (${seed.fecha_original || seed.anio})
- Título: ${seed.titulo}
- Ejes TGP: ${seed.ejes_tgp}
- Contenido Markdown:
${seed.ficha_md || '(Sin cuerpo adicional — evaluar por título y ejes)'}

[CATALOGO_NODOS_GRAFO (${contextNodes.length} nodos disponibles)]:
${JSON.stringify(contextNodes)}

Devolvé ÚNICAMENTE un JSON válido con esta estructura exacta:
{
  "suggested_node": {
    "label": "Nombre limpio y conciso del concepto o tesis de la semilla (máx 65 caracteres)",
    "type": "concepto",
    "epoch": "Horizonte temporal o época estudiada",
    "summary": "Síntesis clara en 2 oraciones del núcleo conceptual de la semilla.",
    "topics": ["Tema 1", "Tema 2", "Tema 3"]
  },
  "candidates": [
    {
      "target_node_id": "id-exacto-del-catalogo",
      "direction": "out",
      "layer": "analogica",
      "relation_type": "RESUENA_CON",
      "relation_label": "Frase breve del vínculo específico",
      "rationale": "Justificación concisa (1 a 2 oraciones) de por qué este puente aporta valor al grafo."
    }
  ]
}`;

  const modelsToTry = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-2.0-flash'];
  let parsed = null;
  let modelUsed = modelsToTry[0];
  let lastError = '';

  for (const modelName of modelsToTry) {
    try {
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.25,
              maxOutputTokens: 2048
            }
          })
        }
      );

      if (!gRes.ok) {
        const errTxt = await gRes.text();
        lastError = `${modelName} HTTP ${gRes.status}: ${errTxt.slice(0, 180)}`;
        continue;
      }

      const gData = await gRes.json();
      const rawText = gData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!rawText) continue;
      parsed = JSON.parse(rawText);
      modelUsed = modelName;
      break;
    } catch (err) {
      lastError = `${modelName}: ${err.message}`;
    }
  }

  if (!parsed) {
    return new Response(
      JSON.stringify({ ok: false, error: `No se pudo obtener propuesta de Aduana IA (${lastError})` }),
      { status: 502, headers: jsonHeaders }
    );
  }

  const suggestedSlug = `node-seed-${String(parsed?.suggested_node?.label || seed.titulo || seed.folio)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)}`;
  const prospectiveNodeId = existingSameNode?.id || suggestedSlug;

  const rawCandidates = Array.isArray(parsed.candidates) ? parsed.candidates : [];
  const validCandidates = [];
  const seenPairs = new Set();

  for (const c of rawCandidates) {
    let targetNode = nodeById.get(String(c.target_node_id || '').trim());
    if (!targetNode && c.target_label) {
      targetNode = nodeByLowerLabel.get(String(c.target_label).toLowerCase().trim());
    }
    if (!targetNode || targetNode.id === prospectiveNodeId) continue;

    const norm = migrateLegacyConnector(c.relation_type, c.layer, c.relation_label);
    const direction = c.direction === 'in' ? 'in' : 'out';
    const pairKey = `${direction}:${targetNode.id}:${norm.relationType}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    const srcId = direction === 'in' ? targetNode.id : prospectiveNodeId;
    const tgtId = direction === 'in' ? prospectiveNodeId : targetNode.id;
    const existingEdge = allEdges.find(
      (e) => e.source_id === srcId && e.target_id === tgtId && e.relation_type === norm.relationType
    );

    validCandidates.push({
      target_node_id: targetNode.id,
      target_label: targetNode.label,
      target_epoch: targetNode.epoch || '',
      direction,
      layer: norm.layer,
      relation_type: norm.relationType,
      relation_label: String(c.relation_label || norm.relationType).trim(),
      rationale: String(c.rationale || '').trim(),
      will_reinforce: Boolean(existingEdge),
      current_weight: existingEdge ? Number(existingEdge.weight || 1.0) : null,
      current_evidence_count: existingEdge ? Number(existingEdge.evidence_count || 1) : 0
    });

    if (validCandidates.length >= 5) break;
  }

  const allowedTypes = new Set(['autor', 'obra', 'concepto', 'acontecimiento']);
  const suggestedType = allowedTypes.has(parsed?.suggested_node?.type) ? parsed.suggested_node.type : 'concepto';

  return new Response(
    JSON.stringify({
      ok: true,
      model_used: modelUsed,
      context_nodes_evaluated: contextNodes.length,
      total_nodes_in_graph: allNodes.length,
      seed: {
        folio: seed.folio,
        source: seed.source,
        anio: seed.anio,
        fecha_original: seed.fecha_original,
        titulo: seed.titulo,
        ejes_tgp: seed.ejes_tgp
      },
      suggested_node: {
        id: prospectiveNodeId,
        existing_node_id: existingSameNode?.id || null,
        label: String(parsed?.suggested_node?.label || seed.titulo).slice(0, 80),
        type: suggestedType,
        epoch: String(parsed?.suggested_node?.epoch || `${seed.anio} · Archivo TGP`),
        summary: String(parsed?.suggested_node?.summary || seed.titulo),
        topics: Array.isArray(parsed?.suggested_node?.topics)
          ? parsed.suggested_node.topics.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
          : []
      },
      candidates: validCandidates
    }),
    { status: 200, headers: jsonHeaders }
  );
}

export async function handleAduanaAprobar(request, env, jsonHeaders) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Método POST requerido' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }), {
      status: 500,
      headers: jsonHeaders
    });
  }

  await ensureSchema(db);
  const body = await request.json();
  const seed = body.seed || {};
  const nodeInput = body.node || {};
  const approvedBridges = Array.isArray(body.approved_bridges)
    ? body.approved_bridges.filter((b) => b && b.target_node_id)
    : [];
  const isFoundationalSeed = Boolean(body.is_foundational_seed);

  const label = String(nodeInput.label || seed.titulo || '').trim();
  if (!label) {
    return new Response(JSON.stringify({ ok: false, error: 'Falta el nombre del nodo a consolidar.' }), {
      status: 400,
      headers: jsonHeaders
    });
  }

  const nodeId =
    nodeInput.existing_node_id ||
    nodeInput.id ||
    `node-seed-${label
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42)}`;

  const existingEdgesRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM bento_edges WHERE source_id = ? OR target_id = ?`)
    .bind(nodeId, nodeId)
    .first();
  const existingCount = Number(existingEdgesRow?.cnt || 0);

  if (!isFoundationalSeed && existingCount + approvedBridges.length < 2) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'ORPHAN_NODE_BLOCKED',
        error:
          'Regla Cero Nodos Huérfanos: aprobá al menos 2 puentes candidatos antes de plantar la semilla en D1 (o marcá la excepción manual de nodo semilla inicial).'
      }),
      { status: 400, headers: jsonHeaders }
    );
  }

  const allowedTypes = new Set(['autor', 'obra', 'concepto', 'acontecimiento']);
  const nodeType = allowedTypes.has(nodeInput.type) ? nodeInput.type : 'concepto';
  const topics = Array.isArray(nodeInput.topics) ? nodeInput.topics : [];
  const folio = String(seed.folio || body.folio || '').trim();
  const metaObj = {
    origin: 'aduana_semillas_tgp',
    corpus_estatuto: 'pensamiento_propio',
    folio,
    source: seed.source || 'gemini',
    fecha_original: seed.fecha_original || String(seed.anio || ''),
    is_foundational_seed: isFoundationalSeed || undefined
  };

  await db
    .prepare(
      `INSERT INTO bento_nodes (
         id, label, type, summary, epoch, topics_json, status, metadata_json, external_sync_id
       ) VALUES (?, ?, ?, ?, ?, ?, 'grounded', ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         label = excluded.label,
         summary = COALESCE(NULLIF(excluded.summary, ''), bento_nodes.summary),
         epoch = COALESCE(NULLIF(excluded.epoch, ''), bento_nodes.epoch),
         topics_json = CASE WHEN excluded.topics_json != '[]' THEN excluded.topics_json ELSE bento_nodes.topics_json END,
         external_sync_id = COALESCE(excluded.external_sync_id, bento_nodes.external_sync_id)`
    )
    .bind(
      nodeId,
      label,
      nodeType,
      String(nodeInput.summary || ''),
      String(nodeInput.epoch || ''),
      JSON.stringify(topics),
      JSON.stringify(metaObj),
      folio || null
    )
    .run();

  if (body.hub_id) {
    await db
      .prepare(`INSERT OR IGNORE INTO bento_hub_nodes (hub_id, node_id, is_primary_hub) VALUES (?, ?, 1)`)
      .bind(String(body.hub_id), nodeId)
      .run();
  }

  const results = [];
  const refLabel = folio
    ? `${folio} (${String(seed.source || 'TGP').toUpperCase()} · ${seed.fecha_original || seed.anio || ''})`
    : label;

  for (const br of approvedBridges) {
    if (br.target_node_id === nodeId) continue;
    const srcId = br.direction === 'in' ? br.target_node_id : nodeId;
    const tgtId = br.direction === 'in' ? nodeId : br.target_node_id;
    const saved = await upsertOrReinforceEdge(db, {
      source_id: srcId,
      target_id: tgtId,
      layer: br.layer,
      relation_type: br.relation_type,
      relation_label: br.relation_label || br.relation_type,
      weight: 1.0,
      book_or_source_title: `Semilla TGP · ${refLabel}`,
      evidence_book: `Semilla TGP · ${refLabel}`,
      evidence_ref: folio || refLabel,
      evidence_note: br.rationale || '',
      external_sync_id: folio || null,
      metadata: {
        origin: 'aduana_ia',
        seed_folio: folio || null,
        seed_source: seed.source || null
      }
    });
    results.push(saved);
  }

  return new Response(
    JSON.stringify({
      ok: true,
      node_id: nodeId,
      planted_bridges: results.filter((r) => !r.reinforced).length,
      reinforced_bridges: results.filter((r) => r.reinforced).length,
      edges: results
    }),
    { status: 200, headers: jsonHeaders }
  );
}
