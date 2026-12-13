/**
 * functions/api/bento-graph/handlers/inboxIngest.js
 * Ingesta prosopográfica y extracción histórica mediante Gemini Flash + Wikimedia en paralelo
 */
import { ensureSchema } from '../shared/schema.js';
import { migrateLegacyConnector, upsertOrReinforceEdge } from '../shared/connectors.js';
import { resolveBatchImagesParallel } from '../rooms/mediaDelegator.js';

export async function handleInboxIngest(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }), {
      status: 500,
      headers: jsonHeaders
    });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Método no permitido' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  await ensureSchema(db);
  const body = await request.json();
  const rawText = (body.text || body.prompt || '').trim();
  const hubTitle = (body.hub_title || 'Escuela / Genealogía Histórica').trim();

  let entities = Array.isArray(body.preparsed_entities) ? body.preparsed_entities : [];
  let relations = Array.isArray(body.preparsed_relations) ? body.preparsed_relations : [];

  if (!rawText && entities.length === 0) {
    return new Response(JSON.stringify({ ok: false, error: 'Texto o entidades requeridas' }), {
      status: 400,
      headers: jsonHeaders
    });
  }

  const geminiKey = env.GEMINI_API_KEY || '';

  if (entities.length === 0 && geminiKey) {
    const systemInstruction = `Sos un ontólogo e historiador de ideas para The Great Puzzle Project (TGP Graph Engine v2).
Analizá el texto o dossier historiográfico (incluyendo cronologías por estaciones, líneas paralelas o trasbordos) y devolvé un JSON estricto con "entities" y "relations".
REGLAS DE EXTRACCIÓN PROSOPOGRÁFICA Y GEOHISTÓRICA:
- Ignorá etiquetas de formato metafórico ("Andén", "Tramo", "Estación 1", "Jefe de estación") como nombres de nodos: extraé exclusivamente los AUTORES, OBRAS o CONCEPTOS históricos reales (ej. "Al-Maqrizi", "Athanasius Kircher", "Jean-Sylvain Bailly", "Ignatius Donnelly").
- Si el texto organiza autores en "Líneas" temáticas (ej. "Línea Bíblica", "Línea Hermética Árabe", "Línea Mesiánica", "Línea Astronómica", "Línea Lingüística", "Autoctonía"), incluí esas líneas dentro del array "topics" de cada entidad correspondiente.
- Para cada entidad, extraé su año clave ("year_start", entero, ej. 1652), década ("decade", ej. "1650s"), ciudad histórica principal ("city_name", ej. "El Cairo", "Viterbo", "Santo Domingo", "Lima", "Roma", "Upsala", "París", "Calcuta", "Londres", "Nueva York") y sus coordenadas ("lat", "lng") 1:1 reales.
REGLA CRÍTICA DE RELACIONES: Cada relación en "relations" DEBE clasificarse en una de las 2 capas ("layer") y uno de los 6 conectores cerrados ("relation_type"):
1. layer = "analitica" (hecho, cronología y archivo): "SITUADO_EN" | "DERIVA_DE" | "DESMONTA_A"
2. layer = "analogica" (puentes de sentido TGP): "RESUENA_CON" | "MUTA_EN" | "ENCARNA_HIPOTESIS"
Incluí "weight" (decimal de 1.0 a 2.5) y "book_title" (obra o tratado probatorio).
Formato JSON:
{
  "entities": [{"label":"","type":"autor","epoch":"1602 - 1680","year_start":1652,"decade":"1650s","region":"Italia","city_name":"Roma","lat":41.8986,"lng":12.4768,"topics":["Línea Hermética","Egiptología"],"summary":""}],
  "relations": [{"source_label":"","target_label":"","layer":"analitica","relation_type":"DERIVA_DE","relation_label":"","weight":1.5,"book_title":"","evidence_note":""}]
}`;

    try {
      let gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemInstruction}\n\nTEXTO:\n${rawText}` }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
          })
        }
      );
      if (!gRes.ok) {
        gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${systemInstruction}\n\nTEXTO:\n${rawText}` }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
            })
          }
        );
      }
      if (gRes.ok) {
        const gData = await gRes.json();
        const parsed = JSON.parse(gData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
        entities = parsed.entities || [];
        relations = parsed.relations || [];
      }
    } catch {}
  }

  if (entities.length === 0) {
    entities = rawText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6)
      .map((line) => ({
        label: line.slice(0, 60),
        type: 'autor',
        epoch: 'Archivo TGP',
        summary: `Entidad extraída: ${line}`
      }));
  }

  const hubId =
    body.hub_id ||
    `hub-${hubTitle.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 42)}`;
  await db
    .prepare(
      `INSERT INTO bento_hubs (id, title, era, description) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, era=excluded.era, description=excluded.description`
    )
    .bind(
      hubId,
      hubTitle,
      body.hub_era || entities[0]?.epoch || '1462 - 1882',
      body.hub_description || `Ingesta IA: ${(rawText || hubTitle).slice(0, 220)}`
    )
    .run();

  const seenNodeIds = new Set();
  const preparedEntities = entities.map((ent, idx) => {
    const cleanSlug = (ent.label || `item-${idx}`)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 38);
    let nodeId = ent.id || `node-${cleanSlug}`;
    let suffix = 2;
    while (seenNodeIds.has(nodeId)) {
      nodeId = `node-${cleanSlug}-${suffix++}`;
    }
    seenNodeIds.add(nodeId);
    return {
      ...ent,
      id: nodeId
    };
  });

  // Resolución paralela en lotes de 6 hacia Wikimedia Commons + R2 .webp
  const r2Images = await resolveBatchImagesParallel(preparedEntities, 'bento-graph/inbox', env, 6);

  const labelToId = new Map();
  const createdNodes = [];

  for (let i = 0; i < preparedEntities.length; i++) {
    const ent = preparedEntities[i];
    const nodeId = ent.id;
    const normLabel = (ent.label || '').toLowerCase().trim();
    labelToId.set(normLabel, nodeId);

    const r2Img = r2Images[i] || ent.primary_image_url || '';
    const topicsJson = Array.isArray(ent.topics) ? JSON.stringify(ent.topics) : '[]';
    const decadeStr =
      ent.decade || (ent.year_start ? `${Math.floor(Number(ent.year_start) / 10) * 10}s` : null);

    await db
      .prepare(
        `INSERT INTO bento_nodes (id, label, type, wikidata_qid, primary_image_url, images_array_json, summary, epoch, year_start, year_end, decade, region, city_name, lat, lng, topics_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'grounded')
         ON CONFLICT(id) DO UPDATE SET
           label=excluded.label,
           summary=excluded.summary,
           epoch=COALESCE(NULLIF(excluded.epoch,''), bento_nodes.epoch),
           year_start=COALESCE(excluded.year_start, bento_nodes.year_start),
           year_end=COALESCE(excluded.year_end, bento_nodes.year_end),
           decade=COALESCE(excluded.decade, bento_nodes.decade),
           primary_image_url=COALESCE(NULLIF(excluded.primary_image_url,''), bento_nodes.primary_image_url),
           images_array_json=CASE WHEN excluded.images_array_json != '[]' THEN excluded.images_array_json ELSE bento_nodes.images_array_json END,
           region=COALESCE(excluded.region, bento_nodes.region),
           city_name=COALESCE(excluded.city_name, bento_nodes.city_name),
           lat=COALESCE(excluded.lat, bento_nodes.lat),
           lng=COALESCE(excluded.lng, bento_nodes.lng),
           topics_json=CASE WHEN excluded.topics_json != '[]' THEN excluded.topics_json ELSE bento_nodes.topics_json END,
           status='grounded'`
      )
      .bind(
        nodeId,
        ent.label,
        ent.type || 'autor',
        ent.wikidata_qid || '',
        r2Img,
        JSON.stringify(r2Img ? [r2Img] : []),
        ent.summary || '',
        ent.epoch || '',
        ent.year_start ?? null,
        ent.year_end ?? null,
        decadeStr,
        ent.region || ent.city_name || null,
        ent.city_name || null,
        ent.lat ?? null,
        ent.lng ?? null,
        topicsJson
      )
      .run();

    await db
      .prepare(`INSERT OR IGNORE INTO bento_hub_nodes (hub_id, node_id, is_primary_hub) VALUES (?, ?, 1)`)
      .bind(hubId, nodeId)
      .run();

    createdNodes.push({
      id: nodeId,
      label: ent.label,
      city_name: ent.city_name || '',
      year_start: ent.year_start || null,
      primary_image_url: r2Img
    });
  }

  const resolveEndpointId = (rawLabel) => {
    const clean = (rawLabel || '').toLowerCase().trim();
    if (!clean) return null;
    if (labelToId.has(clean)) return labelToId.get(clean);
    for (const [k, v] of labelToId.entries()) {
      if (k.includes(clean) || clean.includes(k)) return v;
    }
    return null;
  };

  const createdEdges = [];
  for (const rel of relations) {
    const srcId = rel.source_id || resolveEndpointId(rel.source_label);
    const tgtId = rel.target_id || resolveEndpointId(rel.target_label);
    if (!srcId || !tgtId || srcId === tgtId) continue;

    const book = rel.book_title || rel.evidence_book || '';
    const saved = await upsertOrReinforceEdge(db, {
      id: `edge-inbox-${srcId.replace('node-', '').slice(0, 20)}-${tgtId.replace('node-', '').slice(0, 20)}`,
      source_id: srcId,
      target_id: tgtId,
      layer: rel.layer || rel.category,
      relation_type: rel.relation_type,
      relation_label: rel.relation_label || rel.relation_type,
      weight: rel.weight || 1.2,
      book_or_source_title: book,
      evidence_book: book,
      evidence_ref: book,
      evidence_note: rel.evidence_note || ''
    });

    createdEdges.push({
      id: saved.id,
      source_id: srcId,
      target_id: tgtId,
      layer: saved.layer,
      category: saved.category,
      relation_type: saved.relation_type,
      weight: saved.weight,
      reinforced: saved.reinforced
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      hub: { id: hubId, title: hubTitle },
      createdNodes,
      createdEdges,
      count: createdNodes.length
    }),
    { status: 200, headers: jsonHeaders }
  );
}

