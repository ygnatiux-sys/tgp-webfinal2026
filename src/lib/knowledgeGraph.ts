/**
 * knowledgeGraph.ts
 * Motor ontológico TGP rescatado de L2-01-script.
 * Conecta con Google Knowledge Graph Search API, Gemini Flash o Wikipedia
 * y genera sentencias Cypher (Neo4j).
 */

export interface KGEntityResult {
  name: string;
  description: string;
  detailedDescription?: string;
  url?: string;
  type: string;
  labelTGP: 'Agent' | 'Concept' | 'Locus' | 'Event';
  cypher: string;
}

export async function extractEntityToCypher(
  query: string,
  apiKey?: string
): Promise<KGEntityResult> {
  const cleanQuery = (query || '').trim();
  if (cleanQuery.length < 2) {
    throw new Error("El término de búsqueda debe tener al menos 2 caracteres.");
  }

  // 1. Intentar Google Knowledge Graph Search API si se pasó una API key
  if (apiKey) {
    try {
      const endpoint = `https://kgsearch.googleapis.com/v1/entities:search?query=${encodeURIComponent(
        cleanQuery
      )}&key=${apiKey}&limit=1&indent=true`;

      const res = await fetch(endpoint, {
        headers: { 'Accept': 'application/json' }
      });

      if (res.ok) {
        const data = await res.json() as any;
        const item = data.itemListElement?.[0]?.result;

        if (item) {
          const name = item.name || cleanQuery;
          const description = item.description || "Sin descripción corta en Google";
          const types: string[] = item['@type'] || [];

          let labelTGP: 'Agent' | 'Concept' | 'Locus' | 'Event' = 'Concept';
          if (types.includes('Person') || types.includes('Organization')) {
            labelTGP = 'Agent';
          } else if (types.includes('Place') || types.includes('AdministrativeArea')) {
            labelTGP = 'Locus';
          } else if (types.includes('Event')) {
            labelTGP = 'Event';
          }

          const safeName = name.replace(/'/g, "\\'");
          const safeDesc = description.replace(/'/g, "\\'");
          const cypher = `MERGE (n:${labelTGP} { name: '${safeName}' })\nON CREATE SET n.definicion = '${safeDesc}', n.creadoEn = datetime()\nRETURN n;`;

          return {
            name,
            description,
            detailedDescription: item.detailedDescription?.articleBody,
            url: item.detailedDescription?.url || item.url,
            type: types[0] || 'Thing',
            labelTGP,
            cypher
          };
        }
      }
    } catch {}
  }

  // 2. Fallback Universal a Wikipedia REST API
  const wikiLangs = ['es', 'en'];
  for (const lang of wikiLangs) {
    try {
      const wRes = await fetch(
        `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanQuery)}`,
        { headers: { 'User-Agent': 'TGP-Grapher/4.0' } }
      );
      if (wRes.ok) {
        const wData = await wRes.json() as any;
        if (wData?.title) {
          const name = wData.title;
          const description = wData.description || wData.extract?.slice(0, 160) || 'Entidad ontológica';
          const textCorpus = `${wData.description || ''} ${wData.extract || ''}`.toLowerCase();

          let labelTGP: 'Agent' | 'Concept' | 'Locus' | 'Event' = 'Concept';
          if (/(ciudad|sitio|yacimiento|ruinas|templo|capital|región|isla|río|montaña|país|castillo|valle)/i.test(textCorpus)) {
            labelTGP = 'Locus';
          } else if (/(filósofo|escritor|arqueólogo|rey|emperador|psicólogo|científico|orden|dinastía|pueblo|autor)/i.test(textCorpus)) {
            labelTGP = 'Agent';
          } else if (/(batalla|guerra|revolución|concilio|terremoto|diluvio|asedio|expedición|tratado)/i.test(textCorpus)) {
            labelTGP = 'Event';
          }

          const safeName = name.replace(/'/g, "\\'");
          const safeDesc = description.replace(/'/g, "\\'");
          const cypher = `MERGE (n:${labelTGP} { name: '${safeName}' })\nON CREATE SET n.definicion = '${safeDesc}', n.creadoEn = datetime()\nRETURN n;`;

          return {
            name,
            description,
            detailedDescription: wData.extract,
            url: wData.content_urls?.desktop?.page,
            type: wData.description || 'Entidad Histórica',
            labelTGP,
            cypher
          };
        }
      }
    } catch {}
  }

  throw new Error(`No se encontró la entidad '${cleanQuery}' en ninguna fuente.`);
}
