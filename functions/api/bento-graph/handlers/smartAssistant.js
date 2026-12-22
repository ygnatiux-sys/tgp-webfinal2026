/**
 * functions/api/bento-graph/handlers/smartAssistant.js
 * Backend unificado del Asistente Smart del Grafo (Estilo Gemini App + HITL)
 * - Lentes de fuente: 'turso' (Biblioteca TGP 1.514 libros) | 'open' (Abierto) | 'hybrid' (Contrastado)
 * - Modos: 'chat' | 'draft-post' | 'dispatch-post'
 * - Modelos reales: models.js (GEMINI_MODEL_SMART = gemini-3.8-flash / FAST = gemini-3.5-flash-lite)
 */

import { fetchGeminiWithFallback } from '../shared/models.js';

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isAuthorizedAssistantRequest(request, env) {
  let hostname = '';
  try {
    hostname = new URL(request.url).hostname.toLowerCase();
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return true;
    }
  } catch {}

  if (hostname === 'grafo.thegreatpuzzleproject.com') {
    const cfAccessJwt = (request.headers.get('cf-access-jwt-assertion') || '').trim();
    if (cfAccessJwt.length > 20) {
      return true;
    }
  }

  const expectedToken = (env?.COLAB_INGEST_TOKEN || env?.ADMIN_TOKEN || '').trim();
  const authHeader = request.headers.get('authorization') || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (expectedToken && provided && timingSafeEqual(provided, expectedToken)) {
    return true;
  }

  return false;
}

async function queryTursoContext(env, queryText, limit = 4) {
  const rawUrl = (env?.TURSO_DATABASE_URL || '').trim();
  const token = (env?.TURSO_AUTH_TOKEN || '').trim();
  if (!rawUrl || !token || !queryText) return { hits: [], source: 'unavailable' };

  const httpUrl = rawUrl.replace(/^libsql:\/\//i, 'https://').replace(/\/$/, '') + '/v2/pipeline';
  const cleanTokens = queryText
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4)
    .slice(0, 5);

  if (!cleanTokens.length) return { hits: [], source: 'empty_query' };
  const ftsQuery = cleanTokens.map((t) => `"${t}"`).join(' OR ');

  try {
    const sql = `
      SELECT f.texto, l.titulo_canonico, l.autor, l.corpus_estatuto
      FROM (
        SELECT rowid FROM fragmentos_fts WHERE fragmentos_fts MATCH ? ORDER BY rank LIMIT ?
      ) m
      JOIN fragmentos f ON f.id = m.rowid
      LEFT JOIN libros l ON l.book_hash = f.book_hash
    `;
    const res = await fetch(httpUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        requests: [
          {
            type: 'execute',
            stmt: {
              sql,
              args: [
                { type: 'text', value: ftsQuery },
                { type: 'integer', value: String(limit) }
              ]
            }
          },
          { type: 'close' }
        ]
      })
    });

    if (!res.ok) return { hits: [], source: `turso_http_${res.status}` };
    const data = await res.json();
    const rows = data?.results?.[0]?.response?.result?.rows || [];
    const hits = rows.map((r) => ({
      excerpt: String(r[0]?.value || '').slice(0, 620),
      book: String(r[1]?.value || 'Libro del corpus TGP'),
      author: String(r[2]?.value || 'Autor no especificado'),
      estatuto: String(r[3]?.value || 'archivo')
    }));
    return { hits, source: 'turso' };
  } catch (err) {
    return { hits: [], source: `turso_err:${err?.message || 'unknown'}` };
  }
}

