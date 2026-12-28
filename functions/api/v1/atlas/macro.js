/**
 * GET /api/v1/atlas/macro
 * Agregación liviana de los 6 Dominios macro, sus salas publicadas, nodos de archivo base
 * (sin sala publicada aún) y puentes inter-dominio para la Vista Macro D3 en /atlas/.
 */
import { jsonResponse } from '../_utils.js';

const DOMINIOS_CANON = [
  {
    id: 'mundo-antiguo-y-profundo',
    label: 'Mundo antiguo y profundo',
    shortLabel: 'Mundo Antiguo',
    tone: 'sand'
  },
  {
    id: 'sistemas-de-sentido-y-creencia',
    label: 'Sistemas de sentido y creencia',
    shortLabel: 'Sentido y Creencia',
    tone: 'lavender'
  },
  {
    id: 'poder-archivo-y-epistemologia',
    label: 'Poder, archivo y epistemología',
    shortLabel: 'Archivo y Poder',
    tone: 'blue'
  },
  {
    id: 'artes-musica-y-sensibilidad',
    label: 'Artes, música y sensibilidad',
    shortLabel: 'Artes y Música',
    tone: 'terracotta'
  },
  {
    id: 'ciencia-tecnica-y-soportes',
    label: 'Ciencia, técnica y soportes',
    shortLabel: 'Ciencia y Soportes',
    tone: 'sage'
  },
  {
    id: 'anomalias-y-fronteras',
    label: 'Anomalías y fronteras',
    shortLabel: 'Anomalías',
    tone: 'sand'
  }
];

