/**
 * functions/api/v1/rasero-studio.js
 * Backend de la Mesa de Cosecha / Rasero Editorial (/tgp-app/rasero).
 * Protegido con isAuthorizedGrafoRequest (Cloudflare Zero Trust Access o Bearer COLAB_INGEST_TOKEN).
 *
 * Acciones (POST):
 *  - query:      Filtra nodos/aristas en D1 ($0 tokens), calcula degree y roomCount reales («peces gordos»).
 *  - generate:   Redacta borradores estructurados con Gemini 2.5 Flash (fetch directo) según 5 moldes TGP.
 *  - save_draft: Guarda el borrador Markdown con frontmatter YAML en R2_PRIVATE_VAULT.
 */
import {
  PRIVATE_JSON_HEADERS,
  SUB_ARISTA_VERBOS,
  isAuthorizedGrafoRequest,
  jsonResponse,
  safeJsonParse
} from './_utils.js';

const VALID_PRESETS = new Set([
  'ficha_educativa',
  'tesina_dossier',
  'capitulo_ebook',
  'guion_3_actos',
  'radar_puentes'
]);

const PRESET_INSTRUCTIONS = {
  ficha_educativa: [
    'MOLDE OBLIGATORIO: FICHA EDUCATIVA DE AULA',
    'Estructura exacta en Markdown:',
    '1. **Ubicación en tiempo y espacio** (cronología y territorio reales según el canasto).',
    '2. **Qué prueba la materia** (evidencia arqueológica, documental o material verificable).',
    '3. **Contraste crítico** (si el canasto incluye `lo_que_se_dice` o `feed_despacho`, contrastar con respeto analítico qué circula vs. qué muestra el archivo; si no hay `lo_que_se_dice`, señalar el nudo historiográfico principal).',
    '4. **Consignas de análisis para el aula** (exactamente 2 preguntas abiertas que obliguen a cruzar fuentes del canasto).'
  ].join('\n'),
  tesina_dossier: [
    'MOLDE OBLIGATORIO: TESINA / DOSSIER DE INVESTIGACIÓN',
    'Estructura exacta en Markdown:',
    '1. **Tesis articuladora** (formulación sobria y precisa en 1 párrafo).',
    '2. **Desarrollo cronológico y genealógico** (respetando estrictamente los verbos literales `relation_label` de las aristas del canasto).',
    '3. **Nudos de controversia y ruptura** (destacar tensiones, críticas y límites de la evidencia).',
    '4. **Fuentes del canasto** (listado depurado exclusivamente con las fuentes y referencias presentes en el canasto).'
  ].join('\n'),
  capitulo_ebook: [
    'MOLDE OBLIGATORIO: ESQUEMA DE CAPÍTULO DE EBOOK (LISTO PARA TYPST / PANDOC)',
    'Estructura exacta en Markdown limpio:',
    '- Título H1 sobrio y subtítulo breve.',
    '- Secciones H2 y subsecciones H3 con desarrollo editorial claro.',
    '- Separación nítida entre **evidencia material/documental** y **recepción cultural / mentalidades**.',
    '- Citas trazables exclusivamente a las fuentes del canasto.'
  ].join('\n'),
  guion_3_actos: [
    'MOLDE OBLIGATORIO: GUION / POST EN 3 ACTOS',
    'Estructura exacta en Markdown:',
    '1. **Acto I — Gancho desde opinión pública y mentalidades** (abrir desde lo que circula o la intuición cultural que activa el tema, con respeto analítico y sin burla ni tono policíaco).',
    '2. **Acto II — Giro material verificable** (desplegar las piezas, fechas y vínculos concretos del canasto).',
    '3. **Acto III — Cierre sobre producción humana de sentido** (reflexión sobria sobre memoria, técnica y símbolo).'
  ].join('\n'),
  radar_puentes: [
    'MOLDE OBLIGATORIO: RADAR DE PUENTES Y HUECOS DOCUMENTALES',
    'Estructura exacta en Markdown:',
    '1. **Puentes activos entre salas** (destacar nodos bisagra con mayor `degree` y `roomCount`).',
    '2. **Semillas del Vivero con mayor potencial** (si hay nodos `semilla_chat`, evaluar cuáles conviene ascender primero; si no los hay, señalar las ramas más fértiles para expandir).',
    '3. **Huecos documentales a verificar** (lista accionable de vacíos de fuente, fechas o vínculos que requieren verificación primaria).'
  ].join('\n')
};