function buildFocusBlock(focusNodes = [], focusEdges = [], hubTitle = '', bridgeSummary = '') {
  const nodesText = focusNodes.length
    ? focusNodes
        .slice(0, 25)
        .map((n) => `- ${n.label}${n.epoch ? ` (${n.epoch})` : ''}: ${(n.summary || '').slice(0, 180)}`)
        .join('\n')
    : '- Vista general del Universo activo.';

  const edgesText = focusEdges.length
    ? focusEdges
        .slice(0, 35)
        .map(
          (e) =>
            `- [${e.sourceLabel || e.source_id}] --(${e.relation_type} · ${e.layer || 'analitica'})--> [${e.targetLabel || e.target_id}]${e.book_or_source_title ? ` | Libro: ${e.book_or_source_title}` : ''}${e.evidence_note ? ` | Nota: ${e.evidence_note.slice(0, 140)}` : ''}`
        )
        .join('\n')
    : '- Sin aristas específicas seleccionadas.';

  return [
    `UNIVERSO ACTIVO: ${hubTitle || 'Red Global TGP'}`,
    `NODOS EN FOCO (${focusNodes.length}):\n${nodesText}`,
    `CONEXIONES EN FOCO (${focusEdges.length}):\n${edgesText}`,
    bridgeSummary ? `PUENTES DE INTERMEDIACIÓN EN EL RECORTE:\n${bridgeSummary}` : ''
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function handleSmartAssistant(request, env, jsonHeaders) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Método no permitido' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  if (!isAuthorizedAssistantRequest(request, env)) {
    return new Response(
      JSON.stringify({
        ok: false,
        error:
          'No autorizado: el Asistente IA / Turso requiere sesión de Cloudflare Access en grafo.thegreatpuzzleproject.com o Bearer token válido.'
      }),
      { status: 401, headers: jsonHeaders }
    );
  }

  const body = await request.json().catch(() => ({}));
  const mode = body.mode || 'chat'; // 'chat' | 'draft-post' | 'dispatch-post'
  const lens = body.lens || 'hybrid'; // 'turso' | 'open' | 'hybrid'
  const prompt = String(body.prompt || '').trim();
  const focusNodes = Array.isArray(body.focusNodes) ? body.focusNodes : [];
  const focusEdges = Array.isArray(body.focusEdges) ? body.focusEdges : [];
  const hubTitle = String(body.hubTitle || '').trim();
  const dissectionMode = String(body.dissectionMode || '').trim(); // 'hypotheses' | 'chapter-outline' | 'microchronicle' | ''
  const bridgeSummary = String(body.bridgeSummary || '').trim();

  // ── MODO 0: SOLO LECTURA DE MENCIONES EN LIBROS TURSO (BAJO DEMANDA MANUAL) ──
  if (mode === 'turso-mentions') {
    const rawUrl = (env?.TURSO_DATABASE_URL || '').trim();
    const token = (env?.TURSO_AUTH_TOKEN || '').trim();
    if (!rawUrl || !token) {
      return new Response(
        JSON.stringify({
          ok: true,
          configured: false,
          hits: [],
          notice:
            'Credenciales TURSO_DATABASE_URL / TURSO_AUTH_TOKEN no presentes en este entorno local (.dev.vars). En Cloudflare Pages activo consulta los 1.514 libros.'
        }),
        { status: 200, headers: jsonHeaders }
      );
    }
    const q = prompt || focusNodes[0]?.label || '';
    const resTurso = await queryTursoContext(env, q, 5);
    return new Response(
      JSON.stringify({
        ok: true,
        configured: true,
        source: resTurso.source,
        hits: resTurso.hits
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // ── MODO 0B: TEXTO SUELTO -> LOTE JSON PARA ADUANA (FASE 2B-2) ───────────
  if (mode === 'raw-to-batch') {
    if (!prompt) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Pegá notas, autores o texto suelto para convertir.' }),
        { status: 400, headers: jsonHeaders }
      );
    }
    const targetPuzzle = String(body.puzzleSlug || 'gnosticismo')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-') || 'gnosticismo';

    const batchPrompt = `Sos el compilador ontológico de The Great Puzzle Project (TGP).
Convertí el siguiente texto crudo en un JSON válido listo para POST /api/v1/colab-ingest.

REGLAS ESTRICTAS (NO ROMPER):
1. "puzzle_slug": "${targetPuzzle}"
2. Cada nodo en "nodes" debe tener:
   - "label": string
   - "slug": string (kebab-case sin tildes)
   - "type": "autor" | "obra" | "concepto" | "acontecimiento"
   - "subtipo_entidad": "persona" | "obra" | "lugar" | "hecho" | "institucion" | "concepto_simbolo" | "periodo"
   - "wikidata_qid": null (o "Q..." SOLO si estás 100% seguro, si no null)
   - "year_start": number | null, "year_end": number | null, "epoch": string | null
   - "summary": string (máx 180 caracteres, sobrio y riguroso)
3. Cada arista en "edges" debe respetar EXACTAMENTE los 6 Conectores Maestros y sus 12 sub_aristas:
   - "SITUADO_EN": "marco_espacio_tiempo" | "pertenece_a"
   - "DERIVA_DE": "autoria_o_fuente" | "genealogia_o_influencia" (DIRECCIÓN OBLIGATORIA: source_ref = Posterior/Derivado -> target_ref = Precursor/Matriz)
   - "DESMONTA_A": "refuta_o_corrige" | "rompe_o_polemiza"
   - "MUTA_EN": "metamorfosis_soporte" | "reemplaza_o_retoma"
   - "RESUENA_CON": "paralelo_mitico_simbolico" | "tecnica_convergente"
   - "ENCARNA_HIPOTESIS": "simboliza" | "sintoma_de"
4. Campos obligatorios en cada arista:
   - "source_ref": slug del nodo origen
   - "target_ref": slug del nodo destino
   - "relation_type", "sub_arista", "relation_label" (verbo claro en español)
   - "nivel_certeza": "verificado" | "interpretacion" | "hipotesis_alternativa"
   - "fuente": si el texto menciona un libro/fuente real, usalo; si NO menciona fuente, escribí EXACTAMENTE "[CITAR FUENTE]" (PROHIBIDO inventar libros o autores).
   - "nota_breve": string breve

TEXTO CRUDO DEL INVESTIGADOR:
${prompt}

Devolvé ÚNICAMENTE JSON válido con la estructura { "puzzle_slug": "${targetPuzzle}", "nodes": [...], "edges": [...] }.`;

    const { data, modelUsed } = await fetchGeminiWithFallback(
      env,
      'SMART',
      { contents: [{ parts: [{ text: batchPrompt }] }] },
      { responseMimeType: 'application/json', thinkingLevel: 'low' }
    );

    const rawText = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return new Response(
        JSON.stringify({ ok: false, error: 'Flash no devolvió un JSON válido.', rawText }),
        { status: 502, headers: jsonHeaders }
      );
    }

    const normalizedBatch = {
      puzzle_slug: String(parsed?.puzzle_slug || targetPuzzle).trim().toLowerCase(),
      nodes: Array.isArray(parsed?.nodes) ? parsed.nodes : [],
      edges: Array.isArray(parsed?.edges)
        ? parsed.edges.map((e) => ({
            ...e,
            relation_type: e?.relation_type || e?.conector_maestro || '',
            fuente: e?.fuente || e?.book_or_source_title || '[CITAR FUENTE]'
          }))
        : []
    };

    return new Response(
      JSON.stringify({
        ok: true,
        mode: 'raw-to-batch',
        modelUsed,
        batch: normalizedBatch
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // ── MODO 3: DESPACHAR POST APROBADO POR HITL ──────────────────────────────
  if (mode === 'dispatch-post') {
    const destination = String(body.destination || 'scriptorium'); // 'hemeroteca' | 'alternative' | 'scriptorium'
    const draft = body.draft || {};
    const title = String(draft.title || 'Ensayo desde el Grafo TGP').trim();
    const markdownBody = String(draft.markdownBody || '').trim();
    const summary = String(draft.summary || '').trim();

    if (!markdownBody) {
      return new Response(JSON.stringify({ ok: false, error: 'No hay borrador para despachar.' }), {
        status: 400,
        headers: jsonHeaders
      });
    }

    const slug = title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64);

    if (destination === 'scriptorium') {
      return new Response(
        JSON.stringify({
          ok: true,
          destination: 'scriptorium',
          slug,
          filename: `${slug || 'borrador-grafo'}.md`,
          markdown: `---\ntitle: "${title.replace(/"/g, "'")}"\nsummary: "${summary.replace(/"/g, "'")}"\nsource: "grafo-bento-hubs"\n---\n\n${markdownBody}`,
          targetUrl: 'https://scriptorium.thegreatpuzzleproject.com/'
        }),
        { status: 200, headers: jsonHeaders }
      );
    }

    // Despacho real hacia GitHub (Hemeroteca o Alternative) si existe GITHUB_TOKEN en Cloudflare Pages
    const isAlt = destination === 'alternative';
    const ghToken = isAlt
      ? (env?.GITHUB_TOKEN_ALTERNATIVE || env?.GITHUB_TOKEN || '').trim()
      : (env?.GITHUB_TOKEN || '').trim();
    const repo = isAlt ? 'ygnatiux-sys/tgp-webfinal2026' : 'ygnatiux-sys/tgp-hemeroteca';
    const today = new Date().toISOString().slice(0, 10);

    const incomingNodes = Array.isArray(body?.focusNodes) ? body.focusNodes : [];
    const authorCards = incomingNodes
      .filter((n) => n && typeof n.primary_image_url === 'string' && n.primary_image_url.startsWith('http'))
      .slice(0, 4)
      .map((n) => ({
        label: String(n.label || ''),
        epoch: String(n.epoch || ''),
        image: String(n.primary_image_url)
      }));
    const galleryUrls = authorCards.map((c) => c.image);
    const primaryCover = galleryUrls[0] || '/images/favicon.TGP.webp';

    const galleryYaml = galleryUrls.length > 0 ? `\ngallery:\n${galleryUrls.map((u) => `  - "${u}"`).join('\n')}` : '';
    const fileContent = isAlt
      ? `---\ntitle: "${title.replace(/"/g, "'")}"\nvolanta: "${String(body?.hubTitle || 'Grafo TGP · Historia de las Ideas').replace(/"/g, "'")}"\ndate: "${today}"\nabstract: "${summary.replace(/"/g, "'")}"\ndescription: "${summary.replace(/"/g, "'")}"\nauthor: "Xavier Benítez"\ncategory: "Historia de las Ideas"\ncoverImage: "${primaryCover}"\nheroUrl: "${primaryCover}"${galleryYaml}\ndraft: false\n---\n\n${markdownBody}\n`
      : `${markdownBody}\n`;

    if (!ghToken) {
      return new Response(
        JSON.stringify({
          ok: true,
          queuedLocally: true,
          destination,
          slug,
          filename: `${slug}.md`,
          markdown: fileContent,
          message:
            'Borrador empaquetado listo para publicar (GITHUB_TOKEN no configurado en Pages para escritura directa; podés descargarlo en .md o pegarlo en Scriptorium/Telegram).'
        }),
        { status: 200, headers: jsonHeaders }
      );
    }

    const putGhFile = async (pathInRepo, contentStr, commitMsg) => {
      const url = `https://api.github.com/repos/${repo}/contents/${pathInRepo}`;
      let sha;
      const check = await fetch(`${url}?ref=main`, {
        headers: { Authorization: `Bearer ${ghToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'TGP-Grafo-Smart-Assistant' }
      });
      if (check.ok) {
        const existing = await check.json().catch(() => ({}));
        sha = existing?.sha;
      }
      const encoded = btoa(unescape(encodeURIComponent(contentStr)));
      return fetch(url, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${ghToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'TGP-Grafo-Smart-Assistant'
        },
        body: JSON.stringify({
          message: commitMsg,
          content: encoded,
          branch: 'main',
          ...(sha ? { sha } : {})
        })
      });
    };

    let ghRes;
    if (isAlt) {
      ghRes = await putGhFile(`src/content/ensayos/${slug}.mdx`, fileContent, `feat(grafo-hitl): publicar ${slug}`);
    } else {
      const indexJson = {
        title: title.replace(/"/g, "'"),
        volanta: String(body?.hubTitle || 'Grafo TGP · Historia de las Ideas'),
        date: today,
        category: 'Historia de las Ideas',
        themeColor: 'british-green',
        draft: false,
        coverImage: primaryCover,
        heroUrl: primaryCover,
        gallery: galleryUrls,
        videoBg: null,
        excerpt: summary.replace(/"/g, "'"),
        generador: 'Grafo TGP · Abanico de Autores',
        generadorTexto: '',
        generadorImagen: '',
        notasInvestigador: authorCards.length > 0 ? JSON.stringify({ abanicoAutores: authorCards }) : '',
        spotifyLink: null,
        youtubeLink: null
      };
      const metaRes = await putGhFile(
        `src/content/ensayos/${slug}/index.json`,
        JSON.stringify(indexJson, null, 2),
        `feat(grafo-hitl): metadata ${slug}`
      );
      if (!metaRes.ok) {
        const errText = await metaRes.text().catch(() => '');
        return new Response(
          JSON.stringify({ ok: false, error: `GitHub rechazó index.json (${metaRes.status}): ${errText.slice(0, 200)}` }),
          { status: 502, headers: jsonHeaders }
        );
      }
      ghRes = await putGhFile(
        `src/content/ensayos/${slug}/content.mdoc`,
        fileContent,
        `feat(grafo-hitl): publicar ${slug}`
      );
    }

    if (!ghRes.ok) {
      const errText = await ghRes.text().catch(() => '');
      return new Response(
        JSON.stringify({
          ok: false,
          error: `GitHub rechazó la publicación (${ghRes.status}): ${errText.slice(0, 200)}`
        }),
        { status: 502, headers: jsonHeaders }
      );
    }

    const ghJson = await ghRes.json();
    const directUrl = isAlt
      ? `https://alternative.thegreatpuzzleproject.com/ensayos/${slug}`
      : `https://thegreatpuzzleproject.com/hemeroteca/${slug}/`;

    return new Response(
      JSON.stringify({
        ok: true,
        destination,
        slug,
        directUrl,
        commitUrl: ghJson?.commit?.html_url || null,
        message: `Publicado con éxito en ${isAlt ? 'TGP Alternative' : 'Hemeroteca TGP'}. Cloudflare lo reflejará en ~90 segundos.`
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // ── BÚSQUEDA EN BIBLIOTECA TURSO SI LA LENTE LO PIDE ─────────────────────
  const focusKeywords = [
    prompt,
    ...focusNodes.slice(0, 4).map((n) => n.label),
    hubTitle
  ]
    .filter(Boolean)
    .join(' ');

  let tursoRes = { hits: [], source: 'skipped' };
  if (lens === 'turso' || lens === 'hybrid') {
    tursoRes = await queryTursoContext(env, focusKeywords, 4);
  }

  const tursoBlock = tursoRes.hits.length
    ? tursoRes.hits
        .map((h, idx) => `[TURSO ${idx + 1}] ${h.author} — "${h.book}" (${h.estatuto}):\n${h.excerpt}`)
        .join('\n\n')
    : '(Sin fragmentos adicionales de Turso disponibles para esta consulta; apoyate estrictamente en las fichas y notas del Grafo D1).';

  const focusBlock = buildFocusBlock(focusNodes, focusEdges, hubTitle, bridgeSummary);

  // ── MODO 1B: ANÁLISIS ESTRICTO DE RECORTE DE MESA DE DISECCIÓN (3 MODOS FLASH) ──
  if (mode === 'dissection-analyze' || dissectionMode) {
    const modeDirectives = {
      hypotheses:
        'ENTREGABLE: Formulá entre 2 y 3 ángulos de tesis / tensiones historiográficas concretas a partir de este recorte. Para cada ángulo citá explícitamente las aristas (Origen -> Relación -> Destino) y los nodos bisagra que lo sostienen.',
      'chapter-outline':
        'ENTREGABLE: Proponé un esquema estructurado de capítulo / subcapítulos en Markdown (## y ###) siguiendo el hilo cronológico y lógico de las aristas del recorte, indicando qué fuente o libro respalda cada sección.',
      microchronicle:
        'ENTREGABLE: Redactá una microcrónica histórica verificada de 300 a 400 palabras sobre el puente o recorte en español rioplatense culto y sobrio (estilo ensayístico de Xavier Benítez, cero adjetivos grandilocuentes), cerrando con un bloque breve de trazabilidad de fuentes citadas.'
    };
    const chosenDirective = modeDirectives[dissectionMode] || modeDirectives.hypotheses;

    const dissectionPrompt = `Sos el asistente editorial de investigación de Xavier Benítez (The Great Puzzle Project).
REGLA ESTRICTA ANTI-INVENCIÓN:
- Usá EXCLUSIVAMENTE las aristas del recorte y los pasajes de Turso provistos como columna vertebral.
- Prohibido inventar fechas, libros, citas o vínculos que no figuren en el contexto.
- Si falta un dato o una conexión probatoria para sostener un paso, señalalo explícitamente con "[FALTA EVIDENCIA EN EL RECORTE]" en lugar de rellenar.

${focusBlock}

FRAGMENTOS DE BIBLIOTECA TURSO (${lens}):
${tursoBlock}

${chosenDirective}
${prompt ? `\nINDICACIÓN EXTRA DEL AUTOR: ${prompt}` : ''}

Respondé en Markdown limpio y listo para copiar directo a un borrador de libro.`;

    const { data, modelUsed } = await fetchGeminiWithFallback(
      env,
      'SMART',
      { contents: [{ parts: [{ text: dissectionPrompt }] }] },
      { thinkingLevel: 'low' }
    );

    const answer =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'No pude generar el análisis estructurado para este recorte.';

    return new Response(
      JSON.stringify({
        ok: true,
        mode: 'dissection-analyze',
        dissectionMode: dissectionMode || 'hypotheses',
        lens,
        modelUsed,
        tursoHitsCount: tursoRes.hits.length,
        answer
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // ── MODO 2: FORJAR BORRADOR DE POST DESDE RACIMO ─────────────────────────
  if (mode === 'draft-post') {
    const draftPrompt = `Sos Xavier Benítez (The Great Puzzle Project). Redactá un borrador editorial riguroso en español rioplatense culto (sin clichés esotéricos ni introducciones de manual; apertura por anomalía material o documental, anclaje histórico, tensión historiográfica y cierre en destilación filosófica).

CONTEXTO DEL RACIMO SELECCIONADO EN EL GRAFO:
${focusBlock}

CITAS DE TU BIBLIOTECA TURSO (${lens}):
${tursoBlock}

CONSIGNA DEL AUTOR:
${prompt || 'Armá un artículo breve y potente que articule las tensiones y filiaciones de este racimo.'}

Devolvé ÚNICAMENTE un JSON válido con esta forma exacta:
{
  "title": "Título editorial con nervio",
  "summary": "Bajada de 2 líneas sobria para Open Graph y portada",
  "markdownBody": "Cuerpo completo en Markdown (3 a 5 secciones con subtítulos ##, citando los autores y fuentes del racimo)"
}`;

    const { data, modelUsed } = await fetchGeminiWithFallback(
      env,
      'SMART',
      { contents: [{ parts: [{ text: draftPrompt }] }] },
      { responseMimeType: 'application/json', thinkingLevel: 'low' }
    );

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    let parsed = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {
        title: `Constelación ${hubTitle || 'TGP'}`,
        summary: 'Borrador generado desde el racimo activo del Grafo TGP.',
        markdownBody: rawText
      };
    }

    return new Response(
      JSON.stringify({
        ok: true,
        mode: 'draft-post',
        lens,
        modelUsed,
        tursoHitsCount: tursoRes.hits.length,
        draft: parsed
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // ── MODO 1: CHAT CONTEXTUAL CON LENTE (TURSO / ABIERTO / HÍBRIDO) ────────
  const lensInstruction =
    lens === 'turso'
      ? 'RESTRICCIÓN ESTRICTA DE LENTE (MI BIBLIOTECA): Respondé basándote únicamente en los nodos/aristas del Grafo y en los fragmentos de Turso provistos. Si algo no está en esas fuentes, declaralo con honestidad.'
      : lens === 'open'
        ? 'LENTE ABIERTO: Combiná el contexto del Grafo con tu conocimiento historiográfico y filológico general para sugerir conexiones faltantes, fuentes primarias y ángulos editoriales.'
        : 'LENTE HÍBRIDO CONTRASTADO: Separá explícitamente tu respuesta en dos bloques breves: **1. En tu Biblioteca y Grafo** y **2. Contexto Abierto / Puentes Sugeridos**, sin mezclar fuentes.';

  const chatPrompt = `Sos el Asistente Smart del Grafo TGP (estilo colega editorial de Xavier Benítez: directo, claro, sin verborragia burocrática).
${lensInstruction}

${focusBlock}

FRAGMENTOS DE BIBLIOTECA TURSO:
${tursoBlock}

CONSULTA DEL INVESTIGADOR:
${prompt || 'Analizá este racimo y decime qué hipótesis editorial potente sale de acá.'}

Respondé de forma escaneable (máximo 220 palabras) en Markdown limpio.`;

  const { data, modelUsed } = await fetchGeminiWithFallback(
    env,
    lens === 'open' ? 'SMART' : 'SMART',
    { contents: [{ parts: [{ text: chatPrompt }] }] },
    { thinkingLevel: 'low' }
  );

  const answer =
    data?.candidates?.[0]?.content?.parts?.[0]?.text ||
    'No pude sintetizar una respuesta clara para este corte.';

  return new Response(
    JSON.stringify({
      ok: true,
      mode: 'chat',
      lens,
      modelUsed,
      tursoHitsCount: tursoRes.hits.length,
      answer
    }),
    { status: 200, headers: jsonHeaders }
  );
}
