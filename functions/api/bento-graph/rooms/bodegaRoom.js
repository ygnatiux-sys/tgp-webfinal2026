/**
 * functions/api/bento-graph/rooms/bodegaRoom.js
 * ROOM DE BODEGA PERSISTENTE DE DATASETS LIMPIOS (D1 `bento_datasets_bodega` + R2 `R2_BENTO_MEDIA`)
 * - Permite guardar una sola vez un .KMZ/.KML/.CSV/.GeoJSON o extracción SPARQL y reutilizarlo
 *   infinitas veces con distintos Filtros Francotirador sin volver a subir el archivo.
 */

const SEED_BODEGA_ITEMS = [
  {
    id: 'bodega-mayagis-mesoamerica',
    title: '🌽 MayaGIS · Metrópolis y Sitios Mayas (Clásico y Posclásico)',
    source_type: 'kmz',
    description:
      'Catálogo georreferenciado de 14 ciudades-estado, puertos y centros astronómicos mayas de Yucatán, Petén, Chiapas y Copán con metadatos de período (Clásico / Posclásico) y alianzas políticas.',
    total_points: 14,
    bbox_json: '{"minLat":14.8,"maxLat":21.6,"minLng":-92.1,"maxLng":-87.4}',
    sample_tags_json:
      '["Liga de Mayapán","Posclásico","Clásico Tardío","Yucatán","Petén","Observatorio Astronómico","Ruta Comercial"]',
    points: [
      {
        name: 'Mayapán',
        lat: 20.6294,
        lng: -89.4606,
        period: 'Posclásico (1200 - 1441)',
        region: 'Yucatán',
        tags: ['Liga de Mayapán', 'Posclásico', 'Capital Amurallada', 'Observatorio Astronómico'],
        description:
          'Última gran capital política del Posclásico en Yucatán. Sede hegemónica de la Liga de Mayapán junto a Chichén Itzá y Uxmal, dominada por el linaje Cocom hasta la rebelión de los Tutul Xiú en 1441.'
      },
      {
        name: 'Chichén Itzá',
        lat: 20.6843,
        lng: -88.5678,
        period: 'Clásico Terminal / Posclásico (800 - 1250)',
        region: 'Yucatán',
        tags: ['Liga de Mayapán', 'Posclásico', 'Observatorio Astronómico', 'Cenote Sagrado', 'Kukulkán'],
        description:
          'Metrópoli sagrada y astronómica del norte de Yucatán. Miembro fundacional de la Liga de Mayapán; alberga El Caracol (observatorio de Venus) y el Templo de Kukulkán.'
      },
      {
        name: 'Uxmal',
        lat: 20.3594,
        lng: -89.7714,
        period: 'Clásico Terminal / Posclásico Temprano (850 - 1150)',
        region: 'Puuc / Yucatán',
        tags: ['Liga de Mayapán', 'Posclásico', 'Arquitectura Puuc', 'Tutul Xiú', 'Astronomía'],
        description:
          'Capital de la región Puuc fundada por el linaje Tutul Xiú. Integrante de la triple alianza de la Liga de Mayapán; célebre por la Pirámide del Adivino y el Palacio del Gobernador alineado con Venus.'
      },
      {
        name: 'Tulum (Zamá)',
        lat: 20.2149,
        lng: -87.4289,
        period: 'Posclásico Tardío (1200 - 1520)',
        region: 'Costa Oriental / Quintana Roo',
        tags: ['Posclásico', 'Ruta Comercial', 'Puerto Marítimo', 'Liga de Mayapán'],
        description:
          'Ciudad amurallada y puerto mercantil del Posclásico vinculada comercialmente con Mayapán; punto clave del comercio marítimo de obsidiana, jade y cacao.'
      },
      {
        name: 'Izamal',
        lat: 20.9333,
        lng: -89.0167,
        period: 'Clásico / Posclásico (600 - 1440)',
        region: 'Yucatán',
        tags: ['Liga de Mayapán', 'Posclásico', 'Santuario Solar', 'Kinich Kakmó', 'Sacbé'],
        description:
          'Centro de peregrinación consagrado a Itzamná y Kinich Kakmó en el norte de Yucatán, articulado con las redes viales (sacbeob) hacia Chichén Itzá y Mayapán.'
      },
      {
        name: 'Cobá',
        lat: 20.4947,
        lng: -87.7361,
        period: 'Clásico Tardío / Posclásico (600 - 1200)',
        region: 'Quintana Roo',
        tags: ['Clásico Tardío', 'Posclásico', 'Sacbé', 'Ruta Comercial'],
        description:
          'Potencia nodal del oriente de la península conectada mediante el gran sacbé de 100 km con Yaxuná (esfera de Chichén Itzá).'
      },
      {
        name: 'Dzibilchaltún',
        lat: 21.0911,
        lng: -89.5969,
        period: 'Clásico / Posclásico (500 - 1450)',
        region: 'Yucatán',
        tags: ['Posclásico', 'Observatorio Astronómico', 'Equinoccio', 'Yucatán'],
        description:
          'Ciudad longeva del norte de Yucatán célebre por el Templo de las Siete Muñecas, marcador solar equinoccial que permaneció activo durante el Posclásico.'
      },
      {
        name: 'Tikal (Mutul)',
        lat: 17.222,
        lng: -89.6237,
        period: 'Clásico (200 - 900)',
        region: 'Petén / Guatemala',
        tags: ['Clásico Tardío', 'Petén', 'Superpotencia Clásica', 'Guerra de las Estrellas'],
        description:
          'Superpotencia del período Clásico en el Petén; encabezó una red hegemónica en rivalidad directa con la dinastía Kaanu’l de Calakmul.'
      },
      {
        name: "Calakmul (Kaanu'l)",
        lat: 18.1053,
        lng: -89.8108,
        period: 'Clásico (300 - 900)',
        region: 'Campeche / Petén',
        tags: ['Clásico Tardío', 'Reino de la Serpiente', 'Petén', 'Guerra de las Estrellas'],
        description:
          'Sede imperial del Reino de la Serpiente (Kaanu’l); tejió una red diplomática y militar con Caracol, Dos Pilas y Piedras Negras para cercar a Tikal.'
      },
      {
        name: "Palenque (Lakamha')",
        lat: 17.4838,
        lng: -92.046,
        period: 'Clásico Tardío (600 - 800)',
        region: 'Chiapas',
        tags: ['Clásico Tardío', 'Dinastía Pakal', 'Epigrafía', 'Arquitectura Clásica'],
        description:
          'Capital occidental del período Clásico bajo K’inich Janaab’ Pakal; aliada de Tikal y blanco de incursiones de Calakmul y Toniná.'
      },
      {
        name: 'Yaxchilán',
        lat: 16.8997,
        lng: -90.9639,
        period: 'Clásico Tardío (600 - 810)',
        region: 'Cuenca del Usumacinta',
        tags: ['Clásico Tardío', 'Usumacinta', 'Dinteles Epigráficos', 'Guerra Fluvial'],
        description:
          'Señorío estratégico sobre el río Usumacinta en tensión militar y diplomática con Piedras Negras y Bonampak.'
      },
      {
        name: "Piedras Negras (Yo'ki'b)",
        lat: 17.1667,
        lng: -91.2625,
        period: 'Clásico Tardío (600 - 810)',
        region: 'Cuenca del Usumacinta',
        tags: ['Clásico Tardío', 'Usumacinta', 'Alianza Calakmul'],
        description:
          'Metrópoli ribereña del Usumacinta, aliada estratégica de Calakmul frente a Yaxchilán y Palenque.'
      },
      {
        name: 'Caracol',
        lat: 16.7639,
        lng: -89.1175,
        period: 'Clásico (500 - 850)',
        region: 'Belice / Montañas Mayas',
        tags: ['Clásico Tardío', 'Alianza Calakmul', 'Guerra de las Estrellas'],
        description:
          'Aliado militar clave de Calakmul que derrotó a Tikal en el año 562 d.C. mediante una guerra de conquista documentada en altares jeroglíficos.'
      },
      {
        name: 'Copán (Oxwitik)',
        lat: 14.84,
        lng: -89.1406,
        period: 'Clásico (426 - 820)',
        region: 'Honduras / Frontera Sur',
        tags: ['Clásico Tardío', 'Astronomía', 'Escalinata Jeroglífica', 'Alianza Tikal'],
        description:
          'Centro científico y astronómico del extremo sur maya, fundado por K’inich Yax K’uk’ Mo’ bajo el auspicio de la esfera de Tikal.'
      }
    ]
  },
  {
    id: 'bodega-pleiades-helenistico',
    title: '🏛️ Pleiades / ToposText · Escuelas, Bibliotecas y Oráculos del Mediterráneo Antiguo',
    source_type: 'csv',
    description:
      'Selección curada de centros filosóficos, bibliotecas reales y santuarios oraculares del mundo griego, helenístico y romano tardío.',
    total_points: 8,
    bbox_json: '{"minLat":29.1,"maxLat":39.9,"minLng":21.6,"maxLng":31.3}',
    sample_tags_json: '["Neoplatonismo","Hermetismo","Biblioteca","Oráculo","Academia","Período Helenístico"]',
    points: [
      {
        name: 'Museion y Biblioteca de Alejandría',
        lat: 31.2089,
        lng: 29.9092,
        period: '300 a.C. - 415 d.C.',
        region: 'Egipto',
        tags: ['Período Helenístico', 'Neoplatonismo', 'Hermetismo', 'Biblioteca', 'Matemática'],
        description:
          'Centro supremo de filología, astronomía, geometría y síntesis greco-egipcia donde enseñaron Euclides, Eratóstenes, Tolomeo e Hipatia.'
      },
      {
        name: 'Serapeum de Alejandría',
        lat: 31.1825,
        lng: 29.8964,
        period: '246 a.C. - 391 d.C.',
        region: 'Egipto',
        tags: ['Período Helenístico', 'Neoplatonismo', 'Hermetismo', 'Santuario'],
        description:
          'Templo monumental y biblioteca filial en Alejandría donde Jámblico y los filósofos teúrgicos defendieron la sabiduría hermética hasta el año 391.'
      },
      {
        name: 'Academia de Atenas',
        lat: 37.9922,
        lng: 23.7081,
        period: '387 a.C. - 529 d.C.',
        region: 'Ática / Grecia',
        tags: ['Neoplatonismo', 'Academia', 'Filosofía Griega', 'Matemática'],
        description:
          'Escuela fundada por Platón y refundada en clave neoplatónica por Plutarco de Atenas, Siriano, Proclo y Damascio.'
      },
      {
        name: 'Biblioteca de Pérgamo',
        lat: 39.1322,
        lng: 27.1842,
        period: '220 a.C. - 40 a.C.',
        region: 'Asia Menor',
        tags: ['Período Helenístico', 'Biblioteca', 'Estoicismo'],
        description:
          'Rival intelectual de la Biblioteca de Alejandría bajo la dinastía Atálida; cuna de la escuela gramatical de Crates de Malos.'
      },
      {
        name: 'Santuario y Oráculo de Delfos',
        lat: 38.4824,
        lng: 22.501,
        period: '700 a.C. - 393 d.C.',
        region: 'Fócida / Grecia',
        tags: ['Oráculo', 'Filosofía Griega', 'Plutarco'],
        description:
          'Ombligo sagrado de la Hélade donde Plutarco de Queronea ejerció como sacerdote de Apolo redactando sus diálogos pitagóricos y délficos.'
      },
      {
        name: 'Escuela de Rodas',
        lat: 36.4444,
        lng: 28.2222,
        period: '200 a.C. - 50 a.C.',
        region: 'Dodecaneso',
        tags: ['Período Helenístico', 'Estoicismo', 'Astronomía'],
        description: 'Centro astronómico y filosófico donde trabajaron Hiparco de Nicea y Posidonio de Apamea.'
      },
      {
        name: 'Oráculo de Amón en Siwa',
        lat: 29.2053,
        lng: 25.5439,
        period: '600 a.C. - 300 d.C.',
        region: 'Desierto Líbico / Egipto',
        tags: ['Oráculo', 'Período Helenístico', 'Hermetismo'],
        description:
          'Santuario oracular del oasis de Siwa visitado por Alejandro Magno para legitimar su filiación solar con Amón-Zeus.'
      },
      {
        name: 'Escuela de Apamea',
        lat: 35.4181,
        lng: 36.3989,
        period: '150 - 360 d.C.',
        region: 'Siria',
        tags: ['Neoplatonismo', 'Hermetismo', 'Pitagorismo'],
        description:
          'Foco del neopitagorismo y neoplatonismo sirio presidido por Numenio de Apamea y Jámblico de Calcis.'
      }
    ]
  }
];