function buildEstatutoClause(alias, mode) {
  const col = alias ? `${alias}.estatuto_grafo` : 'estatuto_grafo';
  if (mode === 'semilla_chat') return `COALESCE(${col}, 'canonico') = 'semilla_chat'`;
  if (mode === 'todos') return '1 = 1';
  return `COALESCE(${col}, 'canonico') = 'canonico'`;
}

function buildRaseroPrompt(preset, nodes, edges, instruccionExtra) {
  const safeNodes = nodes.slice(0, 35);
  const nodeIds = new Set(safeNodes.map((n) => n.id));
  const safeEdges = edges.filter((e) => nodeIds.has(e.source_id) && nodeIds.has(e.target_id)).slice(0, 80);
  const labelById = new Map(safeNodes.map((n) => [n.id, n.label]));

  const nodesBlock = safeNodes
    .map((n, idx) => {
      const meta = n.metadata && typeof n.metadata === 'object' ? n.metadata : {};
      const fd = meta.feed_despacho && typeof meta.feed_despacho === 'object' ? meta.feed_despacho : null;
      const lines = [
        `${idx + 1}. **${n.label}** (slug: \`${n.slug || n.id}\` | tipo: ${n.type} | estatuto: ${n.estatuto_grafo || 'canonico'} | época: ${n.epoch || 's/f'} | año: ${n.year_start ?? 's/f'} | peso: ${n.degree ?? 0} vínculos, ${n.roomCount ?? 0} salas)`,
        `   - Resumen verificable: ${n.summary || '[Sin resumen]'}`,
        meta.funcion_editorial ? `   - Función editorial: ${meta.funcion_editorial}` : '',
        meta.referencia_estudio ? `   - Referencia de estudio: ${meta.referencia_estudio}` : '',
        meta.aclaracion_dialogo ? `   - Aclaración: ${meta.aclaracion_dialogo}` : '',
        fd
          ? [
              `   - Despacho Crítico (${fd.nivel_fuente || fd.escalon || 'fuente'} · ${fd.medio || 'medio s/d'} · ${fd.fecha_publicacion || fd.fecha_real || 's/f'}):`,
              fd.lo_que_se_dice ? `     * Lo que se dice: "${fd.lo_que_se_dice}"` : '',
              fd.nucleo_verificable ? `     * Núcleo verificable: ${fd.nucleo_verificable}` : '',
              fd.reencuadre_tgp ? `     * Reencuadre TGP: ${fd.reencuadre_tgp}` : '',
              fd.lectura_mentalidades ? `     * Lectura de mentalidades: ${fd.lectura_mentalidades}` : ''
            ]
              .filter(Boolean)
              .join('\n')
          : ''
      ];
      return lines.filter(Boolean).join('\n');
    })
    .join('\n\n');

  const edgesBlock =
    safeEdges.length > 0
      ? safeEdges
          .map((e, idx) => {
            const src = labelById.get(e.source_id) || e.source_id;
            const tgt = labelById.get(e.target_id) || e.target_id;
            const verbo = e.relation_label || SUB_ARISTA_VERBOS[e.sub_arista] || e.relation_type;
            const fuente = e.fuente || '[Sin fuente en arista]';
            return `${idx + 1}. ${src} — [${verbo}] (${e.relation_type}/${e.sub_arista || 'sin_sub'}) → ${tgt} | Certeza: ${e.nivel_certeza || 'verificado'} | Fuente: ${fuente}`;
          })
          .join('\n')
      : '(Sin aristas internas entre los nodos seleccionados.)';

  return [
    'Eres el ensayista y editor principal de The Great Puzzle Project (TGP).',
    'Redacta en español rioplatense/internacional sobrio, lúcido y riguroso (cero tono corporativo, cero sensacionalismo, cero adjetivos grandilocuentes vacíos).',
    '',
    'REGLA ANTI-ALUCINACIÓN INNEGOCIABLE:',
    '- PROHIBIDO inventar citas, libros, autores, fechas o números de página que NO figuren explícitamente en el CANASTO RECIBIDO abajo.',
    '- Si falta un dato documental o bibliográfico para sostener una afirmación, escribe literalmente `[Verificar fuente primaria]`.',
    '',
    PRESET_INSTRUCTIONS[preset] || PRESET_INSTRUCTIONS.tesina_dossier,
    instruccionExtra ? `\nENFOQUE / PREGUNTA GUÍA DEL AUTOR:\n${instruccionExtra.trim()}` : '',
    '',
    `CANASTO RECIBIDO — NODOS (${safeNodes.length}):`,
    nodesBlock,
    '',
    `CANASTO RECIBIDO — ARISTAS (${safeEdges.length}):`,
    edgesBlock,
    '',
    'Devuelve únicamente el borrador en Markdown limpio.'
  ]
    .filter((l) => l !== '')
    .join('\n');
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PRIVATE_JSON_HEADERS });
}

