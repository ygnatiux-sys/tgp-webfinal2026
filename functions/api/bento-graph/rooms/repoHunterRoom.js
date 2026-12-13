/**
 * functions/api/bento-graph/rooms/repoHunterRoom.js
 * ROOM 2 AISLADO: Cazador de Repositorios Externos (GitHub, HuggingFace, Pleiades/ToposText/MayaGIS)
 *                 + Consultas Wikidata SPARQL en Vivo con Georreferenciación 1:1 (P625 + P18)
 */

import { TGP_WIKI_USER_AGENT, ensureOptimizedWikiUrl } from './mediaDelegator.js';

const ACADEMIC_CATALOGS = [
  {
    id: 'cat-mayagis',
    title: 'MayaGIS · Electronic Cultural Atlas Initiative (ECAI)',
    provider: 'Academic Gazetteer / Bodega TGP',
    stars: 420,
    format: 'KMZ / KML / GeoJSON',
    url: 'https://www.ecai.org/',
    bodega_id: 'bodega-mayagis-mesoamerica',
    description:
      'Catálogo arqueológico de ciudades-estado, observatorios y puertos mayas (Yucatán, Petén, Usumacinta, Copán). Pre-cargado en Bodega TGP.'
  },
  {
    id: 'cat-pleiades',
    title: 'Pleiades · Gazetteer of the Ancient World (NYU / ISAW)',
    provider: 'Pleiades / ToposText',
    stars: 980,
    format: 'CSV / GeoJSON / RDF',
    url: 'https://pleiades.stoa.org/downloads',
    bodega_id: 'bodega-pleiades-helenistico',
    description:
      'Más de 35.000 sitios verificados del Mediterráneo Antiguo, Grecia, Egipto Helenístico, Roma y Cercano Oriente con coordenadas precisas.'
  },
  {
    id: 'cat-topostext',
    title: 'ToposText · Aikaterini Laskaridis Foundation',
    provider: 'ToposText Gazetteer',
    stars: 610,
    format: 'KML / GeoJSON',
    url: 'https://topostext.org/the-places',
    bodega_id: 'bodega-pleiades-helenistico',
    description:
      '8.000 sitios antiguos vinculados directamente a fuentes primarias clásicas (Estrabón, Pausanias, Plutarco, Heródoto).'
  },
  {
    id: 'cat-darmc',
    title: 'DARMC · Digital Atlas of Roman and Medieval Civilizations (Harvard)',
    provider: 'Harvard University',
    stars: 750,
    format: 'GeoJSON / Shapefile / CSV',
    url: 'https://darmc.harvard.edu/',
    bodega_id: '',
    description:
      'Capas geohistóricas de rutas comerciales, cecas, monasterios, universidades y cortes medievales (incluyendo Sicilia y Toledo).'
  }
];

