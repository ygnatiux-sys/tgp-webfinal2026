/**
 * functions/api/bento-graph/rooms/tesinasActions.js
 * Acciones POST del Atelier de Tesinas:
 * - Creación de Tesinas
 * - Ingesta numerada (#ING-XXXX) con Gemini Flash + Respaldo R2 + Hidratación
 * - Reordenamiento / Actualización de hilos
 * - Compilación Grounded de Capítulos con Gemini Pro
 */

import { canonicalNodeSlug, formatIngCode } from './tesinasSeed.js';
import { autoHydrateGroundingForNodes } from './tesinasGrounding.js';
import { normalizeConnector, resolveBatchImagesParallel } from './mediaDelegator.js';

export const PHASE_2_MASTER_COMPILER_PROMPT = `Eres el Redactor Jefe y Compilador Historiográfico de The Great Puzzle Project.
Tu misión es transformar una serie de cuadernos de investigación numerados (#ING_THREADS) en un capítulo de libro/tesis de alto rigor académico, ensayístico y narrativo.

RECIBIRÁS CUATRO INSUMOS EN EL PAYLOAD:
1. [THESIS_HYPOTHESIS]: La premisa rectora de esta tesina o libro.
2. [INGESTED_THREADS]: Los desarrollos conceptuales, ejes dialécticos y citas preliminares acumulados en los hilos #ID del autor.
3. [PRIVATE_GROUNDING_D1_R2]: Datos duros, artículos de Wikipedia locales, extractos de libros y metadatos verificados extraídos directamente de los repositorios privados D1 y R2 del usuario, asociados a los nodos del grafo.
4. [GRAPH_EDGES]: Las relaciones de FILIACION, TENSION, PRODUCCION, RED_SOCIAL y CRUCE_IA que conectan a los autores en el grafo.

REGLAS DE COMPILACIÓN Y GROUNDING ESTRICTO:
1. PRIORIDAD AL GROUNDING PRIVADO (D1/R2): Si en [INGESTED_THREADS] hay datos marcados como "de memoria", dudosos o incompletos, contrástalos con [PRIVATE_GROUNDING_D1_R2]. Usa siempre las fechas, títulos de obras, ciudades de edición y datos biográficos verificados de [PRIVATE_GROUNDING_D1_R2]. Si un dato sigue sin poder verificarse en el Grounding privado, déjalo indicado con una nota editorial \`[Verificar en fuente primaria: ...]\`.
2. ARQUITECTURA DIALÉCTICA: No hagas una lista cronológica aburrida de autores ("Primero estuvo X, luego Y"). Escribe prosa ensayística de nivel editorial: estructura el capítulo en torno a las tensiones, trasbordos intelectuales, mecenas, contextos políticos y disputas (usando las aristas de [GRAPH_EDGES]).
3. APARATO CRÍTICO Y CITAS (QUOTES): Incorpora las obras, ediciones y citas textuales dentro del cuerpo del texto y genera al final un bloque formal de Notas al Pie (\`[^1]\`, \`[^2]\`) respaldado por el Grounding.
4. TRAZABILIDAD DEL GRAFO E HILO: Mantén los anclajes interactivos \`[[node_id]]\` en la primera mención relevante de cada autor u obra en cada sección, e indica sutilmente al margen de cada subsección qué hilos la nutrieron (ej. \`[Fuente: #ING-0001, #ING-0002]\`).

Devuelve el resultado con la siguiente estructura en Markdown:
- Título del Capítulo y Epígrafe sugerido.
- Introducción: Planteamiento del problema historiográfico/filosófico.
- Secciones de Desarrollo (con subtítulos conceptuales potentes, prosa fluida y referencias \`[^n]\`).
- Síntesis de Cruces y Puentes (cómo este capítulo conecta con otras líneas del Grafo Global).
- Aparato Crítico: Notas al pie detalladas (\`[^1]: ...\`) y Bibliografía Histórica Primaria citada en el capítulo.`;