export async function onRequestGet({ env }) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }, 500);
  }

  try {
    // 1. Conteo real de nodos por dominio y capa editorial
    const domainCountsRes = await db
      .prepare(
        `SELECT
          dominio,
          COUNT(*) AS total_nodos,
          SUM(CASE WHEN capa_editorial = 'canon_tgp' THEN 1 ELSE 0 END) AS canon_nodos
        FROM bento_nodes
        WHERE status = 'grounded'
          AND COALESCE(estatuto_grafo, 'canonico') = 'canonico'
          AND dominio IS NOT NULL
        GROUP BY dominio`
      )
      .all();

    // 2. Salas publicadas con su conteo real de nodos conectados + portada de respaldo
    const salasRes = await db
      .prepare(
        `SELECT
          r.slug,
          r.titulo,
          r.descripcion,
          r.categoria_hub,
          r.hero_r2_key,
          r.dominio,
          COUNT(DISTINCT u.n_id) AS nodos_en_sala,
          (
            SELECT COALESCE(
              CASE WHEN bn.r2_thumb_key IS NOT NULL AND TRIM(bn.r2_thumb_key) != '' THEN 'https://storage.thegreatpuzzleproject.com/' || LTRIM(bn.r2_thumb_key, '/') ELSE NULL END,
              bn.primary_image_url
            )
            FROM bento_nodes bn
            JOIN bento_edges be ON (be.source_id = bn.id OR be.target_id = bn.id)
            JOIN bento_edge_puzzles bep ON bep.edge_id = be.id
            WHERE bep.puzzle_slug = r.slug
              AND be.estado_revision = 'aprobado'
              AND COALESCE(be.estatuto_grafo, 'canonico') = 'canonico'
              AND COALESCE(bn.estatuto_grafo, 'canonico') = 'canonico'
              AND (bn.r2_thumb_key IS NOT NULL OR bn.primary_image_url IS NOT NULL)
            LIMIT 1
          ) AS fallback_cover_url
        FROM bento_puzzles_registry r
        LEFT JOIN (
          SELECT ep.puzzle_slug, e.source_id AS n_id
          FROM bento_edge_puzzles ep
          JOIN bento_edges e ON e.id = ep.edge_id
          WHERE e.estado_revision = 'aprobado' AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
          UNION
          SELECT ep.puzzle_slug, e.target_id AS n_id
          FROM bento_edge_puzzles ep
          JOIN bento_edges e ON e.id = ep.edge_id
          WHERE e.estado_revision = 'aprobado' AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
        ) u ON u.puzzle_slug = r.slug
        WHERE r.estado = 'publicado' AND r.dominio IS NOT NULL
        GROUP BY r.slug, r.titulo, r.descripcion, r.categoria_hub, r.hero_r2_key, r.dominio
        ORDER BY nodos_en_sala DESC, r.titulo ASC`
      )
      .all();

    // 3. Nodos por dominio que todavía NO pertenecen a ninguna sala publicada (archivo base)
    const unroomedRes = await db
      .prepare(
        `SELECT
          n.dominio,
          COUNT(*) AS nodos_sin_sala
        FROM bento_nodes n
        WHERE n.status = 'grounded'
          AND COALESCE(n.estatuto_grafo, 'canonico') = 'canonico'
          AND n.dominio IS NOT NULL
          AND n.id NOT IN (
            SELECT e.source_id FROM bento_edges e
            JOIN bento_edge_puzzles ep ON ep.edge_id = e.id
            JOIN bento_puzzles_registry r ON r.slug = ep.puzzle_slug
            WHERE e.estado_revision = 'aprobado' AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico' AND r.estado = 'publicado'
            UNION
            SELECT e.target_id FROM bento_edges e
            JOIN bento_edge_puzzles ep ON ep.edge_id = e.id
            JOIN bento_puzzles_registry r ON r.slug = ep.puzzle_slug
            WHERE e.estado_revision = 'aprobado' AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico' AND r.estado = 'publicado'
          )
        GROUP BY n.dominio`
      )
      .all();

    // 4. Puentes inter-dominio (aristas aprobadas o verificadas que cruzan dos dominios distintos)
    const bridgesRes = await db
      .prepare(
        `SELECT
          CASE WHEN ns.dominio < nt.dominio THEN ns.dominio ELSE nt.dominio END AS dominio_a,
          CASE WHEN ns.dominio < nt.dominio THEN nt.dominio ELSE ns.dominio END AS dominio_b,
          COUNT(*) AS weight,
          GROUP_CONCAT(DISTINCT e.relation_type) AS conectores
        FROM bento_edges e
        JOIN bento_nodes ns ON ns.id = e.source_id
        JOIN bento_nodes nt ON nt.id = e.target_id
        WHERE ns.status = 'grounded'
          AND nt.status = 'grounded'
          AND COALESCE(e.estatuto_grafo, 'canonico') = 'canonico'
          AND COALESCE(ns.estatuto_grafo, 'canonico') = 'canonico'
          AND COALESCE(nt.estatuto_grafo, 'canonico') = 'canonico'
          AND ns.dominio IS NOT NULL
          AND nt.dominio IS NOT NULL
          AND ns.dominio != nt.dominio
        GROUP BY dominio_a, dominio_b
        ORDER BY weight DESC`
      )
      .all();

    const countByDom = new Map();
    for (const row of domainCountsRes.results || []) {
      countByDom.set(row.dominio, {
        total_nodos: Number(row.total_nodos || 0),
        canon_nodos: Number(row.canon_nodos || 0)
      });
    }

    const salasByDom = new Map();
    for (const row of salasRes.results || []) {
      const list = salasByDom.get(row.dominio) || [];
      const coverUrl = row.hero_r2_key
        ? `https://storage.thegreatpuzzleproject.com/${String(row.hero_r2_key).replace(/^\/+/, '')}`
        : row.fallback_cover_url || null;
      list.push({
        slug: row.slug,
        titulo: row.titulo,
        descripcion: row.descripcion || null,
        categoria_hub: row.categoria_hub || null,
        cover_url: coverUrl,
        nodos_count: Number(row.nodos_en_sala || 0),
        href: `/sala/${row.slug}`
      });
      salasByDom.set(row.dominio, list);
    }

    const unroomedByDom = new Map();
    for (const row of unroomedRes.results || []) {
      unroomedByDom.set(row.dominio, Number(row.nodos_sin_sala || 0));
    }

    const domains = DOMINIOS_CANON.map((d) => {
      const counts = countByDom.get(d.id) || { total_nodos: 0, canon_nodos: 0 };
      return {
        ...d,
        total_nodos: counts.total_nodos,
        canon_nodos: counts.canon_nodos,
        nodos_archivo_base: unroomedByDom.get(d.id) || 0,
        salas: salasByDom.get(d.id) || []
      };
    });

    const bridges = (bridgesRes.results || []).map((b) => ({
      source: b.dominio_a,
      target: b.dominio_b,
      weight: Number(b.weight || 0),
      conectores: String(b.conectores || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }));

    const totalNodes = domains.reduce((acc, d) => acc + d.total_nodos, 0);

    return new Response(
      JSON.stringify({
        ok: true,
        stats: {
          total_nodes: totalNodes,
          total_domains: domains.length,
          total_bridges: bridges.reduce((acc, b) => acc + b.weight, 0)
        },
        domains,
        bridges
      }),
      {
        status: 200,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'access-control-allow-origin': '*',
          'cache-control': 'public, max-age=120, s-maxage=600, stale-while-revalidate=3600'
        }
      }
    );
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Macro query error' }, 500);
  }
}