function parseWktPoint(wkt) {
  if (!wkt) return null;
  const m = String(wkt).match(/Point\(([-\d.]+)\s+([-\d.]+)\)/i);
  if (!m) return null;
  const lng = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function buildSparqlForQuery(query) {
  const qNorm = String(query || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // 1. Sitios arqueológicos Mayas (wd:Q1254673 = sitio maya / civilización maya wd:Q28567)
  if (qNorm.includes('maya') || qNorm.includes('mayapan') || qNorm.includes('yucatan') || qNorm.includes('peten')) {
    return {
      title: 'Wikidata SPARQL · Sitios Arqueológicos de la Civilización Maya',
      tags: ['Geopolítica Maya', 'Arqueología', 'Wikidata SPARQL'],
      region: 'Mesoamérica',
      period: 'Clásico y Posclásico Maya',
      sparql: `SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?img WHERE {
  { ?item wdt:P31/wdt:P279* wd:Q839954; wdt:P2596 wd:Q28567. }
  UNION
  { ?item wdt:P31 wd:Q1254673. }
  ?item wdt:P625 ?coord.
  OPTIONAL { ?item wdt:P18 ?img. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
} LIMIT 22`
    };
  }

  // 2. Templos griegos, oráculos y santuarios helenísticos
  if (
    qNorm.includes('templo') ||
    qNorm.includes('grieg') ||
    qNorm.includes('oraculo') ||
    qNorm.includes('helenist') ||
    qNorm.includes('santuario')
  ) {
    return {
      title: 'Wikidata SPARQL · Templos y Santuarios del Mundo Griego y Helenístico',
      tags: ['Filosofía Griega', 'Período Helenístico', 'Santuario'],
      region: 'Mediterráneo Antiguo',
      period: 'Antigüedad Clásica y Helenística',
      sparql: `SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?img WHERE {
  ?item wdt:P31/wdt:P279* wd:Q267596;
        wdt:P625 ?coord;
        wdt:P18 ?img.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
} LIMIT 20`
    };
  }

  // 3. Megalitos y observatorios prehistóricos en Europa
  if (qNorm.includes('megalit') || qNorm.includes('stonehenge') || qNorm.includes('dolmen') || qNorm.includes('crómlech')) {
    return {
      title: 'Wikidata SPARQL · Monumentos Megalíticos y Astronómicos de Europa',
      tags: ['Megalitismo', 'Astronomía Antigua', 'Arqueoastronomía'],
      region: 'Europa Atlántica y Mediterránea',
      period: 'Neolítico / Edad del Bronce',
      sparql: `SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?img WHERE {
  ?item wdt:P31 wd:Q164240;
        wdt:P625 ?coord;
        wdt:P18 ?img.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
} LIMIT 20`
    };
  }

  // 4. Universidades y escuelas medievales / renacentistas
  if (qNorm.includes('universidad') || qNorm.includes('medieval') || qNorm.includes('escolastic') || qNorm.includes('toledo')) {
    return {
      title: 'Wikidata SPARQL · Universidades y Centros Intelectuales Históricos',
      tags: ['Escolástica', 'República de las Letras', 'Universidad'],
      region: 'Europa',
      period: 'Edad Media y Renacimiento',
      sparql: `SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?img ?inception WHERE {
  ?item wdt:P31/wdt:P279* wd:Q3918;
        wdt:P571 ?inception;
        wdt:P625 ?coord;
        wdt:P18 ?img.
  FILTER(YEAR(?inception) < 1600)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
} ORDER BY ASC(?inception) LIMIT 20`
    };
  }

  // 5. Fallback general: sitios arqueológicos / patrimonio con coordenadas
  return {
    title: `Wikidata SPARQL · Sitios Históricos y Arqueológicos (${query})`,
    tags: ['Patrimonio Arqueológico', 'Wikidata SPARQL'],
    region: 'Global',
    period: 'Histórico',
    sparql: `SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?img WHERE {
  ?item wdt:P31 wd:Q839954;
        wdt:P625 ?coord;
        wdt:P18 ?img;
        wikibase:sitelinks ?links.
  FILTER(?links > 25)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
} ORDER BY DESC(?links) LIMIT 18`
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function handleRepoHunterRoom(request, env, jsonHeaders) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Usa POST en /rooms/repo-hunter' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  const body = await request.json();
  const query = (body.query || 'Ciudades Mayas').trim();
  const qLower = query.toLowerCase();

  // 1. Filtrar catálogos académicos curados relevantes
  const matchedCatalogs = ACADEMIC_CATALOGS.filter((c) => {
    if (qLower.includes('maya') || qLower.includes('mesoam') || qLower.includes('yucat')) {
      return c.id === 'cat-mayagis' || c.id === 'cat-pleiades';
    }
    return true;
  });

  // 2. Preparar consulta Wikidata SPARQL
  const sparqlConfig = buildSparqlForQuery(query);

  // 3. Ejecutar en paralelo: GitHub API + HuggingFace API + Wikidata SPARQL Endpoint
  const [githubRes, hfRes, wdSparqlRes] = await Promise.allSettled([
    fetchWithTimeout(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(
        `${query} (geojson OR kml OR csv OR gis OR archaeological)`
      )}&sort=stars&order=desc&per_page=5`,
      {
        headers: {
          'Accept': 'application/vnd.github+json',
          'User-Agent': TGP_WIKI_USER_AGENT
        }
      },
      3800
    ),
    fetchWithTimeout(
      `https://huggingface.co/api/datasets?search=${encodeURIComponent(query)}&limit=4`,
      {
        headers: {
          'Accept': 'application/json',
          'User-Agent': TGP_WIKI_USER_AGENT
        }
      },
      3500
    ),
    fetchWithTimeout(
      `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparqlConfig.sparql)}`,
      {
        headers: {
          'Accept': 'application/sparql-results+json',
          'User-Agent': TGP_WIKI_USER_AGENT
        }
      },
      4800
    )
  ]);

  // Procesar GitHub
  let githubRepos = [];
  if (githubRes.status === 'fulfilled' && githubRes.value.ok) {
    try {
      const ghData = await githubRes.value.json();
      githubRepos = (ghData.items || []).slice(0, 5).map((r) => ({
        id: `gh-${r.id}`,
        name: r.full_name,
        description: r.description || 'Repositorio geoespacial / histórico en GitHub.',
        stars: r.stargazers_count || 0,
        url: r.html_url,
        language: r.language || 'GeoJSON / CSV'
      }));
    } catch {}
  }

  // Procesar HuggingFace
  let hfDatasets = [];
  if (hfRes.status === 'fulfilled' && hfRes.value.ok) {
    try {
      const hfData = await hfRes.value.json();
      if (Array.isArray(hfData)) {
        hfDatasets = hfData.slice(0, 4).map((d) => ({
          id: d.id,
          name: d.id,
          downloads: d.downloads || 0,
          likes: d.likes || 0,
          url: `https://huggingface.co/datasets/${d.id}`
        }));
      }
    } catch {}
  }

  // Procesar Wikidata SPARQL en vivo
  const sparqlPoints = [];
  const seenNames = new Set();
  if (wdSparqlRes.status === 'fulfilled' && wdSparqlRes.value.ok) {
    try {
      const wdData = await wdSparqlRes.value.json();
      const bindings = wdData?.results?.bindings || [];
      for (const b of bindings) {
        const label = b.itemLabel?.value || '';
        if (!label || /^Q\d+$/.test(label)) continue;
        const normKey = label.toLowerCase();
        if (seenNames.has(normKey)) continue;

        const coord = parseWktPoint(b.coord?.value);
        if (!coord) continue;
        seenNames.add(normKey);

        const rawImg = b.img?.value || '';
        sparqlPoints.push({
          name: label,
          lat: Number(coord.lat.toFixed(5)),
          lng: Number(coord.lng.toFixed(5)),
          period: sparqlConfig.period,
          region: sparqlConfig.region,
          tags: sparqlConfig.tags,
          description:
            b.itemDescription?.value ||
            `Sitio verificado en Wikidata (${coord.lat.toFixed(3)}, ${coord.lng.toFixed(3)}).`,
          image_url: rawImg ? ensureOptimizedWikiUrl(rawImg, 600) : ''
        });
      }
    } catch {}
  }

  return new Response(
    JSON.stringify({
      ok: true,
      query,
      academicCatalogs: matchedCatalogs,
      githubRepos,
      hfDatasets,
      sparqlPreview: {
        title: sparqlConfig.title,
        count: sparqlPoints.length,
        sparqlQuery: sparqlConfig.sparql,
        points: sparqlPoints
      }
    }),
    { status: 200, headers: jsonHeaders }
  );
}

