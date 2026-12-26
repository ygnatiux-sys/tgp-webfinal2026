/**
 * functions/api/bento-graph/handlers/relacionDossiers.js
 * Lectura liviana y cacheable de `grafo_relacion_dossiers` (tabla aparte en D1).
 * Cero impacto en las lecturas de `bento_edges` / `bento_nodes` al abrir cada sala.
 */

function parseJsonArray(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(String(raw));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function handleRelacionDossiers(request, env, jsonHeaders) {
  const headers = {
    ...jsonHeaders,
    'Cache-Control': 'public, max-age=120, stale-while-revalidate=600'
  };

  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ ok: false, error: 'Método no permitido' }), {
      status: 405,
      headers
    });
  }

  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: true, dossiers: [], source: 'no-db' }), {
      status: 200,
      headers
    });
  }

  const url = new URL(request.url);
  const relacionId = (url.searchParams.get('relacion_id') || '').trim();
  const slug = (url.searchParams.get('slug') || '').trim();
  const includeObsolete = url.searchParams.get('include_obsolete') === '1';

  const baseSelect = `
    SELECT
      id, relacion_id, slug,
      etiqueta_codigo, etiqueta_humana,
      fecha_origen, fecha_destino, delta_anios, etiqueta_temporal,
      matiz_editorial, titulo_cruce,
      resumen_nivel1, brief_nivel2,
      tiene_nota_critica, titulo_nota_critica, nota_critica,
      fuentes_verificadas, destacado, url_articulo,
      estado, version_prompt, hash_fuente,
      creado_por, revisado_por, updated_at
    FROM grafo_relacion_dossiers
  `;

  try {
    let stmt;
    if (slug) {
      stmt = db.prepare(`${baseSelect} WHERE slug = ? LIMIT 1`).bind(slug);
    } else if (relacionId) {
      stmt = db.prepare(`${baseSelect} WHERE relacion_id = ? LIMIT 1`).bind(relacionId);
    } else if (includeObsolete) {
      stmt = db.prepare(`${baseSelect} ORDER BY destacado DESC, updated_at DESC LIMIT 200`);
    } else {
      stmt = db.prepare(
        `${baseSelect} WHERE estado != 'obsoleto' ORDER BY destacado DESC, updated_at DESC LIMIT 200`
      );
    }

    const { results = [] } = await stmt.all();
    const dossiers = results.map((row) => ({
      ...row,
      tiene_nota_critica: Number(row.tiene_nota_critica) === 1,
      destacado: Number(row.destacado) === 1,
      fuentes_verificadas: parseJsonArray(row.fuentes_verificadas)
    }));

    return new Response(
      JSON.stringify({ ok: true, count: dossiers.length, dossiers }),
      { status: 200, headers }
    );
  } catch (err) {
    // Si la tabla todavía no existiera en algún entorno local, responder vacío sin romper la UI
    return new Response(
      JSON.stringify({ ok: true, dossiers: [], warning: String(err?.message || err) }),
      { status: 200, headers }
    );
  }
}
