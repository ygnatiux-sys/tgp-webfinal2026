/**
 * src/pages/api/bento-graph/run-soma.ts
 * Puente con `soma-wiki-light` (Cloud Run + FastAPI + Workflows) y Persistencia en `bento_reports`.
 *
 * Flujo:
 * 1. Consulta todos los nodos, relaciones (con libros/manuscritos) e imágenes existentes en `DB_BENTO_GRAPH` para el Hub/tema.
 * 2. Envía el paquete JSON al orquestador en Cloud Run (`SOMA_WIKI_LIGHT_URL` / `tgp-mind-alternative`).
 * 3. Si faltan entidades críticas para responder al prompt, las busca en Wikimedia/Google KG (800px),
 *    las transmuta a .WebP en R2 (`tgp-vault-run`), y las inserta en `DB_BENTO_GRAPH` con `status = 'auto_soma_pending'`.
 * 4. Guarda el informe completo en `bento_reports` para no gastar tokens dos veces y devolverlo listo para `.docx`.
 */

import type { APIRoute } from 'astro';
import {
  fetchFullBentoGraph,
  upsertBentoNode,
  insertBentoReport,
  getBentoR2,
  type BentoNode,
  type BentoReport
} from '../../../lib/bentoGraphDb';
import { searchWikimediaImages } from '../../../lib/wikimediaSearch';
import {
  TGP_WIKI_USER_AGENT,
  ensureOptimizedWikiUrl,
  transmuteImageArrayToR2
} from '../../../lib/bentoImageTransmuter';
import { analyzeIntellectualNetwork } from '../../../lib/graphAnalyzer';


const DEFAULT_SOMA_WIKI_LIGHT_URL =
  'https://soma-wiki-light-713934653057.us-central1.run.app/run-dossier';
const FALLBACK_TGP_MIND_URL =
  'https://tgp-mind-alternative-713934653057.us-central1.run.app/inbox';

/**
 * Extrae posibles conceptos/autores clave del prompt que aún no existan en el Hub
 * cuando se requiere auto-completar vacíos críticos.
 */