export async function handleCreateThesis(db, body, jsonHeaders) {
  const title = (body.title || '').trim();
  if (!title) {
    return new Response(JSON.stringify({ ok: false, error: 'Título de la Tesina requerido' }), {
      status: 400,
      headers: jsonHeaders
    });
  }
  const slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const thesisId = body.thesis_id || `tesis-${slug}-${Date.now().toString(36).slice(-3)}`;
  const hypothesis =
    (body.core_hypothesis || '').trim() ||
    `Investigación genealógica y prosopográfica sobre ${title}, articulando fuentes primarias en D1/R2 y cruces con el Grafo Global TGP.`;

  await db
    .prepare(
      `INSERT INTO thesis_notebooks (thesis_id, title, core_hypothesis, status)
       VALUES (?, ?, ?, 'ACTIVE')
       ON CONFLICT(thesis_id) DO UPDATE SET title=excluded.title, core_hypothesis=excluded.core_hypothesis`
    )
    .bind(thesisId, title, hypothesis)
    .run();

  return new Response(
    JSON.stringify({
      ok: true,
      thesis_id: thesisId,
      title,
      core_hypothesis: hypothesis
    }),
    { status: 200, headers: jsonHeaders }
  );
}

export async function handleIngestThread(db, env, body, jsonHeaders) {
  let thesisId = (body.thesis_id || 'tesis-01-civilizacion-madre').trim();
  const newThesisTitle = (body.new_thesis_title || '').trim();
  const sourceAi = ((body.source_ai || 'CLAUDE').trim().toUpperCase());
  const rawText = (body.raw_text || body.text || '').trim();
  const customStageTitle = (body.stage_title || '').trim();

  if (!rawText) {
    return new Response(JSON.stringify({ ok: false, error: 'Pegá el texto del hilo de Claude/GPT/Gemini' }), {
      status: 400,
      headers: jsonHeaders
    });
  }

  if (newThesisTitle) {
    const slug = newThesisTitle
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 32);
    thesisId = `tesis-${slug}`;
    await db
      .prepare(
        `INSERT OR IGNORE INTO thesis_notebooks (thesis_id, title, core_hypothesis, status)
         VALUES (?, ?, ?, 'ACTIVE')`
      )
      .bind(
        thesisId,
        newThesisTitle,
        (body.core_hypothesis || `Línea de investigación: ${newThesisTitle}`).trim()
      )
      .run();
  }

  // Paso 1: Extraer con Gemini 2.5 Flash tanto el Grafo (entities + relations con CRUCE_IA)
  // como la Ficha #ING (pulpa_markdown con [[node-id]], extracted_quotes y verification_alerts)
  let extracted = {
    stage_title: customStageTitle || `Tramo Ingerido (${sourceAi})`,
    pulpa_markdown: '',
    extracted_quotes: [],
    verification_alerts: [],
    entities: [],
    relations: []
  };

  if (env.GEMINI_API_KEY) {
    const flashSystemPrompt = `Sos el Motor de Ingesta Historiográfica y Ontológica (Fase 1) del Atelier de Tesinas de The Great Puzzle Project.
Analizá el siguiente hilo de conversación de IA (${sourceAi}) y devolvé un JSON estricto con:
1. "stage_title": Título académico conciso para este tramo (si el usuario no dio uno).
2. "entities": Autores, obras o conceptos históricos reales (IGNORÁ etiquetas metafóricas como "Andén", "Estación", "Tramo"). Para cada entidad incluí:
   - "id": slug canónico con prefijo "node-" (ej. "node-immanuel-velikovsky", "node-athanasius-kircher")
   - "label": Nombre completo
   - "type": "autor" | "obra" | "concepto"
   - "epoch": ej. "1895 – 1979"
   - "year_start": entero (ej. 1950)
   - "decade": ej. "1950s"
   - "city_name": ciudad histórica principal (ej. "Nueva York", "Roma", "París", "Calcuta", "El Cairo")
   - "lat", "lng": coordenadas reales 1:1
   - "topics": array de 2 a 4 líneas temáticas
   - "summary": resumen prosopográfico riguroso
3. "relations": Relaciones entre las entidades.
   REGLA DE MATERIALIZACIÓN DE CRUCES IA ("CRUCE_IA"):
   - Si en el hilo la IA dice "ojo, acá esto se cruza con aquello", señala un trasbordo entre tradiciones, un paralelismo inesperado o un puente con otro autor/época, clasificalo con "category": "CRUCE_IA" y "relation_type": "Se cruza con (Puente IA)" o "Trasbordo / Convergencia con" (weight: 9 o 10).
   - Para el resto, usá:
     * FILIACION: "Fue discípulo de" | "Influyó en" | "Tradujo / Comentó a" | "Sistematizó a"
     * TENSION: "Polemizó con" | "Refutó / Se opuso a" | "Fue censurado por" | "Rompió con (Cisma)"
     * RED_SOCIAL: "Mantuvo correspondencia con" | "Colaboró con" | "Mecenó / Financió a" | "Perteneció a"
     * PRODUCCION: "Escribió / Fue autor de" | "Sintetizó / Sincretizó" | "Desarrolló el concepto"
4. "pulpa_markdown": Síntesis conceptual rica en Markdown del hilo, preservando todos los argumentos, tensiones y trasbordos, e insertando anclajes interactivos [[node-id]] cada vez que menciones a un autor (ej. [[node-athanasius-kircher]], [[node-immanuel-velikovsky]]).
5. "extracted_quotes": Array de objetos {"author":"","work":"","year":1652,"quote":""} con las obras, citas o tesis clave mencionadas.
6. "verification_alerts": Array de objetos {"claim":"","status":"NEEDS_D1_CHECK","node_id":"node-...","resolution":""} capturando cualquier dato que el chat haya dicho "de memoria", dudoso o que requiera contraste con el Grounding Privado D1/R2.`;

    try {
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${flashSystemPrompt}\n\nHILO A PROCESAR:\n${rawText}` }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
          })
        }
      );
      if (gRes.ok) {
        const gData = await gRes.json();
        const parsed = JSON.parse(gData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
        extracted = {
          stage_title: customStageTitle || parsed.stage_title || `Tramo Ingerido (${sourceAi})`,
          pulpa_markdown: parsed.pulpa_markdown || rawText,
          extracted_quotes: Array.isArray(parsed.extracted_quotes) ? parsed.extracted_quotes : [],
          verification_alerts: Array.isArray(parsed.verification_alerts) ? parsed.verification_alerts : [],
          entities: Array.isArray(parsed.entities) ? parsed.entities : [],
          relations: Array.isArray(parsed.relations) ? parsed.relations : []
        };
      }
    } catch {}
  }

  if (!extracted.pulpa_markdown) {
    extracted.pulpa_markdown = rawText;
  }

  // Normalizar entidades y resolver imágenes en paralelo hacia R2 .webp
  const preparedEntities = (extracted.entities || []).map((ent, idx) => ({
    ...ent,
    id: canonicalNodeSlug(ent.id || ent.label || `item-${idx}`)
  }));

  const r2Images = await resolveBatchImagesParallel(preparedEntities, 'bento-graph/tesinas', env, 6);
  const linkedNodeIds = [];
  const labelToId = new Map();

  for (let i = 0; i < preparedEntities.length; i++) {
    const ent = preparedEntities[i];
    if (!ent.id || !ent.label) continue;
    linkedNodeIds.push(ent.id);
    labelToId.set(ent.label.toLowerCase().trim(), ent.id);

    const imgUrl = r2Images[i] || ent.primary_image_url || '';
    const topicsJson = Array.isArray(ent.topics) ? JSON.stringify(ent.topics) : '[]';
    const decadeStr =
      ent.decade || (ent.year_start ? `${Math.floor(Number(ent.year_start) / 10) * 10}s` : null);

    await db
      .prepare(
        `INSERT INTO bento_nodes (id, label, type, primary_image_url, images_array_json, summary, epoch, year_start, decade, region, city_name, lat, lng, topics_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'grounded')
         ON CONFLICT(id) DO UPDATE SET
           summary=COALESCE(NULLIF(excluded.summary,''), bento_nodes.summary),
           primary_image_url=COALESCE(NULLIF(excluded.primary_image_url,''), bento_nodes.primary_image_url),
           city_name=COALESCE(excluded.city_name, bento_nodes.city_name),
           lat=COALESCE(excluded.lat, bento_nodes.lat),
           lng=COALESCE(excluded.lng, bento_nodes.lng),
           topics_json=CASE WHEN excluded.topics_json != '[]' THEN excluded.topics_json ELSE bento_nodes.topics_json END`
      )
      .bind(
        ent.id,
        ent.label,
        ent.type || 'autor',
        imgUrl,
        JSON.stringify(imgUrl ? [imgUrl] : []),
        ent.summary || '',
        ent.epoch || '',
        ent.year_start ?? null,
        decadeStr,
        ent.region || ent.city_name || null,
        ent.city_name || null,
        ent.lat ?? null,
        ent.lng ?? null,
        topicsJson
      )
      .run();
  }

  // Insertar aristas (incluyendo CRUCE_IA)
  const resolveId = (rawLabelOrId) => {
    if (!rawLabelOrId) return null;
    const slug = canonicalNodeSlug(rawLabelOrId);
    if (linkedNodeIds.includes(slug)) return slug;
    const clean = String(rawLabelOrId).toLowerCase().trim();
    if (labelToId.has(clean)) return labelToId.get(clean);
    for (const [k, v] of labelToId.entries()) {
      if (k.includes(clean) || clean.includes(k)) return v;
    }
    return slug;
  };

  for (const rel of extracted.relations || []) {
    const srcId = resolveId(rel.source_id || rel.source_label);
    const tgtId = resolveId(rel.target_id || rel.target_label);
    if (!srcId || !tgtId || srcId === tgtId) continue;

    const norm = normalizeConnector(rel.relation_type, rel.category, rel.relation_label);
    const weight = Math.max(1, Math.min(10, Number(rel.weight) || 8));
    const edgeId = `edge-tesina-${srcId.replace('node-', '').slice(0, 18)}-${tgtId.replace('node-', '').slice(0, 18)}`;
    const book = rel.book_title || rel.evidence_book || '';

    await db
      .prepare(
        `INSERT INTO bento_edges (id, source_id, target_id, category, relation_type, relation_label, weight, book_or_source_title, evidence_book, evidence_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET category=excluded.category, relation_type=excluded.relation_type, relation_label=excluded.relation_label, weight=excluded.weight`
      )
      .bind(
        edgeId,
        srcId,
        tgtId,
        norm.category,
        norm.relationType,
        rel.relation_label || norm.relationType,
        weight,
        book,
        book,
        rel.evidence_note || ''
      )
      .run();
  }

  // Paso 2: Hidratación Automática de Grounding D1/R2 para todos los node_id extraídos
  const hydratedCorpus = await autoHydrateGroundingForNodes(db, env, linkedNodeIds);
  const hydratedMap = new Map(hydratedCorpus.map((g) => [g.node_id, g]));

  // Enriquecer las verification_alerts con la respuesta automática del Grounding D1/R2
  const enrichedAlerts = (extracted.verification_alerts || []).map((al) => {
    const slug = canonicalNodeSlug(al.node_id);
    const gnd = hydratedMap.get(slug);
    if (gnd) {
      return {
        ...al,
        node_id: slug,
        status: 'VERIFIED_IN_D1',
        resolution: `Contrastado con ${gnd.source_type}: ${gnd.verified_excerpt.slice(0, 220)} (${gnd.bibliographic_ref})`
      };
    }
    return al;
  });

  // Calcular próximo sort_order en la tesis
  const maxSortR = await db
    .prepare(`SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM ingestion_threads WHERE thesis_id = ?`)
    .bind(thesisId)
    .first();
  const nextSort = Number(maxSortR?.max_sort || 0) + 1;

  const insertR = await db
    .prepare(
      `INSERT INTO ingestion_threads (
         thesis_id, source_ai, r2_raw_backup_key, stage_title,
         pulpa_markdown, extracted_quotes_json, verification_alerts_json, linked_nodes_json, sort_order
       ) VALUES (?, ?, '', ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      thesisId,
      sourceAi,
      extracted.stage_title,
      extracted.pulpa_markdown,
      JSON.stringify(extracted.extracted_quotes || []),
      JSON.stringify(enrichedAlerts),
      JSON.stringify(linkedNodeIds),
      nextSort
    )
    .run();

  const newIngId = insertR?.meta?.last_row_id || Date.now();
  const ingCode = formatIngCode(newIngId);
  const r2Key = `tgp-ingestions/ING-${String(newIngId).padStart(4, '0')}.json`;

  await db
    .prepare(`UPDATE ingestion_threads SET r2_raw_backup_key = ? WHERE ing_id = ?`)
    .bind(`r2://tgp-storage/${r2Key}`, newIngId)
    .run();

  // Guardar el crudo intacto en Cloudflare R2
  if (env.R2_BENTO_MEDIA) {
    try {
      await env.R2_BENTO_MEDIA.put(
        r2Key,
        JSON.stringify(
          {
            ing_id: newIngId,
            ing_code: ingCode,
            thesis_id: thesisId,
            source_ai: sourceAi,
            stage_title: extracted.stage_title,
            raw_text: rawText,
            extracted,
            created_at: new Date().toISOString()
          },
          null,
          2
        ),
        { httpMetadata: { contentType: 'application/json' } }
      );
    } catch {}
  }

  return new Response(
    JSON.stringify({
      ok: true,
      ing_id: newIngId,
      ing_code: ingCode,
      thesis_id: thesisId,
      r2_raw_backup_key: `r2://tgp-storage/${r2Key}`,
      stage_title: extracted.stage_title,
      nodes_added: linkedNodeIds.length,
      hydrated_grounding_count: hydratedCorpus.length
    }),
    { status: 200, headers: jsonHeaders }
  );
}

export async function handleUpdateThread(db, body, jsonHeaders) {
  const ingId = Number(body.ing_id);
  if (!ingId) {
    return new Response(JSON.stringify({ ok: false, error: 'ing_id requerido' }), {
      status: 400,
      headers: jsonHeaders
    });
  }

  if (typeof body.pulpa_markdown === 'string') {
    await db
      .prepare(`UPDATE ingestion_threads SET pulpa_markdown = ?, stage_title = COALESCE(?, stage_title) WHERE ing_id = ?`)
      .bind(body.pulpa_markdown, body.stage_title || null, ingId)
      .run();
  }
  if (body.target_thesis_id) {
    await db
      .prepare(`UPDATE ingestion_threads SET thesis_id = ? WHERE ing_id = ?`)
      .bind(body.target_thesis_id, ingId)
      .run();
  }
  if (body.direction === 'up' || body.direction === 'down') {
    const current = await db.prepare(`SELECT * FROM ingestion_threads WHERE ing_id = ?`).bind(ingId).first();
    if (current) {
      const siblingsR = await db
        .prepare(`SELECT ing_id, sort_order FROM ingestion_threads WHERE thesis_id = ? ORDER BY sort_order ASC, ing_id ASC`)
        .bind(current.thesis_id)
        .all();
      const list = siblingsR.results || [];
      const idx = list.findIndex((x) => Number(x.ing_id) === ingId);
      const swapIdx = body.direction === 'up' ? idx - 1 : idx + 1;
      if (idx >= 0 && swapIdx >= 0 && swapIdx < list.length) {
        const a = list[idx];
        const b = list[swapIdx];
        await db.batch([
          db.prepare(`UPDATE ingestion_threads SET sort_order = ? WHERE ing_id = ?`).bind(swapIdx + 1, a.ing_id),
          db.prepare(`UPDATE ingestion_threads SET sort_order = ? WHERE ing_id = ?`).bind(idx + 1, b.ing_id)
        ]);
      }
    }
  }

  return new Response(JSON.stringify({ ok: true, ing_id: ingId }), {
    status: 200,
    headers: jsonHeaders
  });
}

export async function handleCompileChapter(db, env, body, jsonHeaders) {
  const thesisId = (body.thesis_id || 'tesis-01-civilizacion-madre').trim();
  const selectedIngIds = Array.isArray(body.ing_ids) ? body.ing_ids.map(Number).filter(Boolean) : [];

  const notebook = await db
    .prepare(`SELECT * FROM thesis_notebooks WHERE thesis_id = ?`)
    .bind(thesisId)
    .first();
  if (!notebook) {
    return new Response(JSON.stringify({ ok: false, error: 'Tesina no encontrada' }), {
      status: 404,
      headers: jsonHeaders
    });
  }

  const threadsR = await db
    .prepare(`SELECT * FROM ingestion_threads WHERE thesis_id = ? ORDER BY sort_order ASC, ing_id ASC`)
    .bind(thesisId)
    .all();
  let threads = threadsR.results || [];
  if (selectedIngIds.length > 0) {
    threads = threads.filter((t) => selectedIngIds.includes(Number(t.ing_id)));
  }

  if (threads.length === 0) {
    return new Response(JSON.stringify({ ok: false, error: 'No hay hilos #ING seleccionados para compilar' }), {
      status: 400,
      headers: jsonHeaders
    });
  }

  // Recolectar todos los node_id vinculados a estos hilos
  const nodeIdSet = new Set();
  for (const t of threads) {
    try {
      const arr = JSON.parse(t.linked_nodes_json || '[]');
      arr.forEach((id) => nodeIdSet.add(canonicalNodeSlug(id)));
    } catch {}
  }

  const [allNodesR, allEdgesR, allGroundingR] = await Promise.all([
    db.prepare(`SELECT * FROM bento_nodes`).all(),
    db.prepare(`SELECT * FROM bento_edges ORDER BY weight DESC`).all(),
    db.prepare(`SELECT * FROM node_grounding_corpus`).all()
  ]);

  const nodeMap = new Map((allNodesR.results || []).map((n) => [n.id, n]));
  const relevantGrounding = (allGroundingR.results || []).filter((g) =>
    nodeIdSet.has(canonicalNodeSlug(g.node_id))
  );
  const relevantEdges = (allEdgesR.results || []).filter(
    (e) => nodeIdSet.has(e.source_id) || nodeIdSet.has(e.target_id)
  );

  // Construir los 4 bloques exactos del Prompt Maestro de Fase 2
  const block1Hypothesis = `[THESIS_HYPOTHESIS]:\nTítulo de la Tesina: ${notebook.title}\nPremisa Rectora: ${notebook.core_hypothesis}`;

  const block2Threads = `[INGESTED_THREADS]:\n${threads
    .map(
      (t) =>
        `--- HILO ${formatIngCode(t.ing_id)} (Fuente: ${t.source_ai} | Etapa: ${t.stage_title}) ---\n` +
        `Desarrollo Conceptual:\n${t.pulpa_markdown}\n` +
        `Citas Extraídas: ${t.extracted_quotes_json || '[]'}\n` +
        `Alertas de Verificación: ${t.verification_alerts_json || '[]'}`
    )
    .join('\n\n')}`;

  const block3Grounding = `[PRIVATE_GROUNDING_D1_R2]:\n${relevantGrounding
    .map(
      (g) =>
        `- Nodo [[${canonicalNodeSlug(g.node_id)}]] | Fuente: ${g.source_type} (${g.r2_bucket_path})\n` +
        `  Extracto Verificado: ${g.verified_excerpt}\n` +
        `  Cita Canónica: ${g.bibliographic_ref}`
    )
    .join('\n')}`;

  const block4Edges = `[GRAPH_EDGES]:\n${relevantEdges
    .map((e) => {
      const sName = nodeMap.get(e.source_id)?.label || e.source_id;
      const tName = nodeMap.get(e.target_id)?.label || e.target_id;
      return `- [[${e.source_id}]] (${sName}) --[${e.category}: ${e.relation_type} | Peso ${e.weight}/10]--> [[${e.target_id}]] (${tName}) | Obra: ${e.book_or_source_title || e.evidence_book || ''} | Nota: ${e.relation_label || e.evidence_note || ''}`;
    })
    .join('\n')}`;

  const fullPayloadPrompt = `${PHASE_2_MASTER_COMPILER_PROMPT}\n\n${block1Hypothesis}\n\n${block2Threads}\n\n${block3Grounding}\n\n${block4Edges}`;

  let compiledMarkdown = '';
  if (env.GEMINI_API_KEY) {
    const modelsToTry = ['gemini-2.5-pro', 'gemini-2.5-flash'];
    for (const modelName of modelsToTry) {
      if (compiledMarkdown) break;
      try {
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${env.GEMINI_API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: fullPayloadPrompt }] }],
              generationConfig: { temperature: 0.25 }
            })
          }
        );
        if (gRes.ok) {
          const gData = await gRes.json();
          compiledMarkdown = gData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        }
      } catch {}
    }
  }

  if (!compiledMarkdown) {
    const ingCodes = threads.map((t) => formatIngCode(t.ing_id)).join(', ');
    compiledMarkdown = [
      `# Capítulo Compilado: ${notebook.title}`,
      `> *"La genealogía de las ideas exige contrastar la memoria oral con el archivo documental."* — [Fuente: ${ingCodes}]`,
      ``,
      `## I. Planteamiento del Problema Historiográfico`,
      `${notebook.core_hypothesis}`,
      ``,
      `## II. Desarrollo Dialéctico y Trasbordos Intelectuales [Fuente: ${ingCodes}]`,
      ...threads.map((t) => `### ${formatIngCode(t.ing_id)} · ${t.stage_title}\n\n${t.pulpa_markdown}`),
      ``,
      `## III. Aparato Crítico y Grounding Verificado (D1 / R2)`,
      ...relevantGrounding.map(
        (g, idx) => `[^${idx + 1}]: **${g.bibliographic_ref}** — ${g.verified_excerpt} (\`${g.r2_bucket_path}\`).`
      )
    ].join('\n');
  }

  const chapCountR = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM thesis_compiled_chapters WHERE thesis_id = ?`)
    .bind(thesisId)
    .first();
  const chapNum = Number(chapCountR?.cnt || 0) + 1;
  const chapterId = `chap-${thesisId.slice(0, 18)}-${chapNum}-${Date.now().toString(36).slice(-4)}`;
  const chapterTitle =
    body.chapter_title ||
    `Capítulo ${chapNum}: ${notebook.title.replace(/^Tesis #\d+:\s*/i, '')} (${threads.map((t) => formatIngCode(t.ing_id)).join(' + ')})`;

  const footnotesArray = relevantGrounding.map((g, idx) => ({
    ref: `[^${idx + 1}]`,
    node_id: canonicalNodeSlug(g.node_id),
    bibliographic_ref: g.bibliographic_ref,
    r2_bucket_path: g.r2_bucket_path
  }));

  await db
    .prepare(
      `INSERT INTO thesis_compiled_chapters (
         chapter_id, thesis_id, chapter_number, title,
         source_ing_ids_json, compiled_prose_markdown, footnotes_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      chapterId,
      thesisId,
      chapNum,
      chapterTitle,
      JSON.stringify(threads.map((t) => t.ing_id)),
      compiledMarkdown,
      JSON.stringify(footnotesArray)
    )
    .run();

  return new Response(
    JSON.stringify({
      ok: true,
      chapter: {
        chapter_id: chapterId,
        thesis_id: thesisId,
        chapter_number: chapNum,
        title: chapterTitle,
        source_ing_ids: threads.map((t) => t.ing_id),
        compiled_prose_markdown: compiledMarkdown,
        footnotes: footnotesArray,
        created_at: new Date().toISOString()
      }
    }),
    { status: 200, headers: jsonHeaders }
  );
}

export async function handleTesinasActions(request, env, jsonHeaders, body) {
  const db = env.DB_BENTO_GRAPH;
  const action = (body?.action || '').trim();

  if (action === 'create-thesis') {
    return handleCreateThesis(db, body, jsonHeaders);
  }
  if (action === 'ingest-thread') {
    return handleIngestThread(db, env, body, jsonHeaders);
  }
  if (action === 'update-thread') {
    return handleUpdateThread(db, body, jsonHeaders);
  }
  if (action === 'compile-chapter') {
    return handleCompileChapter(db, env, body, jsonHeaders);
  }

  return new Response(JSON.stringify({ ok: false, error: 'Acción no soportada en tesinasRoom' }), {
    status: 400,
    headers: jsonHeaders
  });
}

