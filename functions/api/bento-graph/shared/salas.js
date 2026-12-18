/**
 * functions/api/bento-graph/shared/salas.js
 * Capa superior "Salas" de TGP Grafo (aditiva y 100 % compatible con los 42 nodos y 8 constelaciones).
 */

export const INITIAL_SALAS = [
  {
    id: 'sala-transmision-hermetismo',
    slug: 'transmision-y-hermetismo',
    titulo: 'Transmisión del Saber y Hermetismo',
    subtitulo: 'De Toledo y Palermo al barroco hermético y la revolución científica',
    descripcion_breve:
      'Redes de traductores, cortes eruditas, polimatía barroca, alquimia y utopías que articularon el paso del conocimiento antiguo a la modernidad.',
    destino_editorial_principal: 'web',
    acceso: 'publica',
    orden: 1,
    ecosystem_links: [
      {
        tipo: 'web',
        titulo: 'Ensayos Cinemáticos en The Great Puzzle Project',
        url: 'https://thegreatpuzzleproject.com/ensayos-cinematicos'
      },
      {
        tipo: 'hemeroteca',
        titulo: 'Hemeroteca TGP · Archivo de ensayos',
        url: 'https://thegreatpuzzleproject.com/hemeroteca'
      }
    ]
  },
  {
    id: 'sala-civilizaciones-territorios',
    slug: 'civilizaciones-y-territorios',
    titulo: 'Civilizaciones y Territorios Antiguos',
    subtitulo: 'Geohistoria, centros rituales y confederaciones precolombinas',
    descripcion_breve:
      'Constelaciones geohistóricas ancladas en territorio real: ligas políticas, arquitectura monumental y rutas de intercambio antiguo.',
    destino_editorial_principal: 'web',
    acceso: 'publica',
    orden: 2,
    ecosystem_links: [
      {
        tipo: 'web',
        titulo: 'Colecciones Arqueohistóricas en TGP',
        url: 'https://thegreatpuzzleproject.com/colecciones'
      },
      {
        tipo: 'hemeroteca',
        titulo: 'Últimas publicaciones en Hemeroteca',
        url: 'https://thegreatpuzzleproject.com/latest-posts'
      }
    ]
  },
  {
    id: 'sala-genealogias-heterodoxas',
    slug: 'genealogias-heterodoxas',
    titulo: 'Genealogías Alternativas e Historia del Mito',
    subtitulo: 'De Babel y la Atlántida a la arqueología prohibida del siglo XX',
    descripcion_breve:
      'Historia intelectual de las hipótesis heterodoxas, el difusionismo secular, el catastrofismo y los debates sobre la antigüedad humana.',
    destino_editorial_principal: 'alternative',
    acceso: 'publica',
    orden: 3,
    ecosystem_links: [
      {
        tipo: 'alternative',
        titulo: 'TGP Historia Alternativa · Portada',
        url: 'https://alternative.thegreatpuzzleproject.com/'
      },
      {
        tipo: 'alternative',
        titulo: 'Dossier: La fractura estratigráfica (Blavatsky, Donnelly, Cremo)',
        url: 'https://alternative.thegreatpuzzleproject.com/ensayos/la-fractura-estratigrafica-de-la-teosofia-al-filtro-de-conocimiento'
      }
    ]
  }
];

export const HUB_SALA_ASSIGNMENTS = [
  {
    id: 'hub-hermetismo-renacentista',
    sala_slug: 'transmision-y-hermetismo',
    acceso: 'publica',
    ecosystem_links: [
      {
        tipo: 'web',
        titulo: 'Hemeroteca · Hermetismo y memoria',
        url: 'https://thegreatpuzzleproject.com/hemeroteca'
      }
    ]
  },
  {
    id: 'hub-revolucion-cientifica',
    sala_slug: 'transmision-y-hermetismo',
    acceso: 'miembros',
    ecosystem_links: []
  },
  {
    id: 'hub-utopias-edad-moderna',
    sala_slug: 'transmision-y-hermetismo',
    acceso: 'miembros',
    ecosystem_links: []
  },
  {
    id: 'hub-toledo-alfonso-x',
    sala_slug: 'transmision-y-hermetismo',
    acceso: 'miembros',
    ecosystem_links: []
  },
  {
    id: 'hub-palermo-federico-ii',
    sala_slug: 'transmision-y-hermetismo',
    acceso: 'miembros',
    ecosystem_links: []
  },
  {
    id: 'hub-geo-mvupn1q1',
    sala_slug: 'civilizaciones-y-territorios',
    acceso: 'publica',
    ecosystem_links: [
      {
        tipo: 'web',
        titulo: 'Colecciones de América en TGP',
        url: 'https://thegreatpuzzleproject.com/colecciones'
      }
    ]
  },
  {
    id: 'hub-civilizacion-madre-1462-1882',
    clean_title: 'Hacia la Civilización Madre: De Babel a la Atlántida (1462–1882)',
    sala_slug: 'genealogias-heterodoxas',
    acceso: 'publica',
    ecosystem_links: [
      {
        tipo: 'alternative',
        titulo: 'La fractura estratigráfica: de la teosofía al filtro de conocimiento',
        url: 'https://alternative.thegreatpuzzleproject.com/ensayos/la-fractura-estratigrafica-de-la-teosofia-al-filtro-de-conocimiento'
      }
    ]
  },
  {
    id: 'hub-arqueologia-prohibida-sxx',
    clean_title: 'Arqueología Prohibida & Catastrofismo S. XX (1950–1993)',
    sala_slug: 'genealogias-heterodoxas',
    acceso: 'miembros',
    ecosystem_links: [
      {
        tipo: 'alternative',
        titulo: 'Immanuel Velikovsky: El sismógrafo del trauma celeste',
        url: 'https://alternative.thegreatpuzzleproject.com/ensayos/immanuel-velikovsky-el-sismografo-del-trauma-celeste'
      }
    ]
  }
];

