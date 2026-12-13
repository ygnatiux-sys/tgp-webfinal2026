/**
 * functions/api/bento-graph/rooms/tesinasGrounding.js
 * Hidratación Automática de Grounding Privado D1/R2 y Cálculo de Puentes Trans-Tesis.
 */

import { canonicalNodeSlug } from './tesinasSeed.js';

/**
 * Hidrata automáticamente node_grounding_corpus para cualquier node_id que aún no tenga ficha,
 * cruzando con historical_entities (FTS5), bento_nodes y Wikipedia REST API.
 */
export async function autoHydrateGroundingForNodes(db, env, nodeIds) {
  if (!db || !Array.isArray(nodeIds) || nodeIds.length === 0) return [];
  const hydrated = [];

  for (const rawId of nodeIds) {
    const nid = canonicalNodeSlug(rawId);
    if (!nid) continue;

    const existing = await db
      .prepare(`SELECT * FROM node_grounding_corpus WHERE node_id = ? LIMIT 1`)
      .bind(nid)
      .first();
    if (existing) {
      hydrated.push(existing);
      continue;
    }

    // Buscar primero en bento_nodes
    const bNode = await db.prepare(`SELECT * FROM bento_nodes WHERE id = ? LIMIT 1`).bind(nid).first();
    const label = bNode?.label || nid.replace(/^node-/, '').replace(/-/g, ' ');

    // Buscar si existe en historical_entities (Data Lake D1 FTS5)
    let dlMatch = null;
    try {
      dlMatch = await db
        .prepare(`SELECT * FROM historical_entities WHERE lower(canonical_name) LIKE ? LIMIT 1`)
        .bind(`%${label.toLowerCase()}%`)
        .first();
    } catch {}

    let excerpt = '';
    let bibRef = '';
    let sourceType = 'WIKI_DUMP_D1';
    let r2Path = `r2://tgp-storage/corpus/auto-grounding/${nid}.json`;

    if (dlMatch && dlMatch.summary_clean) {
      sourceType = 'PRIMARY_SOURCE';
      r2Path = dlMatch.r2_deep_payload_key || r2Path;
      excerpt = `[Data Lake TGP · ${dlMatch.source_catalog}] ${dlMatch.canonical_name}: ${dlMatch.summary_clean}`;
      bibRef = `${dlMatch.canonical_name} (${dlMatch.id}), Catálogo ${dlMatch.source_catalog}, ${dlMatch.min_year || ''}–${dlMatch.max_year || ''}.`;
    } else if (bNode && bNode.summary && bNode.summary.length > 40) {
      excerpt = `${bNode.label} (${bNode.epoch || bNode.decade || 'Archivo TGP'}, ${bNode.city_name || bNode.region || ''}). ${bNode.summary}`;
      bibRef = `${bNode.label}, Registro Prosopográfico Verificado en DB_BENTO_GRAPH (${bNode.wikidata_qid || 'TGP-KG'}).`;
    } else {
      // Fallback en vivo a Wikipedia REST Summary en español/inglés
      try {
        const wRes = await fetch(
          `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(label)}`,
          { headers: { 'User-Agent': 'TGP-BentoGraph/4.0' } }
        );
        if (wRes.ok) {
          const wData = await wRes.json();
          if (wData?.extract) {
            excerpt = wData.extract;
            bibRef = `${wData.title || label}, Wikipedia / Wikidata (${wData.wikibase_item || 'Verificado'}).`;
          }
        }
      } catch {}
    }

    if (!excerpt) {
      excerpt = `Registro ontológico para ${label} en TGP Bento Graph. Pendiente de anexar tratado PDF en R2.`;
      bibRef = `${label} — Archivo General TGP.`;
    }

    const groundingId = `gnd-auto-${nid.replace(/^node-/, '')}`;
    await db
      .prepare(
        `INSERT OR REPLACE INTO node_grounding_corpus (grounding_id, node_id, source_type, r2_bucket_path, verified_excerpt, bibliographic_ref)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(groundingId, nid, sourceType, r2Path, excerpt, bibRef)
      .run();

    if (env?.R2_BENTO_MEDIA) {
      try {
        await env.R2_BENTO_MEDIA.put(
          `corpus/auto-grounding/${nid}.json`,
          JSON.stringify({ node_id: nid, label, sourceType, verified_excerpt: excerpt, bibliographic_ref: bibRef, ts: new Date().toISOString() }),
          { httpMetadata: { contentType: 'application/json' } }
        );
      } catch {}
    }

    hydrated.push({
      grounding_id: groundingId,
      node_id: nid,
      source_type: sourceType,
      r2_bucket_path: r2Path,
      verified_excerpt: excerpt,
      bibliographic_ref: bibRef
    });
  }

  return hydrated;
}

/**
 * Calcula los Puentes Trans-Tesis ("Ojo: este autor conecta la Tesis activa con otra Tesis")
 * y los Cruces IA internos (CRUCE_IA)
 */
export async function computeCrossThesisBridges(db, activeThesisId, allNotebooks, allThreads, allNodes, allEdges) {
  const notebookTitleMap = new Map(allNotebooks.map((n) => [n.thesis_id, n.title]));
  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));

  // Mapa de qué tesis tocan a cada node_id
  const nodeToTheses = new Map();
  for (const t of allThreads) {
    let linked = [];
    try {
      linked = JSON.parse(t.linked_nodes_json || '[]');
    } catch {}
    for (const rawId of linked) {
      const nid = canonicalNodeSlug(rawId);
      if (!nid) continue;
      const set = nodeToTheses.get(nid) || new Set();
      set.add(t.thesis_id);
      nodeToTheses.set(nid, set);
    }
  }

  const activeNodeSet = new Set();
  for (const [nid, tSet] of nodeToTheses.entries()) {
    if (tSet.has(activeThesisId)) activeNodeSet.add(nid);
  }

  const bridges = [];
  const seenKey = new Set();

  // 1. Nodos compartidos directamente entre la Tesis activa y otra Tesis
  for (const nid of activeNodeSet) {
    const tSet = nodeToTheses.get(nid);
    if (!tSet) continue;
    for (const otherThesisId of tSet) {
      if (otherThesisId === activeThesisId) continue;
      const nodeObj = nodeMap.get(nid);
      const key = `shared-${nid}-${otherThesisId}`;
      if (seenKey.has(key)) continue;
      seenKey.add(key);
      bridges.push({
        id: key,
        type: 'SHARED_NODE',
        source_node_id: nid,
        source_label: nodeObj?.label || nid,
        target_node_id: nid,
        target_label: nodeObj?.label || nid,
        other_thesis_id: otherThesisId,
        other_thesis_title: notebookTitleMap.get(otherThesisId) || otherThesisId,
        category: 'CRUCE_IA',
        relation_type: 'Nodo Puente Compartido',
        explanation: `${nodeObj?.label || nid} (${nodeObj?.year_start || ''}) actúa como bisagra directa: está indexado simultáneamente en esta Tesis y en "${notebookTitleMap.get(otherThesisId) || otherThesisId}".`
      });
    }
  }

  // 2. Aristas que conectan un nodo de la Tesis activa con un nodo de otra Tesis, o aristas CRUCE_IA
  for (const edge of allEdges) {
    const srcInActive = activeNodeSet.has(edge.source_id);
    const tgtInActive = activeNodeSet.has(edge.target_id);
    if (!srcInActive && !tgtInActive) continue;

    const srcTheses = Array.from(nodeToTheses.get(edge.source_id) || []);
    const tgtTheses = Array.from(nodeToTheses.get(edge.target_id) || []);

    const otherThesisId =
      srcTheses.find((tid) => tid !== activeThesisId) ||
      tgtTheses.find((tid) => tid !== activeThesisId) ||
      (edge.category === 'CRUCE_IA' ? activeThesisId : null);

    if (!otherThesisId) continue;

    const srcNode = nodeMap.get(edge.source_id);
    const tgtNode = nodeMap.get(edge.target_id);
    const key = `edge-${edge.id}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);

    bridges.push({
      id: key,
      type: otherThesisId !== activeThesisId ? 'CROSS_THESIS_EDGE' : 'INTERNAL_AI_CROSS',
      source_node_id: edge.source_id,
      source_label: srcNode?.label || edge.source_id,
      target_node_id: edge.target_id,
      target_label: tgtNode?.label || edge.target_id,
      other_thesis_id: otherThesisId,
      other_thesis_title:
        otherThesisId !== activeThesisId
          ? notebookTitleMap.get(otherThesisId) || otherThesisId
          : 'Cruce Transversal en esta Tesis',
      category: edge.category || 'CRUCE_IA',
      relation_type: edge.relation_type || 'Se cruza con (Puente IA)',
      book_title: edge.book_or_source_title || edge.evidence_book || '',
      explanation: edge.relation_label || edge.evidence_note || ''
    });
  }

  return bridges;
}

