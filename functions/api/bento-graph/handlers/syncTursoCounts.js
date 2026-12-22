/**
 * functions/api/bento-graph/handlers/syncTursoCounts.js
 * Fase 2B-1B: Sincronización en tandas (Turso -> D1) mediante HTTP Pipeline (/v2/pipeline).
 * Protegido por Cloudflare Access (grafo.thegreatpuzzleproject.com), Bearer token o localhost.
 */

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isAuthorizedSyncRequest(request, env) {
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

function normText(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeParseJson(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function extractCleanPhrases(rawName) {
  const clean = String(rawName || '').trim();
  if (!clean) return [];
  const out = [];
  const base = clean.replace(/\s*\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (base.length >= 4) out.push(base);
  const parenMatches = clean.match(/\(([^)]+)\)/g) || [];
  for (const m of parenMatches) {
    const inner = m.slice(1, -1).trim();
    if (inner.length >= 5) out.push(inner);
  }
  return out;
}

function matchAuthorBook(bookAuthorNorm, candidateNamesNorm) {
  if (!bookAuthorNorm) return false;
  for (const cand of candidateNamesNorm) {
    if (!cand || cand.length < 4) continue;
    if (bookAuthorNorm === cand) return true;
    const words = cand.split(' ').filter((w) => w.length >= 3);
    if (words.length >= 2 && words.every((w) => bookAuthorNorm.includes(w))) {
      return true;
    }
  }
  return false;
}

function mapTursoResultRows(resultObj) {
  const result = resultObj?.response?.result;
  if (!result) return [];
  const cols = (result.cols || []).map((c) => c.name);
  return (result.rows || []).map((row) => {
    const obj = {};
    cols.forEach((col, i) => {
      obj[col] = row[i]?.value ?? null;
    });
    return obj;
  });
}

async function runTursoPipeline(httpUrl, token, statements) {
  const res = await fetch(httpUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      requests: [
        ...statements.map((stmt) => ({ type: 'execute', stmt })),
        { type: 'close' }
      ]
    })
  });
  if (!res.ok) {
    throw new Error(`Turso HTTP ${res.status}`);
  }
  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
}