let salasSeededInIsolate = false;

export async function ensureSalasSeed(db) {
  if (!db || salasSeededInIsolate) return;

  const stmts = [];
  for (const s of INITIAL_SALAS) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO bento_salas
           (id, slug, titulo, subtitulo, descripcion_breve, destino_editorial_principal, acceso, orden, ecosystem_links_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          s.id,
          s.slug,
          s.titulo,
          s.subtitulo,
          s.descripcion_breve,
          s.destino_editorial_principal,
          s.acceso,
          s.orden,
          JSON.stringify(s.ecosystem_links)
        )
    );
  }

  for (const h of HUB_SALA_ASSIGNMENTS) {
    if (h.clean_title) {
      stmts.push(
        db
          .prepare(
            `UPDATE bento_hubs
             SET title = ?,
                 sala_slug = COALESCE(NULLIF(sala_slug, ''), ?),
                 acceso = COALESCE(NULLIF(acceso, ''), ?),
                 ecosystem_links_json = CASE
                   WHEN ecosystem_links_json IS NULL OR ecosystem_links_json = '' OR ecosystem_links_json = '[]'
                   THEN ? ELSE ecosystem_links_json END
             WHERE id = ?`
          )
          .bind(h.clean_title, h.sala_slug, h.acceso, JSON.stringify(h.ecosystem_links || []), h.id)
      );
    } else {
      stmts.push(
        db
          .prepare(
            `UPDATE bento_hubs
             SET sala_slug = COALESCE(NULLIF(sala_slug, ''), ?),
                 acceso = COALESCE(NULLIF(acceso, ''), ?),
                 ecosystem_links_json = CASE
                   WHEN ecosystem_links_json IS NULL OR ecosystem_links_json = '' OR ecosystem_links_json = '[]'
                   THEN ? ELSE ecosystem_links_json END
             WHERE id = ?`
          )
          .bind(h.sala_slug, h.acceso, JSON.stringify(h.ecosystem_links || []), h.id)
      );
    }
  }

  await db.batch(stmts);
  salasSeededInIsolate = true;
}

export function safeParseLinks(jsonStr) {
  if (Array.isArray(jsonStr)) return jsonStr;
  if (!jsonStr || typeof jsonStr !== 'string') return [];
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function handleSalas(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: 'Database binding DB_BENTO_GRAPH missing' }), {
      status: 500,
      headers: jsonHeaders
    });
  }

  await ensureSalasSeed(db);

  if (request.method === 'GET') {
    const [salasR, hubsR, linksR] = await Promise.all([
      db.prepare('SELECT * FROM bento_salas ORDER BY orden ASC, created_at ASC').all(),
      db.prepare('SELECT * FROM bento_hubs ORDER BY created_at ASC').all(),
      db.prepare('SELECT hub_id, COUNT(*) AS node_count FROM bento_hub_nodes GROUP BY hub_id').all()
    ]);

    const nodeCountByHub = new Map((linksR.results || []).map((r) => [r.hub_id, Number(r.node_count || 0)]));
    const hubs = (hubsR.results || []).map((h) => ({
      ...h,
      sala_slug: h.sala_slug || 'transmision-y-hermetismo',
      acceso: h.acceso || 'miembros',
      ecosystem_links: safeParseLinks(h.ecosystem_links_json),
      node_count: nodeCountByHub.get(h.id) || 0
    }));

    const salas = (salasR.results || []).map((s) => {
      const salaHubs = hubs.filter((h) => h.sala_slug === s.slug);
      return {
        ...s,
        ecosystem_links: safeParseLinks(s.ecosystem_links_json),
        constelaciones_count: salaHubs.length,
        nodos_count: salaHubs.reduce((acc, h) => acc + h.node_count, 0),
        hubs: salaHubs
      };
    });

    return new Response(JSON.stringify({ ok: true, salas, total_hubs: hubs.length }), {
      status: 200,
      headers: jsonHeaders
    });
  }

  return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
    status: 405,
    headers: jsonHeaders
  });
}