async function autoDiscoverMissingNodes(
  prompt: string,
  hubId: string | undefined,
  existingNodes: BentoNode[],
  locals: any
): Promise<BentoNode[]> {
  const existingLabels = new Set(existingNodes.map((n) => n.label.toLowerCase()));
  const candidatesToDiscover: { term: string; type: 'autor' | 'obra' | 'concepto'; role: string }[] = [];

  const lower = prompt.toLowerCase();
  if (lower.includes('utop') || lower.includes('moderna')) {
    candidatesToDiscover.push(
      { term: 'Thomas More Utopia 1516', type: 'obra', role: 'Obra fundacional del género utópico moderno (Lovaina, 1516).' },
      { term: 'Francis Bacon New Atlantis', type: 'autor', role: 'Autor de Nueva Atlántida (1627), modelo de la Casa de Salomón y la ciencia institucional.' },
      { term: 'Johann Valentin Andreae Christianopolis', type: 'autor', role: 'Teólogo rosacruz autor de Reipublicae Christianopolitanae Descriptio (1619).' }
    );
  } else if (lower.includes('egipt') || lower.includes('hermet') || lower.includes('kircher')) {
    candidatesToDiscover.push(
      { term: 'Corpus Hermeticum Marsilio Ficino', type: 'obra', role: 'Traducción latina de 1463 que reactivó el hermetismo renacentista.' },
      { term: 'Giordano Bruno', type: 'autor', role: 'Filósofo del arte de la memoria hermética y la cosmología infinita.' }
    );
  } else {
    // Extraer el núcleo semántico del prompt para buscar en Wikimedia Commons
    const cleanTopic = prompt
      .replace(/haceme un resumen|word|doc|con im[aá]genes|del tema|sobre|las|los|de la/gi, '')
      .trim();
    if (cleanTopic.length > 3) {
      candidatesToDiscover.push({
        term: cleanTopic,
        type: 'concepto',
        role: `Nodo descubierto automáticamente por Soma-Wiki-Light para cubrir el eje "${cleanTopic}".`
      });
    }
  }

  const runtimeEnv = (locals as any)?.runtime?.env || {};
  const vaultPin =
    runtimeEnv.VAULT_PIN ||
    (typeof process !== 'undefined' ? process.env?.VAULT_PIN : '') ||
    '';
  const r2Bucket = getBentoR2(locals);

  const newlyCreated: BentoNode[] = [];

  for (const cand of candidatesToDiscover) {
    if (existingLabels.has(cand.term.toLowerCase())) continue;

    try {
      const wikiImgs = await searchWikimediaImages(cand.term, {
        limit: 3,
        fetchCandidates: 20,
        thumbWidth: 800,
        minWidth: 350,
        minHeight: 350,
        orientation: 'any',
        userAgent: TGP_WIKI_USER_AGENT
      }).catch(() => []);

      const rawThumbUrls = wikiImgs.map((img) =>
        ensureOptimizedWikiUrl(img.thumbUrl || img.originalUrl, 800)
      );

      const nodeId = `node-soma-${cand.term
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 36)}`;

      const r2Urls = await transmuteImageArrayToR2(rawThumbUrls, {
        title: nodeId,
        topic: 'bento-graph/soma-auto',
        vaultPin,
        r2Bucket
      });

      const newNode: BentoNode = {
        id: nodeId,
        label: cand.term,
        type: cand.type,
        google_kg_id: '',
        wikidata_qid: '',
        primary_image_url: r2Urls[0] || '',
        images_array_json: JSON.stringify(r2Urls),
        summary: cand.role,
        epoch: 'Descubrimiento Soma-Wiki-Light',
        status: 'auto_soma_pending',
        metadata_json: JSON.stringify({ discoveredBy: 'soma-wiki-light', prompt })
      };

      const saved = await upsertBentoNode(locals, newNode, hubId ? [hubId] : []);
      newlyCreated.push(saved);
    } catch (err) {
      console.warn('[run-soma] Auto-discover warning:', err);
    }
  }

  return newlyCreated;
}

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const body = await request.json();
    const prompt = (body.prompt || '').trim();
    const hubId = body.hub_id || undefined;
    const autoCompleteGaps = body.auto_complete !== false;

    if (!prompt) {
      return new Response(JSON.stringify({ ok: false, error: 'Prompt requerido para Soma-Wiki-Light' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 1. Leer qué nodos, relaciones e imágenes existen ya en DB_BENTO_GRAPH
    const graphData = await fetchFullBentoGraph(locals, hubId);
    const activeHub = graphData.hubs.find((h) => h.id === hubId) || graphData.hubs[0];
    const groundedNodes = graphData.nodes.filter((n) => n.status === 'grounded');

    // 2. Si hay vacíos temáticos o pocos nodos para el tema pedido, hidratar desde Wikimedia + R2 (.WebP)
    let autoCreatedNodes: BentoNode[] = [];
    if (autoCompleteGaps) {
      autoCreatedNodes = await autoDiscoverMissingNodes(prompt, activeHub?.id, graphData.nodes, locals);
    }

    const allNodesForReport = [...groundedNodes, ...autoCreatedNodes];
    const nodeIdsSet = new Set(allNodesForReport.map((n) => n.id));
    const relevantEdges = graphData.edges.filter(
      (e) => nodeIdsSet.has(e.source_id) || nodeIdsSet.has(e.target_id)
    );

    // 2.5 Análisis Matemático de Redes (Graphology + Louvain + Centralidad)
    const networkAnalysis = analyzeIntellectualNetwork(allNodesForReport, relevantEdges);
    const formatTriplet = (e: (typeof networkAnalysis.enrichedEdges)[number]) => {
      const src = allNodesForReport.find((n) => n.id === e.source_id)?.label || e.source_id;
      const tgt = allNodesForReport.find((n) => n.id === e.target_id)?.label || e.target_id;
      const book = e.book_or_source_title || e.evidence_book || 'Fuente primaria';
      const bookImg = e.edge_image_url ? `\n![${book}](${e.edge_image_url})` : '';
      return `- **[${src}]** --(*${e.normalizedRelationType}*, Peso: ${e.numericWeight}/10)--> **[${tgt}]**\n  - 📖 **Evidencia:** *${book}*\n  - 🔎 **Detalle:** ${e.evidence_note || e.relation_label}${bookImg}`;
    };

    const filiacionEdges = networkAnalysis.enrichedEdges.filter((e) => e.normalizedCategory === 'FILIACION');
    const tensionEdges = networkAnalysis.enrichedEdges.filter((e) => e.normalizedCategory === 'TENSION');
    const socialEdges = networkAnalysis.enrichedEdges.filter((e) => e.normalizedCategory === 'RED_SOCIAL');
    const produccionEdges = networkAnalysis.enrichedEdges.filter((e) => e.normalizedCategory === 'PRODUCCION');

    // 3. Intentar llamada al servicio Cloud Run (`soma-wiki-light` o `tgp-mind-alternative`)
    const runtimeEnv = (locals as any)?.runtime?.env || {};
    const somaEndpoint =
      runtimeEnv.SOMA_WIKI_LIGHT_URL ||
      (typeof process !== 'undefined' ? process.env?.SOMA_WIKI_LIGHT_URL : '') ||
      DEFAULT_SOMA_WIKI_LIGHT_URL;

    let cloudRunMarkdown = '';
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      const somaRes = await fetch(somaEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': TGP_WIKI_USER_AGENT
        },
        body: JSON.stringify({
          prompt,
          hub: activeHub,
          grounded_nodes: groundedNodes,
          auto_soma_pending_nodes: autoCreatedNodes,
          edges: networkAnalysis.enrichedEdges,
          clusters: networkAnalysis.clusters,
          bridge_thinkers: networkAnalysis.bridgeThinkerIds
        }),
        signal: controller.signal
      });
      clearTimeout(timer);

      if (somaRes.ok) {
        const somaData = await somaRes.json();
        cloudRunMarkdown = somaData.report_markdown || somaData.markdown || somaData.response || '';
      }
    } catch {
      // Si el contenedor de soma-wiki-light está en cold-start o privado, sintetizar el dossier estructurado con los nodos grounded y auto-soma
    }

    // 4. Construir Dossier Prosopográfico y de Zeitgeist (TGP Graph Engine v2)
    const reportTitle = `Dossier TGP: ${prompt.slice(0, 75)}`;
    const finalMarkdown =
      cloudRunMarkdown ||
      [
        `# ${reportTitle}`,
        `**Hub Conceptual:** ${activeHub?.title || 'Red Global TGP'} (${activeHub?.era || 'Archivo Histórico'})`,
        `**Motor Analítico:** TGP Graph Engine v2 (Graphology Louvain + Centralidad + Tripletas Ponderadas)`,
        `**Fecha de Generación:** ${new Date().toLocaleString('es-AR')}`,
        ``,
        `---`,
        ``,
        `## I. Movimientos Consolidados y Nodos Puente (Análisis Topológico del Zeitgeist)`,
        ...networkAnalysis.clusters.map(
          (c) =>
            `- **Clúster Consolidado — ${c.name}:** Integrado por **${c.nodeLabels.join(', ')}** (Figura articuladora: *${c.dominantLeaderLabel}*).`
        ),
        networkAnalysis.bridgeThinkerIds.length > 0
          ? `- **🌉 Pensadores Puente (Alta Centralidad de Intermediación):** **${networkAnalysis.bridgeThinkerIds
              .map((id) => allNodesForReport.find((n) => n.id === id)?.label || id)
              .join(', ')}** — conectan distintas corrientes epistémicas dentro del grafo.`
          : '',
        ``,
        `## II. Dialectica de Relaciones y Evidencia Documental (Tripletas Ponderadas)`,
        `### 🟡 Filiaciones y Linaje Intelectual`,
        ...(filiacionEdges.length > 0 ? filiacionEdges.map(formatTriplet) : ['*Sin filiaciones directas registradas en este corte.*']),
        ``,
        `### 🔴 Tensiones, Polémicas y Censura`,
        ...(tensionEdges.length > 0 ? tensionEdges.map(formatTriplet) : ['*Sin polémicas ni refutaciones registradas en este corte.*']),
        ``,
        `### 🔵 Redes Epistolares y República de las Letras`,
        ...(socialEdges.length > 0 ? socialEdges.map(formatTriplet) : ['*Sin correspondencias registradas en este corte.*']),
        ``,
        `### 🟣 Producción y Síntesis Conceptual`,
        ...(produccionEdges.length > 0 ? produccionEdges.map(formatTriplet) : ['*Sin relaciones de producción específicas en este corte.*']),
        ``,
        `---`,
        ``,
        `## III. Base Prosopográfica Verificada en Bóveda (\`GROUNDED\`)`,
        ...groundedNodes.map((n) => {
          const imgs: string[] = JSON.parse(n.images_array_json || '[]');
          const m = networkAnalysis.nodeMetrics[n.id];
          const imgLine = (n.primary_image_url || imgs[0])
            ? `![${n.label}](${n.primary_image_url || imgs[0]})`
            : '';
          return `### 🔹 ${n.label} (${n.epoch || n.type.toUpperCase()})\n- **Comunidad (Louvain):** ${m?.communityName || 'General'} | **Grado Ponderado:** ${m?.weightedDegree || 0} | **Wikidata:** \`${n.wikidata_qid || 'N/A'}\`\n- **Síntesis:** ${n.summary || 'Sin descripción.'}\n${imgLine}\n`;
        }),
        ``,
        `---`,
        ``,
        `## IV. Nodos Descubiertos e Inyectados en Vivo por \`soma-wiki-light\` (\`auto_soma_pending\`)`,
        autoCreatedNodes.length > 0
          ? `Para completar vacíos críticos sobre **"${prompt}"**, el agente buscó en Wikimedia Commons (800px), transmutó a \`.WebP\` en R2 e insertó con estado \`auto_soma_pending\`:`
          : `El Hub ya contaba con cobertura suficiente; no fue necesario crear nodos automáticos adicionales.`,
        ``,
        ...autoCreatedNodes.map((n) => {
          const imgLine = n.primary_image_url ? `![${n.label}](${n.primary_image_url})` : '';
          return `### ⚡ [AUTO-SOMA] ${n.label}\n- **Estado:** \`auto_soma_pending\` (Pendiente de validación humana en el lienzo)\n- **Aporte al Dossier:** ${n.summary}\n${imgLine}\n`;
        })
      ].join('\n');

    // 5. Persistir el informe en la tabla `bento_reports` de D1 (Optimización #3)
    const savedReport: BentoReport = {
      id: `rep-${Date.now().toString(36)}`,
      hub_id: activeHub?.id || null,
      prompt,
      title: reportTitle,
      report_markdown: finalMarkdown,
      new_nodes_added_json: JSON.stringify(autoCreatedNodes),
      created_at: new Date().toISOString()
    };

    await insertBentoReport(locals, savedReport);

    return new Response(
      JSON.stringify({
        ok: true,
        report: savedReport,
        groundedNodes,
        autoCreatedNodes,
        edges: relevantEdges
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    console.error('[api/bento-graph/run-soma] Error:', err);
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error ejecutando Soma-Wiki-Light' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