export async function ensureBodegaTable(db) {
  if (!db) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS bento_datasets_bodega (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        source_type TEXT NOT NULL DEFAULT 'kmz',
        description TEXT,
        total_points INTEGER DEFAULT 0,
        bbox_json TEXT DEFAULT '{}',
        sample_tags_json TEXT DEFAULT '[]',
        r2_key TEXT,
        inline_points_json TEXT DEFAULT '[]',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`
    )
    .run();
}

export async function saveDatasetToBodega(db, r2, payload) {
  const id =
    payload.id ||
    `bodega-${(payload.title || 'dataset')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 36)}-${Date.now().toString(36).slice(-4)}`;
  const title = (payload.title || 'Dataset Geohistórico').trim();
  const sourceType = payload.source_type || 'kmz';
  const points = Array.isArray(payload.points) ? payload.points : [];
  const description = payload.description || `Dataset limpio con ${points.length} puntos georreferenciados.`;
  const r2Key = `bodega-datasets/${id}.json`;

  // 1. Guardar copia maestra completa en Cloudflare R2 (soporta incluso 35.000 puntos sin límite de fila SQLite)
  if (r2) {
    try {
      await r2.put(r2Key, JSON.stringify({ id, title, sourceType, points }), {
        httpMetadata: { contentType: 'application/json' }
      });
    } catch {}
  }

  // 2. Guardar catálogo + hasta 1.200 puntos inline en D1 para lectura instantánea (<2ms)
  const inlineSlice = points.slice(0, 1200);
  const sampleTags = Array.isArray(payload.sample_tags)
    ? payload.sample_tags
    : Array.from(new Set(points.flatMap((p) => p.tags || []))).slice(0, 12);

  if (db) {
    await ensureBodegaTable(db);
    await db
      .prepare(
        `INSERT INTO bento_datasets_bodega (
          id, title, source_type, description, total_points, bbox_json, sample_tags_json, r2_key, inline_points_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          description = excluded.description,
          total_points = excluded.total_points,
          sample_tags_json = excluded.sample_tags_json,
          inline_points_json = excluded.inline_points_json`
      )
      .bind(
        id,
        title,
        sourceType,
        description,
        points.length,
        JSON.stringify(payload.bbox || {}),
        JSON.stringify(sampleTags),
        r2Key,
        JSON.stringify(inlineSlice)
      )
      .run();
  }

  return {
    id,
    title,
    source_type: sourceType,
    total_points: points.length,
    sample_tags: sampleTags
  };
}

export async function loadPointsFromBodega(db, r2, bodegaId) {
  // 1. Buscar en D1
  if (db) {
    await ensureBodegaTable(db);
    const row = await db
      .prepare('SELECT * FROM bento_datasets_bodega WHERE id = ?')
      .bind(bodegaId)
      .first();

    if (row) {
      // Si el dataset supera los 1.200 puntos y está en R2, leer versión completa de R2
      if (row.total_points > 1200 && r2 && row.r2_key) {
        try {
          const obj = await r2.get(row.r2_key);
          if (obj) {
            const parsed = await obj.json();
            if (Array.isArray(parsed?.points)) {
              return { meta: row, points: parsed.points };
            }
          }
        } catch {}
      }
      try {
        const pts = JSON.parse(row.inline_points_json || '[]');
        if (pts.length > 0) return { meta: row, points: pts };
      } catch {}
    }
  }

  // 2. Fallback a semillas pre-cargadas
  const seed = SEED_BODEGA_ITEMS.find((s) => s.id === bodegaId);
  if (seed) {
    return { meta: seed, points: seed.points };
  }
  return null;
}

export async function handleBodegaRoom(request, env, jsonHeaders) {
  const db = env.DB_BENTO_GRAPH;
  const r2 = env.R2_BENTO_MEDIA;

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const singleId = url.searchParams.get('id');

    if (singleId) {
      const loaded = await loadPointsFromBodega(db, r2, singleId);
      if (!loaded) {
        return new Response(JSON.stringify({ ok: false, error: 'Dataset no encontrado en Bodega' }), {
          status: 404,
          headers: jsonHeaders
        });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          dataset: loaded.meta,
          points: loaded.points
        }),
        { status: 200, headers: jsonHeaders }
      );
    }

    let datasets = [];
    if (db) {
      await ensureBodegaTable(db);
      const res = await db
        .prepare(
          'SELECT id, title, source_type, description, total_points, bbox_json, sample_tags_json, created_at FROM bento_datasets_bodega ORDER BY created_at DESC'
        )
        .all();
      datasets = res.results || [];
    }

    if (datasets.length === 0) {
      datasets = SEED_BODEGA_ITEMS.map(({ points, ...meta }) => meta);
    }

    return new Response(JSON.stringify({ ok: true, datasets }), {
      status: 200,
      headers: jsonHeaders
    });
  }

  if (request.method === 'POST') {
    const body = await request.json();
    const saved = await saveDatasetToBodega(db, r2, body);
    return new Response(JSON.stringify({ ok: true, saved }), {
      status: 200,
      headers: jsonHeaders
    });
  }

  return new Response(JSON.stringify({ ok: false, error: 'Método no soportado' }), {
    status: 405,
    headers: jsonHeaders
  });
}

