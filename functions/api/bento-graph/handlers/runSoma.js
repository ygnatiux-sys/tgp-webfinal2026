/**
 * functions/api/bento-graph/handlers/runSoma.js
 * Síntesis dialéctica ponderada con tripletas semánticas (Motor GraphRAG v2)
 */
import { ensureSchema } from '../shared/schema.js';
import { normalizeConnector } from '../shared/connectors.js';

export async function handleRunSoma(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Método no permitido' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  if (db) await ensureSchema(db);
  const body = await request.json();
  const prompt = (body.prompt || 'Síntesis del Zeitgeist').trim();

  let nodes = [];
  let edges = [];
  if (db) {
    const [nR, eR] = await Promise.all([
      db.prepare('SELECT * FROM bento_nodes ORDER BY created_at DESC').all(),
      db.prepare('SELECT * FROM bento_edges ORDER BY weight DESC, created_at DESC').all()
    ]);
    nodes = nR.results || [];
    edges = (eR.results || []).map((e) => {
      const norm = normalizeConnector(e.relation_type, e.category, e.relation_label);
      return {
        ...e,
        category: norm.category,
        relation_type: norm.relationType,
        weight: Number(e.weight) || 5,
        book: e.book_or_source_title || e.evidence_book || 'Fuente primaria'
      };
    });
  }

  const nodeName = (id) => nodes.find((n) => n.id === id)?.label || id;
  const fmtTriplet = (e) =>
    `- **[${nodeName(e.source_id)}]** --(*${e.relation_type}*, Peso: ${e.weight}/10)--> **[${nodeName(e.target_id)}]** | 📖 *Evidencia:* ${e.book} (${e.evidence_note || e.relation_label})`;

  const filiaciones = edges.filter((e) => e.category === 'FILIACION').map(fmtTriplet);
  const tensiones = edges.filter((e) => e.category === 'TENSION').map(fmtTriplet);
  const redes = edges.filter((e) => e.category === 'RED_SOCIAL').map(fmtTriplet);
  const produccion = edges.filter((e) => e.category === 'PRODUCCION').map(fmtTriplet);

  let aiNarrative = '';
  if (env.GEMINI_API_KEY) {
    const ragContext = [
      `CONSULTA DEL INVESTIGADOR: "${prompt}"`,
      `NODOS EN EL GRAFO: ${nodes.map((n) => `${n.label} (${n.epoch || n.type})`).join('; ')}`,
      `FILIACIONES Y LINAJE:\n${filiaciones.join('\n') || 'Ninguna'}`,
      `TENSIONES Y POLÉMICAS:\n${tensiones.join('\n') || 'Ninguna'}`,
      `REDES EPISTOLARES:\n${redes.join('\n') || 'Ninguna'}`,
      `PRODUCCIÓN:\n${produccion.join('\n') || 'Ninguna'}`
    ].join('\n\n');

    try {
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Sos Soma-Wiki-Light (Motor GraphRAG v2 de The Great Puzzle Project). Redactá un ensayo historiográfico y prosopográfico en Markdown académico riguroso que responda a la consulta articulando los pesos de las relaciones, las polémicas/tensiones, las filiaciones y las obras probatorias del siguiente subgrafo:\n\n${ragContext}`
                  }
                ]
              }
            ]
          })
        }
      );
      if (gRes.ok) {
        const gData = await gRes.json();
        aiNarrative = gData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      }
    } catch {}
  }

  const reportId = `rep-${Date.now().toString(36)}`;
  const reportTitle = `Dossier TGP v2: ${prompt.slice(0, 68)}`;
  const reportMarkdown = [
    `# ${reportTitle}`,
    `**Motor Analítico:** TGP Graph Engine v2 (Tripletas Ponderadas + Louvain + Zeitgeist)`,
    `**Fecha:** ${new Date().toISOString().slice(0, 10)}`,
    ``,
    aiNarrative ? `## I. Síntesis Historiográfica & Dialéctica (Soma-Wiki-Light)\n\n${aiNarrative}\n\n---\n` : '',
    `## II. Matriz de Relaciones Ponderadas del Subgrafo`,
    `### 🟡 Filiaciones y Linaje Intelectual`,
    ...(filiaciones.length ? filiaciones : ['*Sin registros en este corte.*']),
    ``,
    `### 🔴 Tensiones, Polémicas y Censura`,
    ...(tensiones.length ? tensiones : ['*Sin registros en este corte.*']),
    ``,
    `### 🔵 Redes Epistolares y República de las Letras`,
    ...(redes.length ? redes : ['*Sin registros en este corte.*']),
    ``,
    `### 🟣 Producción Conceptual`,
    ...(produccion.length ? produccion : ['*Sin registros en este corte.*']),
    ``,
    `---`,
    `## III. Prosopografía e Iconografía Verificada`,
    ...nodes.map(
      (n) =>
        `### 🔹 ${n.label} (${n.epoch || n.type})\n- **Resumen:** ${n.summary || ''}\n${n.primary_image_url ? `![${n.label}](${n.primary_image_url})` : ''}\n`
    )
  ].join('\n');

  if (db) {
    await db
      .prepare(
        `INSERT INTO bento_reports (id, hub_id, prompt, title, report_markdown) VALUES (?, ?, ?, ?, ?)`
      )
      .bind(reportId, body.hub_id || null, prompt, reportTitle, reportMarkdown)
      .run();
  }

  return new Response(
    JSON.stringify({
      ok: true,
      report: {
        id: reportId,
        prompt,
        title: reportTitle,
        report_markdown: reportMarkdown,
        created_at: new Date().toISOString()
      },
      groundedNodes: nodes,
      autoCreatedNodes: [],
      edges
    }),
    { status: 200, headers: jsonHeaders }
  );
}