export async function handleSyncTursoCounts(request, env, jsonHeaders) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Método no permitido' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  if (!isAuthorizedSyncRequest(request, env)) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Unauthorized: sincronización Turso protegida por Cloudflare Access o Bearer token.'
      }),
      { status: 401, headers: jsonHeaders }
    );
  }

  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }), {
      status: 500,
      headers: jsonHeaders
    });
  }

  const rawUrl = (env?.TURSO_DATABASE_URL || '').trim();
  const token = (env?.TURSO_AUTH_TOKEN || '').trim();
  if (!rawUrl || !token) {
    return new Response(
      JSON.stringify({ ok: false, error: 'TURSO_DATABASE_URL / TURSO_AUTH_TOKEN no configurados.' }),
      { status: 503, headers: jsonHeaders }
    );
  }

  const body = await request.json().catch(() => ({}));
  const dryRun = Boolean(body?.dryRun);
  const offset = Math.max(0, Number.parseInt(body?.offset ?? 0, 10) || 0);
  const limit = Math.min(25, Math.max(1, Number.parseInt(body?.limit ?? 15, 10) || 15));

  try {
    const [countRow, batchRes] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS total FROM bento_nodes WHERE status = 'grounded'").first(),
      db
        .prepare(
          "SELECT id, label, type, subtipo_entidad, alias_json FROM bento_nodes WHERE status = 'grounded' ORDER BY label ASC LIMIT ?1 OFFSET ?2"
        )
        .bind(limit, offset)
        .all()
    ]);

    const totalNodes = Number(countRow?.total || 0);
    const batchNodes = batchRes.results || [];
    if (batchNodes.length === 0) {
      return new Response(
        JSON.stringify({
          ok: true,
          dryRun,
          offset,
          limit,
          totalNodes,
          processed: 0,
          hasMore: false,
          nextOffset: offset,
          sample: []
        }),
        { status: 200, headers: jsonHeaders }
      );
    }

    const httpUrl = rawUrl.replace(/^libsql:\/\//i, 'https://').replace(/\/$/, '') + '/v2/pipeline';

    // Petición HTTP #1 a Turso: catálogo completo de libros (para obras propias)
    const booksPipeline = await runTursoPipeline(httpUrl, token, [
      { sql: 'SELECT book_hash, titulo_canonico, autor FROM libros', args: [] }
    ]);
    const allBooks = mapTursoResultRows(booksPipeline[0]).map((b) => ({
      book_hash: String(b.book_hash || ''),
      titulo: String(b.titulo_canonico || 'Libro sin título'),
      autor: String(b.autor || 'Autor no especificado'),
      autorNorm: normText(b.autor)
    }));

    // Preparar consultas FTS5 de frase exacta por cada nodo de la tanda
    const ftsStatements = [];
    const ftsIndexByNodeId = new Map();
    const preparedNodes = batchNodes.map((node) => {
      const subtipoLower = String(node.subtipo_entidad || '').toLowerCase();
      const typeLower = String(node.type || '').toLowerCase();
      const isGeographicNode =
        typeLower === 'lugar' || subtipoLower === 'lugar' || subtipoLower === 'ciudad';

      const aliases = safeParseJson(node.alias_json, []);
      const rawCandidates = [
        ...extractCleanPhrases(node.label),
        ...(Array.isArray(aliases) ? aliases.flatMap((a) => extractCleanPhrases(a)) : [])
      ];
      const uniqueCandidates = Array.from(new Set(rawCandidates));
      const candidateNamesNorm = uniqueCandidates.map(normText).filter(Boolean);
      const phraseQueries = isGeographicNode
        ? []
        : uniqueCandidates
            .filter((c) => c.includes(' ') || c.length >= 6)
            .slice(0, 4)
            .map((c) => `"${c.replace(/"/g, ' ').trim()}"`);

      if (phraseQueries.length > 0) {
        ftsIndexByNodeId.set(node.id, ftsStatements.length);
        ftsStatements.push({
          sql: `SELECT DISTINCT l.book_hash, l.titulo_canonico, l.autor
                FROM fragmentos_fts m
                JOIN fragmentos f ON f.id = m.rowid
                JOIN libros l ON l.book_hash = f.book_hash
                WHERE fragmentos_fts MATCH ?
                LIMIT 50`,
          args: [{ type: 'text', value: phraseQueries.join(' OR ') }]
        });
      }

      return { node, candidateNamesNorm, isGeographicNode };
    });

    // Petición HTTP #2 a Turso: todas las consultas FTS5 de la tanda en 1 solo pipeline
    const ftsPipeline =
      ftsStatements.length > 0 ? await runTursoPipeline(httpUrl, token, ftsStatements) : [];

    const results = [];
    const d1Statements = [];

    for (const { node, candidateNamesNorm, isGeographicNode } of preparedNodes) {
      const isPersonOrAuthor =
        !isGeographicNode &&
        (node.type === 'autor' || String(node.subtipo_entidad || '').toLowerCase() === 'persona');

      const ownedMap = new Map();
      if (isPersonOrAuthor) {
        for (const b of allBooks) {
          if (b.book_hash && matchAuthorBook(b.autorNorm, candidateNamesNorm)) {
            ownedMap.set(b.book_hash, {
              titulo: b.titulo,
              autor: b.autor,
              tipo: 'obra_propia'
            });
          }
        }
      }

      const mentionMap = new Map();
      const ftsIdx = ftsIndexByNodeId.get(node.id);
      if (!isGeographicNode && typeof ftsIdx === 'number' && ftsPipeline[ftsIdx]) {
        const hits = mapTursoResultRows(ftsPipeline[ftsIdx]);
        for (const h of hits) {
          const bh = String(h.book_hash || '');
          if (!bh || ownedMap.has(bh) || mentionMap.has(bh)) continue;
          mentionMap.set(bh, {
            titulo: String(h.titulo_canonico || 'Libro del corpus TGP'),
            autor: String(h.autor || 'Autor no especificado'),
            tipo: 'mencion'
          });
        }
      }

      const ownedList = Array.from(ownedMap.values());
      const mentionList = Array.from(mentionMap.values());
      const totalCount = isGeographicNode ? 0 : ownedList.length + mentionList.length;
      const preview = isGeographicNode ? [] : [...ownedList, ...mentionList].slice(0, 4);

      results.push({
        id: node.id,
        label: node.label,
        ownedCount: ownedList.length,
        mentionCount: mentionList.length,
        totalCount,
        note: isGeographicNode ? 'No aplica (nodo geográfico)' : null,
        preview
      });

      if (!dryRun) {
        d1Statements.push(
          db
            .prepare(
              'UPDATE bento_nodes SET rag_books_count = ?1, rag_books_preview_json = ?2 WHERE id = ?3'
            )
            .bind(totalCount, JSON.stringify(preview), node.id)
        );
      }
    }

    if (!dryRun && d1Statements.length > 0) {
      await db.batch(d1Statements);
    }

    const nextOffset = offset + batchNodes.length;
    return new Response(
      JSON.stringify({
        ok: true,
        dryRun,
        offset,
        limit,
        totalNodes,
        processed: batchNodes.length,
        hasMore: nextOffset < totalNodes,
        nextOffset,
        sample: results
      }),
      { status: 200, headers: jsonHeaders }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error sincronizando conteos Turso' }),
      { status: 500, headers: jsonHeaders }
    );
  }
}
