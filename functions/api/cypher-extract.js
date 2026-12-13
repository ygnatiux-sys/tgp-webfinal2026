/**
 * functions/api/cypher-extract.js
 * Cloudflare Pages Function nativa para extracción ontológica hacia Cypher (Neo4j).
 * Motor de 3 Niveles de Resiliencia:
 * 1. Google Knowledge Graph Search API (si existe KNOWLEDGE_GRAPH_API_KEY dedicada)
 * 2. Gemini 2.5 Flash (Compilador Ontológico TGP)
 * 3. Wikipedia REST API Universal (Zero-Config, sin necesidad de credenciales)
 */

export async function onRequestPost(context) {
  try {
    const { query } = await context.request.json();
    const cleanQuery = (query || '').trim();

    if (cleanQuery.length < 2) {
      return new Response(JSON.stringify({ error: "El término de búsqueda debe tener al menos 2 caracteres." }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const kgApiKey = context.env?.KNOWLEDGE_GRAPH_API_KEY;
    const aiApiKey = context.env?.GEMINI_API_KEY;

    // ─────────────────────────────────────────────────────────────────────────
    // TIER 1: Google Knowledge Graph Search API
    // ─────────────────────────────────────────────────────────────────────────
    if (kgApiKey) {
      try {
        const endpoint = `https://kgsearch.googleapis.com/v1/entities:search?query=${encodeURIComponent(cleanQuery)}&key=${kgApiKey}&limit=1&indent=true`;
        const res = await fetch(endpoint, { headers: { 'Accept': 'application/json' } });

        if (res.ok) {
          const data = await res.json();
          const item = data.itemListElement?.[0]?.result;

          if (item) {
            const name = item.name || cleanQuery;
            const description = item.description || "Sin descripción corta en Google KG";
            const types = item['@type'] || [];

            let labelTGP = 'Concept';
            if (types.includes('Person') || types.includes('Organization')) {
              labelTGP = 'Agent';
            } else if (types.includes('Place') || types.includes('AdministrativeArea')) {
              labelTGP = 'Locus';
            } else if (types.includes('Event')) {
              labelTGP = 'Event';
            }

            const safeName = name.replace(/'/g, "\\'");
            const safeDesc = description.replace(/'/g, "\\'");
            const cypher = `MERGE (n:${labelTGP} {name: '${safeName}'})\nON CREATE SET n.desc = '${safeDesc}', n.createdAt = datetime()\nRETURN n;`;

            return new Response(JSON.stringify({
              name,
              description,
              detailedDescription: item.detailedDescription?.articleBody || '',
              url: item.detailedDescription?.url || item.url || '',
              type: types.join(', '),
              labelTGP,
              cypher,
              source: 'GOOGLE_KG'
            }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            });
          }
        }
      } catch {}
    }

    // ─────────────────────────────────────────────────────────────────────────
    // TIER 2: Gemini 2.5 Flash (Extracción y Clasificación Ontológica)
    // ─────────────────────────────────────────────────────────────────────────
    if (aiApiKey) {
      try {
        const prompt = `Eres el motor ontológico de The Great Puzzle Project (TGP Grapher).
Dada la entidad o concepto: "${cleanQuery}", extrae y clasifica en formato JSON estricto:
{
  "name": "Nombre canónico formal",
  "description": "Descripción enciclopédica concisa (1 o 2 oraciones)",
  "detailedDescription": "Resumen histórico y prosopográfico contextualizado (máx 250 palabras)",
  "url": "URL a Wikipedia o referencia histórica",
  "type": "Categorías formales separadas por coma",
  "labelTGP": "Agent | Concept | Locus | Event"
}
Reglas para labelTGP:
- "Agent": Personas históricas, organizaciones, autores, dinastías, pueblos.
- "Locus": Ciudades, yacimientos arqueológicos, templos, regiones, monumentos físicos.
- "Event": Batallas, concilios, cataclismos, períodos históricos, revoluciones.
- "Concept": Ideas filosóficas, doctrinas, mitos, textos sagrados, símbolos.`;

        const smartModel = (context.env?.GEMINI_MODEL_SMART || 'gemini-3.8-flash').trim();
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${smartModel}:generateContent?key=${aiApiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                thinkingConfig: { thinkingLevel: 'low' }
              }
            })
          }
        );

        if (gRes.ok) {
          const gData = await gRes.json();
          const parsed = JSON.parse(gData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
          if (parsed?.name) {
            const name = parsed.name;
            const description = parsed.description || `Registro ontológico para ${name}`;
            const labelTGP = parsed.labelTGP || 'Concept';
            const safeName = name.replace(/'/g, "\\'");
            const safeDesc = description.replace(/'/g, "\\'");
            const cypher = `MERGE (n:${labelTGP} {name: '${safeName}'})\nON CREATE SET n.desc = '${safeDesc}', n.createdAt = datetime()\nRETURN n;`;

            return new Response(JSON.stringify({
              name,
              description,
              detailedDescription: parsed.detailedDescription || '',
              url: parsed.url || '',
              type: parsed.type || 'Entidad Histórica',
              labelTGP,
              cypher,
              source: 'GEMINI_AI'
            }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            });
          }
        }
      } catch {}
    }

    // ─────────────────────────────────────────────────────────────────────────
    // TIER 3: Wikipedia REST API (Fallback de Alta Disponibilidad sin API Keys)
    // ─────────────────────────────────────────────────────────────────────────
    const wikiLangs = ['es', 'en'];
    for (const lang of wikiLangs) {
      try {
        const wRes = await fetch(
          `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanQuery)}`,
          { headers: { 'User-Agent': 'TGP-Grapher/4.0' } }
        );

        if (wRes.ok) {
          const wData = await wRes.json();
          if (wData?.title) {
            const name = wData.title;
            const description = wData.description || wData.extract?.slice(0, 160) || 'Entidad ontológica';
            const textCorpus = `${wData.description || ''} ${wData.extract || ''}`.toLowerCase();

            let labelTGP = 'Concept';
            if (/(ciudad|sitio|yacimiento|ruinas|templo|capital|región|isla|río|montaña|país|castillo|valle)/i.test(textCorpus)) {
              labelTGP = 'Locus';
            } else if (/(filósofo|escritor|arqueólogo|rey|emperador|psicólogo|científico|orden|dinastía|pueblo|autor)/i.test(textCorpus)) {
              labelTGP = 'Agent';
            } else if (/(batalla|guerra|revolución|concilio|terremoto|diluvio|asedio|expedición|tratado)/i.test(textCorpus)) {
              labelTGP = 'Event';
            }

            const safeName = name.replace(/'/g, "\\'");
            const safeDesc = description.replace(/'/g, "\\'");
            const cypher = `MERGE (n:${labelTGP} {name: '${safeName}'})\nON CREATE SET n.desc = '${safeDesc}', n.createdAt = datetime()\nRETURN n;`;

            return new Response(JSON.stringify({
              name,
              description,
              detailedDescription: wData.extract || '',
              url: wData.content_urls?.desktop?.page || '',
              type: wData.description || 'Entidad Histórica',
              labelTGP,
              cypher,
              source: `WIKIPEDIA_${lang.toUpperCase()}`
            }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            });
          }
        }
      } catch {}
    }

    return new Response(JSON.stringify({ error: `No se encontró información ontológica para '${cleanQuery}' en ninguna fuente.` }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || "Error procesando entidad" }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
