/**
 * functions/api/bento-graph/rooms/tesinasQuery.js
 * Consultas GET del Atelier de Tesinas:
 * - Listado de Cuadernos con contadores
 * - Hilos con pulpa, citas y alertas enriquecidas
 * - Nodos y aristas asociados a la tesis activa
 * - Corpus de Grounding D1/R2 de la tesis
 * - Puentes Trans-Tesis y Cruces IA
 * - Capítulos compilados
 */

import { canonicalNodeSlug, formatIngCode } from './tesinasSeed.js';
import { computeCrossThesisBridges } from './tesinasGrounding.js';
import { normalizeConnector } from './mediaDelegator.js';

export async function handleTesinasQuery(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  const url = new URL(request.url);
  const requestedThesisId = (url.searchParams.get('thesis_id') || '').trim();

  const [notebooksR, allThreadsR, allChaptersR, allNodesR, allEdgesR, allGroundingR] = await Promise.all([
    db.prepare(`SELECT * FROM thesis_notebooks ORDER BY created_at ASC`).all(),
    db.prepare(`SELECT * FROM ingestion_threads ORDER BY sort_order ASC, ing_id ASC`).all(),
    db.prepare(`SELECT * FROM thesis_compiled_chapters ORDER BY chapter_number ASC, created_at DESC`).all(),
    db.prepare(`SELECT * FROM bento_nodes WHERE COALESCE(estatuto_grafo, 'canonico') = 'canonico' ORDER BY year_start ASC, label ASC`).all(),
    db.prepare(`SELECT * FROM bento_edges WHERE COALESCE(estatuto_grafo, 'canonico') = 'canonico' ORDER BY weight DESC`).all(),
    db.prepare(`SELECT * FROM node_grounding_corpus`).all()
  ]);

  const notebooks = notebooksR.results || [];
  const allThreads = allThreadsR.results || [];
  const allChapters = allChaptersR.results || [];
  const allNodes = allNodesR.results || [];
  const allEdges = allEdgesR.results || [];
  const allGrounding = allGroundingR.results || [];

  const activeThesisId =
    requestedThesisId && notebooks.some((n) => n.thesis_id === requestedThesisId)
      ? requestedThesisId
      : notebooks[0]?.thesis_id || 'tesis-01-civilizacion-madre';

  const activeNotebook = notebooks.find((n) => n.thesis_id === activeThesisId) || notebooks[0] || null;

  // Enriquecer cada notebook con contadores
  const enrichedNotebooks = notebooks.map((nb) => {
    const nbThreads = allThreads.filter((t) => t.thesis_id === nb.thesis_id);
    const nbChapters = allChapters.filter((c) => c.thesis_id === nb.thesis_id);
    return {
      ...nb,
      thread_count: nbThreads.length,
      chapter_count: nbChapters.length,
      threads_preview: nbThreads.map((t) => ({
        ing_id: t.ing_id,
        ing_code: formatIngCode(t.ing_id),
        source_ai: t.source_ai || 'CLAUDE',
        stage_title: t.stage_title
      }))
    };
  });

  const activeThreads = allThreads
    .filter((t) => t.thesis_id === activeThesisId)
    .map((t) => {
      let quotes = [];
      let alerts = [];
      let linkedNodes = [];
      try {
        quotes = JSON.parse(t.extracted_quotes_json || '[]');
      } catch {}
      try {
        alerts = JSON.parse(t.verification_alerts_json || '[]');
      } catch {}
      try {
        linkedNodes = JSON.parse(t.linked_nodes_json || '[]').map(canonicalNodeSlug).filter(Boolean);
      } catch {}
      return {
        ...t,
        ing_code: formatIngCode(t.ing_id),
        extracted_quotes: quotes,
        verification_alerts: alerts,
        linked_nodes: linkedNodes
      };
    });

  // Nodos tocados en la tesis activa
  const activeNodeIdSet = new Set();
  for (const t of activeThreads) {
    for (const nid of t.linked_nodes) activeNodeIdSet.add(nid);
  }

  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
  const thesisNodes = Array.from(activeNodeIdSet)
    .map((id) => nodeMap.get(id))
    .filter(Boolean);

  // Aristas donde al menos un extremo pertenece a la tesis activa
  const thesisEdges = allEdges
    .filter((e) => activeNodeIdSet.has(e.source_id) || activeNodeIdSet.has(e.target_id))
    .map((e) => {
      const norm = normalizeConnector(e.relation_type, e.category, e.relation_label);
      return {
        ...e,
        category: norm.category,
        relation_type: norm.relationType,
        source_label: nodeMap.get(e.source_id)?.label || e.source_id,
        target_label: nodeMap.get(e.target_id)?.label || e.target_id
      };
    });

  // Grounding asociado a los nodos de la tesis activa
  const groundingByNode = new Map();
  for (const g of allGrounding) {
    const slug = canonicalNodeSlug(g.node_id);
    const list = groundingByNode.get(slug) || [];
    list.push({
      ...g,
      node_id: slug,
      node_label: nodeMap.get(slug)?.label || slug
    });
    groundingByNode.set(slug, list);
  }

  const thesisGrounding = [];
  for (const nid of activeNodeIdSet) {
    const records = groundingByNode.get(nid) || [];
    if (records.length > 0) {
      thesisGrounding.push(...records);
    } else {
      const bNode = nodeMap.get(nid);
      if (bNode) {
        thesisGrounding.push({
          grounding_id: `gnd-node-${nid}`,
          node_id: nid,
          node_label: bNode.label,
          source_type: 'WIKI_DUMP_D1',
          r2_bucket_path: `r2://tgp-storage/bento-graph/${nid}.json`,
          verified_excerpt: `${bNode.label} (${bNode.epoch || bNode.year_start || ''}, ${bNode.city_name || ''}): ${bNode.summary || ''}`,
          bibliographic_ref: `${bNode.label} — DB_BENTO_GRAPH (${bNode.wikidata_qid || 'Verificado'})`
        });
      }
    }
  }

  const crossThesisBridges = await computeCrossThesisBridges(
    db,
    activeThesisId,
    notebooks,
    allThreads,
    allNodes,
    allEdges
  );

  const activeChapters = allChapters
    .filter((c) => c.thesis_id === activeThesisId)
    .map((c) => {
      let sourceIds = [];
      let footnotes = [];
      try {
        sourceIds = JSON.parse(c.source_ing_ids_json || '[]');
      } catch {}
      try {
        footnotes = JSON.parse(c.footnotes_json || '[]');
      } catch {}
      return {
        ...c,
        source_ing_ids: sourceIds,
        footnotes
      };
    });

  return new Response(
    JSON.stringify({
      ok: true,
      activeThesisId,
      activeNotebook,
      notebooks: enrichedNotebooks,
      threads: activeThreads,
      thesisNodes,
      thesisEdges,
      groundingCorpus: thesisGrounding,
      crossThesisBridges,
      compiledChapters: activeChapters
    }),
    { status: 200, headers: jsonHeaders }
  );
}

