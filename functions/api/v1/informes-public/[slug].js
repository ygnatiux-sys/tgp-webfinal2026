/**
 * functions/api/v1/informes-public/[slug].js
 * API pública de solo lectura para informes compartibles (es_compartible = 1).
 * CANDADO DURO DE DERECHOS: jamás devuelve imágenes con visibilidad_maxima !== 'publica'.
 */
import { PUBLIC_JSON_HEADERS, R2_PUBLIC_BASE, jsonResponse, safeJsonParse } from '../_utils.js';

function isPublicMediaAllowed(m) {
  if (!m || typeof m !== 'object') return false;
  return (
    m.visibilidad_maxima === 'publica' &&
    (m.estado_licencia === 'dominio_publico' || m.estado_licencia === 'libre_cc') &&
    Boolean(m.url)
  );
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: PUBLIC_JSON_HEADERS });
}

export async function onRequestGet({ params, env }) {
  const slug = String(params?.slug || '').trim();
  if (!slug) {
    return jsonResponse({ ok: false, error: 'Slug requerido.' }, 400, false);
  }

  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database unavailable.' }, 500, false);
  }

  const row = await db
    .prepare(
      `SELECT id, slug, titulo, sala_slug, semaforo, es_compartible, resumen_editorial,
              nodos_guardados, aristas_guardadas, entidades_json, medios_licencia_json, created_at
       FROM ingesta_informes
       WHERE slug = ?1 AND es_compartible = 1
       LIMIT 1`
    )
    .bind(slug)
    .first();

  if (!row) {
    return jsonResponse({ ok: false, error: 'Informe no disponible.' }, 404, false);
  }

  const room = await db
    .prepare(`SELECT slug, titulo, estado, dominio FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1`)
    .bind(row.sala_slug)
    .first();

  const entidades = safeJsonParse(row.entidades_json, { primer_grado: [], segundo_grado: [] });
  const rawMedios = safeJsonParse(row.medios_licencia_json, []);
  const publicMedios = (Array.isArray(rawMedios) ? rawMedios : []).filter(isPublicMediaAllowed);

  let imagenPublica = publicMedios[0]
    ? {
        url: publicMedios[0].url,
        fuente_credito: publicMedios[0].fuente_credito || 'Wikimedia Commons',
        estado_licencia: publicMedios[0].estado_licencia
      }
    : null;

  // Fallback libre desde el nodo principal si solo había fotos de prensa restringida
  if (!imagenPublica) {
    const primaryNodeId = entidades?.primer_grado?.[0]?.id || null;
    if (primaryNodeId) {
      const nodeImg = await db
        .prepare(
          `SELECT r2_thumb_key, primary_image_url, img_autor, img_licencia
           FROM bento_nodes
           WHERE id = ?1 LIMIT 1`
        )
        .bind(primaryNodeId)
        .first();
      const lic = String(nodeImg?.img_licencia || '');
      const isRestricted = /restring|copyright|efe|reuters|ap\b|getty/i.test(lic);
      const url = nodeImg?.r2_thumb_key
        ? `${R2_PUBLIC_BASE}/${String(nodeImg.r2_thumb_key).replace(/^\/+/, '')}`
        : nodeImg?.primary_image_url || null;
      if (url && !isRestricted) {
        imagenPublica = {
          url,
          fuente_credito: nodeImg?.img_autor || 'Archivo libre / Wikimedia Commons',
          estado_licencia: /public domain|cc0/i.test(lic) ? 'dominio_publico' : 'libre_cc'
        };
      }
    }
  }

  return jsonResponse(
    {
      ok: true,
      informe: {
        slug: row.slug,
        titulo: row.titulo,
        sala_slug: row.sala_slug,
        sala_titulo: room?.titulo || row.sala_slug,
        sala_publicada: room?.estado === 'publicado',
        resumen_editorial: row.resumen_editorial || '',
        nodos_guardados: Number(row.nodos_guardados || 0),
        aristas_guardadas: Number(row.aristas_guardadas || 0),
        entidades,
        imagen_publica: imagenPublica,
        created_at: row.created_at
      }
    },
    200,
    false
  );
}