export async function onRequestGet({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse(
      { ok: false, error: 'Unauthorized: requiere sesión Cloudflare Zero Trust o Bearer token.' },
      401,
      true
    );
  }
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }
  const roomsRes = await db
    .prepare(
      `SELECT slug, titulo, estado, dominio
       FROM bento_puzzles_registry
       ORDER BY CASE WHEN estado = 'publicado' THEN 0 ELSE 1 END, titulo ASC`
    )
    .all();
  return jsonResponse({ ok: true, rooms: roomsRes.results || [] }, 200, true);
}

export async function onRequestPost({ request, env }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return jsonResponse(
      { ok: false, error: 'Unauthorized: requiere sesión Cloudflare Zero Trust o Bearer token.' },
      401,
      true
    );
  }

  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500, true);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Body JSON inválido.' }, 400, true);
  }

  const action = String(body?.action || 'query').trim().toLowerCase();

  // 1. QUERY ($0 tokens): consulta D1 y calcula degree + roomCount reales
  if (action === 'query') {
    const rawSalas = Array.isArray(body?.salas)
      ? body.salas.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
      : [];
    const rawEstatuto = String(body?.estatuto || 'canonico').trim().toLowerCase();
    const estatuto =
      rawEstatuto === 'todos' || rawEstatuto === 'semilla_chat' ? rawEstatuto : 'canonico';
    const funcionesEditorial = Array.isArray(body?.funcionesEditorial)
      ? body.funcionesEditorial.map((f) => String(f || '').trim().toLowerCase()).filter(Boolean)
      : [];
    const nivelFuente = String(body?.nivelFuente || 'todos').trim().toLowerCase();
    const minDegree = Math.max(0, Number(body?.minDegree || 0) || 0);
    const soloPuentes = Boolean(body?.soloPuentes);

    const nodeEstClause = buildEstatutoClause('n', estatuto);
    const edgeEstClause = buildEstatutoClause('e', estatuto);

    const [roomsR, allNodesR, allEdgesR, edgePuzzlesR] = await Promise.all([
      db
        .prepare(
          `SELECT slug, titulo, estado, dominio
           FROM bento_puzzles_registry
           ORDER BY CASE WHEN estado = 'publicado' THEN 0 ELSE 1 END, titulo ASC`
        )
        .all(),
      db
        .prepare(
          `SELECT
             n.id, n.slug, n.label, n.type, n.subtipo_entidad, n.wikidata_qid,
             n.summary, n.epoch, n.year_start, n.year_end, n.region, n.city_name,
             n.dominio, n.capa_editorial, n.estatuto_epistemico, n.soporte_evidencia,
             COALESCE(n.estatuto_grafo, 'canonico') AS estatuto_grafo,
             n.metadata_json
           FROM bento_nodes n
           WHERE (n.status = 'grounded' OR COALESCE(n.estatuto_grafo, 'canonico') = 'semilla_chat')
             AND ${nodeEstClause}
           ORDER BY COALESCE(n.year_start, 9999) ASC, n.label ASC`
        )
        .all(),
      db
        .prepare(
          `SELECT
             e.id, e.source_id, e.target_id, e.layer,
             e.relation_type, e.sub_arista, e.relation_label, e.nivel_certeza,
             COALESCE(NULLIF(TRIM(e.book_or_source_title), ''), e.evidence_book) AS fuente,
             e.evidence_note,
             COALESCE(e.estatuto_grafo, 'canonico') AS estatuto_grafo,
             e.metadata_json
           FROM bento_edges e
           WHERE (COALESCE(e.estado_revision, 'aprobado') = 'aprobado' OR COALESCE(e.estatuto_grafo, 'canonico') = 'semilla_chat')
             AND ${edgeEstClause}`
        )
        .all(),
      db.prepare('SELECT edge_id, puzzle_slug FROM bento_edge_puzzles').all()
    ]);

    const rooms = roomsR.results || [];
    const rawNodes = allNodesR.results || [];
    const rawEdges = allEdgesR.results || [];
    const edgePuzzles = edgePuzzlesR.results || [];

    // Mapa edge_id -> Set<puzzle_slug>
    const puzzlesByEdge = new Map();
    for (const ep of edgePuzzles) {
      const set = puzzlesByEdge.get(ep.edge_id) || new Set();
      set.add(ep.puzzle_slug);
      puzzlesByEdge.set(ep.edge_id, set);
    }

    // Calcular degree global y salas por nodo
    const degreeByNode = new Map();
    const roomsByNode = new Map();
    for (const e of rawEdges) {
      degreeByNode.set(e.source_id, (degreeByNode.get(e.source_id) || 0) + 1);
      degreeByNode.set(e.target_id, (degreeByNode.get(e.target_id) || 0) + 1);
      const eSalas = puzzlesByEdge.get(e.id);
      if (eSalas && eSalas.size > 0) {
        if (!roomsByNode.has(e.source_id)) roomsByNode.set(e.source_id, new Set());
        if (!roomsByNode.has(e.target_id)) roomsByNode.set(e.target_id, new Set());
        for (const s of eSalas) {
          roomsByNode.get(e.source_id).add(s);
          roomsByNode.get(e.target_id).add(s);
        }
      }
    }

    const salaFilterSet = new Set(rawSalas);
    const funcFilterSet = new Set(funcionesEditorial);

    const filteredNodes = [];
    for (const n of rawNodes) {
      const meta = safeJsonParse(n.metadata_json, {});
      const degree = degreeByNode.get(n.id) || 0;
      const nodeRoomsSet = roomsByNode.get(n.id) || new Set();
      const nodeRooms = Array.from(nodeRoomsSet);
      const roomCount = nodeRooms.length;

      if (salaFilterSet.size > 0 && !nodeRooms.some((s) => salaFilterSet.has(s))) continue;
      if (degree < minDegree) continue;
      if (soloPuentes && roomCount < 2) continue;

      if (funcFilterSet.size > 0) {
        const fn = String(meta?.funcion_editorial || '').trim().toLowerCase();
        if (!funcFilterSet.has(fn)) continue;
      }

      if (nivelFuente && nivelFuente !== 'todos') {
        const nf = String(
          meta?.feed_despacho?.nivel_fuente || meta?.feed_despacho?.escalon || ''
        )
          .trim()
          .toLowerCase();
        if (nf !== nivelFuente) continue;
      }

      filteredNodes.push({
        id: n.id,
        slug: n.slug || n.id,
        label: n.label,
        type: n.type,
        subtipo_entidad: n.subtipo_entidad || null,
        wikidata_qid: n.wikidata_qid || null,
        summary: n.summary || '',
        epoch: n.epoch || null,
        year_start: n.year_start ?? null,
        year_end: n.year_end ?? null,
        region: n.region || null,
        city_name: n.city_name || null,
        dominio: n.dominio || null,
        capa_editorial: n.capa_editorial || 'archivo_historico',
        estatuto_grafo: n.estatuto_grafo || 'canonico',
        degree,
        roomCount,
        rooms: nodeRooms,
        metadata: meta
      });
    }

    const filteredNodeIds = new Set(filteredNodes.map((n) => n.id));
    const filteredEdges = rawEdges
      .filter((e) => filteredNodeIds.has(e.source_id) && filteredNodeIds.has(e.target_id))
      .map((e) => ({
        id: e.id,
        source_id: e.source_id,
        target_id: e.target_id,
        layer: e.layer || 'analitica',
        relation_type: e.relation_type,
        sub_arista: e.sub_arista || null,
        relation_label: e.relation_label || SUB_ARISTA_VERBOS[e.sub_arista] || e.relation_type,
        nivel_certeza: e.nivel_certeza || 'verificado',
        fuente: e.fuente || '',
        evidence_note: e.evidence_note || '',
        estatuto_grafo: e.estatuto_grafo || 'canonico',
        metadata: safeJsonParse(e.metadata_json, {})
      }));

    return jsonResponse(
      {
        ok: true,
        action: 'query',
        rooms,
        nodes: filteredNodes,
        edges: filteredEdges
      },
      200,
      true
    );
  }

  // 2. GENERATE: redacción asistida con Gemini 2.5 Flash (fetch directo)
  if (action === 'generate') {
    const preset = String(body?.preset || 'tesina_dossier').trim().toLowerCase();
    if (!VALID_PRESETS.has(preset)) {
      return jsonResponse({ ok: false, error: `Preset no soportado: ${preset}` }, 400, true);
    }

    const nodes = Array.isArray(body?.nodes) ? body.nodes.slice(0, 35) : [];
    const edges = Array.isArray(body?.edges) ? body.edges : [];
    if (nodes.length === 0) {
      return jsonResponse(
        { ok: false, error: 'Seleccioná al menos 1 nodo en el canasto antes de generar el borrador.' },
        400,
        true
      );
    }

    const geminiKey = String(env?.GEMINI_API_KEY || '').trim();
    if (!geminiKey) {
      return jsonResponse({ ok: false, error: 'GEMINI_API_KEY no configurada en el entorno.' }, 500, true);
    }

    const instruccionExtra = String(body?.instruccionExtra || '').trim().slice(0, 600);
    const prompt = buildRaseroPrompt(preset, nodes, edges, instruccionExtra);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 8192
          }
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return jsonResponse(
          { ok: false, error: data?.error?.message || `Gemini API HTTP ${res.status}` },
          502,
          true
        );
      }

      const markdown =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';

      if (!markdown) {
        return jsonResponse({ ok: false, error: 'Gemini 2.5 Flash devolvió una respuesta vacía.' }, 502, true);
      }

      const usedIds = new Set(nodes.map((n) => n.id));
      const edgesUsed = edges.filter((e) => usedIds.has(e.source_id) && usedIds.has(e.target_id)).length;

      return jsonResponse(
        {
          ok: true,
          action: 'generate',
          markdown,
          stats: {
            nodesUsed: nodes.length,
            edgesUsed,
            preset
          }
        },
        200,
        true
      );
    } catch (err) {
      return jsonResponse(
        { ok: false, error: `Error llamando a Gemini 2.5 Flash: ${err?.message || 'Fallo de red'}` },
        500,
        true
      );
    }
  }

  // 3. SAVE_DRAFT: guarda borrador en R2_PRIVATE_VAULT con frontmatter YAML mínimo
  if (action === 'save_draft') {
    const bucket = env.R2_PRIVATE_VAULT;
    if (!bucket) {
      return jsonResponse({ ok: false, error: 'Binding R2_PRIVATE_VAULT no configurado.' }, 500, true);
    }
    const markdown = String(body?.markdown || '').trim();
    if (!markdown) {
      return jsonResponse({ ok: false, error: 'No hay contenido Markdown para guardar.' }, 400, true);
    }
    const preset = VALID_PRESETS.has(String(body?.preset || '').trim().toLowerCase())
      ? String(body.preset).trim().toLowerCase()
      : 'borrador';
    const salas = Array.isArray(body?.salas)
      ? body.salas.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
    const slugs = Array.isArray(body?.slugs)
      ? body.slugs.map((s) => String(s || '').trim()).filter(Boolean)
      : [];

    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const ts = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const key = `borradores/rasero/${today}/${preset}-${ts}.md`;

    const frontmatter = [
      '---',
      `fecha: "${now.toISOString()}"`,
      `preset: "${preset}"`,
      `salas: [${salas.map((s) => `"${s.replace(/"/g, '')}"`).join(', ')}]`,
      `slugs: [${slugs.map((s) => `"${s.replace(/"/g, '')}"`).join(', ')}]`,
      'origen: "rasero-editorial"',
      '---',
      ''
    ].join('\n');

    await bucket.put(key, `${frontmatter}${markdown}\n`, {
      httpMetadata: { contentType: 'text/markdown; charset=utf-8' }
    });

    return jsonResponse({ ok: true, action: 'save_draft', key }, 200, true);
  }

  return jsonResponse({ ok: false, error: `Acción no soportada: ${action}` }, 400, true);
}
