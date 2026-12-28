/**
 * functions/api/bento-graph/handlers/escenaInforme.js
 * Lectura liviana por clave (1 sola fila) de `grafo_escenas_informes` + `grafo_notas_rag_ancladas`
 * y catálogo de `grafo_macro_salas` + `grafo_salas_config`.
 * Regla de ahorro D1: nunca trae todos los informes al abrir el mapa.
 */

function safeParseJson(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return fallback;
  }
}

export async function handleEscenaInforme(request, env, jsonHeaders) {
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
    return new Response(JSON.stringify({ ok: true, encontrado: false }), { status: 200, headers });
  }

  const url = new URL(request.url);
  const clave = (url.searchParams.get('clave') || '').trim();
  const sala = (url.searchParams.get('sala') || '').trim();
  const relacion = (url.searchParams.get('relacion') || '').trim().toUpperCase();
  const capa = (url.searchParams.get('capa') || '').trim().toLowerCase();

  try {
    let row = null;
    if (clave) {
      const r = await db
        .prepare(`SELECT * FROM grafo_escenas_informes WHERE clave_canonica = ? LIMIT 1`)
        .bind(clave)
        .first();
      row = r || null;
    }

    if (!row && sala && relacion) {
      if (capa && (capa === 'analitica' || capa === 'analogica')) {
        const r = await db
          .prepare(
            `SELECT * FROM grafo_escenas_informes
             WHERE sala_id = ? AND upper(relacion_tipo) = ? AND lower(capa) = ? AND estado != 'obsoleto'
             ORDER BY CASE estado WHEN 'publicado' THEN 0 ELSE 1 END, actualizado_en DESC
             LIMIT 1`
          )
          .bind(sala, relacion, capa)
          .first();
        row = r || null;
      }
      if (!row) {
        const r = await db
          .prepare(
            `SELECT * FROM grafo_escenas_informes
             WHERE sala_id = ? AND upper(relacion_tipo) = ? AND estado != 'obsoleto'
             ORDER BY CASE estado WHEN 'publicado' THEN 0 ELSE 1 END, actualizado_en DESC
             LIMIT 1`
          )
          .bind(sala, relacion)
          .first();
        row = r || null;
      }
    }

    if (!row) {
      return new Response(JSON.stringify({ ok: true, encontrado: false }), { status: 200, headers });
    }

    const notasRes = await db
      .prepare(
        `SELECT id, clave_canonica, nodo_id, orden, autor, obra, anio,
                editorial_o_contexto, cita_o_sintesis, tipo_nota,
                turso_libro_id, turso_fragmento_id, estado_verificacion
         FROM grafo_notas_rag_ancladas
         WHERE clave_canonica = ?
         ORDER BY orden ASC, id ASC`
      )
      .bind(row.clave_canonica)
      .all();

    const informe = {
      clave_canonica: row.clave_canonica,
      sala_id: row.sala_id,
      capa: row.capa,
      relacion_tipo: row.relacion_tipo,
      titulo: row.titulo,
      rango_anios_obras: row.rango_anios_obras,
      rango_anios_biograficos: row.rango_anios_biograficos,
      escala_temporal: row.escala_temporal,
      clasificacion_009: safeParseJson(row.clasificacion_009_json, null),
      nodos_ordenados: safeParseJson(row.nodos_ordenados_json, []),
      escena_resumen: row.escena_resumen,
      informe_estructurado: safeParseJson(row.informe_json, {}),
      hash_fuentes: row.hash_fuentes,
      modelo_generador: row.modelo_generador,
      estado: row.estado,
      actualizado_en: row.actualizado_en,
      notas_rag: Array.isArray(notasRes?.results) ? notasRes.results : []
    };

    return new Response(
      JSON.stringify({ ok: true, encontrado: true, informe }),
      { status: 200, headers }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: true, encontrado: false, warning: String(err?.message || err) }),
      { status: 200, headers }
    );
  }
}

export async function handleMacroSalas(request, env, jsonHeaders) {
  const headers = {
    ...jsonHeaders,
    'Cache-Control': 'public, max-age=180, stale-while-revalidate=600'
  };

  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ ok: false, error: 'Método no permitido' }), {
      status: 405,
      headers
    });
  }

  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: true, macro_salas: [] }), { status: 200, headers });
  }

  try {
    const [macrosRes, salasRes] = await Promise.all([
      db.prepare(`SELECT * FROM grafo_macro_salas WHERE activa = 1 ORDER BY orden ASC`).all(),
      db.prepare(`SELECT * FROM grafo_salas_config ORDER BY orden ASC`).all()
    ]);

    const macros = (macrosRes?.results || []).map((m) => ({
      ...m,
      salas: (salasRes?.results || []).filter((s) => s.macro_sala_id === m.id)
    }));

    return new Response(
      JSON.stringify({ ok: true, macro_salas: macros }),
      { status: 200, headers }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: true, macro_salas: [], warning: String(err?.message || err) }),
      { status: 200, headers }
    );
  }
}
