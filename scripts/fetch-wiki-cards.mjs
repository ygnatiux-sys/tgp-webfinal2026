// scripts/fetch-wiki-cards.mjs
// Consulta la Wikipedia REST Summary API (es.wikipedia.org) para los hitos del Mapa #8 y Mapa #9
// y guarda el caché estático en src/data/atlas/mapa-08-cards.json (0 llamadas en vivo al abrir la web).

import fs from 'node:fs/promises';
import path from 'node:path';

const NODES_SPEC = [
  {
    id: 'constantinopla-1453',
    wikiTitle: 'Caída_de_Constantinopla',
    fallbackTitle: 'Caída de Constantinopla (1453)',
    year: 1453,
    track: 'europa',
    phase: 'causa',
    block: 'Bloqueo Mediterráneo y Ruta Oriental',
    perspectives: ['otomano', 'portugal', 'castilla'],
    coords: [28.9784, 41.0082],
    portName: 'Constantinopla'
  },
  {
    id: 'escuela-sagres',
    wikiTitle: 'Enrique_el_Navegante',
    fallbackTitle: 'Impulso Náutico Portugués (Sagres)',
    year: 1460,
    track: 'europa',
    phase: 'causa',
    block: 'Bloqueo Mediterráneo y Ruta Oriental',
    perspectives: ['portugal'],
    coords: [-8.9403, 37.0086],
    portName: 'Lisboa / Sagres'
  },
  {
    id: 'carabela-astrolabio',
    wikiTitle: 'Carabela',
    fallbackTitle: 'Innovación Naval: Carabela y Astrolabio',
    year: 1475,
    track: 'europa',
    phase: 'causa',
    block: 'Innovación Técnica y Financiamiento',
    perspectives: ['portugal', 'castilla'],
    coords: [-9.1393, 38.7223],
    portName: 'Lisboa'
  },
  {
    id: 'cabo-buena-esperanza',
    wikiTitle: 'Bartolomé_Díaz',
    fallbackTitle: 'Cabo de Buena Esperanza (1488)',
    year: 1488,
    track: 'europa',
    phase: 'causa',
    block: 'Bloqueo Mediterráneo y Ruta Oriental',
    perspectives: ['portugal'],
    coords: [18.474, -34.3568],
    portName: 'Cabo de Buena Esperanza'
  },
  {
    id: 'capitulaciones-santa-fe',
    wikiTitle: 'Capitulaciones_de_Santa_Fe',
    fallbackTitle: 'Capitulaciones de Santa Fe (1492)',
    year: 1492,
    track: 'europa',
    phase: 'causa',
    block: 'Innovación Técnica y Financiamiento',
    perspectives: ['castilla'],
    coords: [-5.9845, 37.3891],
    portName: 'Sevilla / Santa Fe'
  },
  {
    id: 'imperio-mexica',
    wikiTitle: 'Imperio_mexica',
    fallbackTitle: 'Triple Alianza / Imperio Mexica',
    year: 1428,
    track: 'america',
    phase: 'causa',
    block: 'Estados y Redes de América',
    perspectives: ['america'],
    coords: [-99.1332, 19.4326],
    portName: 'Tenochtitlán'
  },
  {
    id: 'imperio-incaico',
    wikiTitle: 'Imperio_incaico',
    fallbackTitle: 'Tahuantinsuyo / Imperio Incaico',
    year: 1438,
    track: 'america',
    phase: 'causa',
    block: 'Estados y Redes de América',
    perspectives: ['america'],
    coords: [-71.9675, -13.5319],
    portName: 'Cusco'
  },
  {
    id: 'caribe-taino',
    wikiTitle: 'Taíno',
    fallbackTitle: 'Cacicazgos Taínos del Caribe',
    year: 1450,
    track: 'america',
    phase: 'causa',
    block: 'Estados y Redes de América',
    perspectives: ['america'],
    coords: [-69.9312, 18.4861],
    portName: 'La Española'
  },
  {
    id: 'viaje-colon-1492',
    wikiTitle: 'Cristóbal_Colón',
    fallbackTitle: 'Expedición Colombina y Contacto Atlánt. (1492)',
    year: 1492,
    track: 'atlantico',
    phase: 'hito',
    block: 'Convergencia Atlántica (1492–1520)',
    perspectives: ['castilla', 'america'],
    coords: [-69.9312, 18.4861],
    portName: 'La Española',
    hingeToGrafo: {
      label: 'Ver genealogía cartográfica en Grafo',
      url: 'https://grafo.thegreatpuzzleproject.com/sala/civilizaciones-y-territorios'
    }
  },
  {
    id: 'tratado-tordesillas-1494',
    wikiTitle: 'Tratado_de_Tordesillas',
    fallbackTitle: 'Tratado de Tordesillas (1494)',
    year: 1494,
    track: 'atlantico',
    phase: 'hito',
    block: 'Convergencia Atlántica (1492–1520)',
    perspectives: ['castilla', 'portugal', 'rivales'],
    coords: [-4.9999, 41.5009],
    portName: 'Tordesillas',
    hingeToMap9: 'Mapa #9 · Reparto imperial y disputas atlánticas',
    hingeToGrafo: {
      label: 'Ver Utopías y Hermetismo en Grafo',
      url: 'https://grafo.thegreatpuzzleproject.com/sala/transmision-y-hermetismo'
    }
  },
  {
    id: 'vasco-da-gama-1498',
    wikiTitle: 'Vasco_da_Gama',
    fallbackTitle: 'Vasco da Gama llega a Calicut (1498)',
    year: 1498,
    track: 'europa',
    phase: 'hito',
    block: 'Convergencia Atlántica (1492–1520)',
    perspectives: ['portugal', 'otomano'],
    coords: [75.7804, 11.2588],
    portName: 'Calicut (India)'
  },
  {
    id: 'magallanes-elcano-1519',
    wikiTitle: 'Expedición_de_Magallanes-Elcano',
    fallbackTitle: 'Primera Circunnavegación (1519–1522)',
    year: 1519,
    track: 'atlantico',
    phase: 'hito',
    block: 'Convergencia Atlántica (1492–1520)',
    perspectives: ['castilla', 'portugal'],
    coords: [-6.0, 36.78],
    portName: 'Sanlúcar / Estrecho'
  },
  {
    id: 'casa-contratacion-1503',
    wikiTitle: 'Casa_de_la_Contratación_de_Indias',
    fallbackTitle: 'Casa de Contratación de Sevilla (1503)',
    year: 1503,
    track: 'atlantico',
    phase: 'consecuencia',
    block: 'Orden Colonial y Atlántico (s. XVI)',
    perspectives: ['castilla'],
    coords: [-5.9845, 37.3891],
    portName: 'Sevilla'
  },
  {
    id: 'potosi-1545',
    wikiTitle: 'Cerro_Rico',
    fallbackTitle: 'Plata de Potosí y Circuito Mundial (1545)',
    year: 1545,
    track: 'america',
    phase: 'consecuencia',
    block: 'Orden Colonial y Atlántico (s. XVI)',
    perspectives: ['castilla', 'america', 'rivales'],
    coords: [-65.7531, -19.5836],
    portName: 'Potosí',
    hingeToMap9: 'Mapa #9 · Economía-mundo y minería andina'
  },
  {
    id: 'flota-indias-1561',
    wikiTitle: 'Flota_de_Indias',
    fallbackTitle: 'Sistema de Flotas y Galeones (1561)',
    year: 1561,
    track: 'atlantico',
    phase: 'consecuencia',
    block: 'Orden Colonial y Atlántico (s. XVI)',
    perspectives: ['castilla', 'rivales'],
    coords: [-75.5144, 10.391],
    portName: 'Cartagena / Veracruz'
  },
  {
    id: 'corsarios-caribe',
    wikiTitle: 'Corsario',
    fallbackTitle: 'Corsarios y Potencias Rivales en el Caribe (s. XVI)',
    year: 1568,
    track: 'atlantico',
    phase: 'consecuencia',
    block: 'Orden Colonial y Atlántico (s. XVI)',
    perspectives: ['rivales', 'castilla'],
    coords: [-76.8, 17.97],
    portName: 'Mar Caribe'
  }
];

const EDGES_SPEC = [
  { source: 'constantinopla-1453', target: 'escuela-sagres', label: 'encarece especias', perspectives: ['otomano', 'portugal'] },
  { source: 'constantinopla-1453', target: 'capitulaciones-santa-fe', label: 'impulsa ruta oeste', perspectives: ['otomano', 'castilla'] },
  { source: 'escuela-sagres', target: 'carabela-astrolabio', label: 'sistematiza', perspectives: ['portugal'] },
  { source: 'carabela-astrolabio', target: 'cabo-buena-esperanza', label: 'posibilita', perspectives: ['portugal'] },
  { source: 'cabo-buena-esperanza', target: 'vasco-da-gama-1498', label: 'abre paso a', perspectives: ['portugal', 'otomano'] },
  { source: 'carabela-astrolabio', target: 'viaje-colon-1492', label: 'habilita cruce', perspectives: ['castilla'] },
  { source: 'capitulaciones-santa-fe', target: 'viaje-colon-1492', label: 'financia', perspectives: ['castilla'] },
  { source: 'caribe-taino', target: 'viaje-colon-1492', label: 'primer contacto', perspectives: ['america', 'castilla'] },
  { source: 'imperio-mexica', target: 'viaje-colon-1492', label: 'red mesoamericana', perspectives: ['america'] },
  { source: 'imperio-incaico', target: 'potosi-1545', label: 'mit’a y red andina', perspectives: ['america', 'castilla'] },
  { source: 'viaje-colon-1492', target: 'tratado-tordesillas-1494', label: 'provoca reparto', perspectives: ['castilla', 'portugal', 'rivales'] },
  { source: 'tratado-tordesillas-1494', target: 'magallanes-elcano-1519', label: 'disputa Molucas', perspectives: ['castilla', 'portugal'] },
  { source: 'viaje-colon-1492', target: 'casa-contratacion-1503', label: 'origina monopolio', perspectives: ['castilla'] },
  { source: 'casa-contratacion-1503', target: 'flota-indias-1561', label: 'regula convoyes', perspectives: ['castilla'] },
  { source: 'potosi-1545', target: 'flota-indias-1561', label: 'abastece plata', perspectives: ['castilla', 'america', 'rivales'] },
  { source: 'tratado-tordesillas-1494', target: 'corsarios-caribe', label: 'excluye rivales', perspectives: ['rivales'] },
  { source: 'flota-indias-1561', target: 'corsarios-caribe', label: 'atrae asaltos s. XVI', perspectives: ['rivales', 'castilla'] }
];

async function fetchSummary(wikiTitle) {
  const url = `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'TGP-Atlas-Curator/1.0 (https://thegreatpuzzleproject.com; contacto@thegreatpuzzleproject.com)'
      }
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: data.title || null,
      summary: data.extract || '',
      thumbnail: data.thumbnail?.source || null,
      wikiUrl: data.content_urls?.desktop?.page || `https://es.wikipedia.org/wiki/${encodeURIComponent(wikiTitle)}`
    };
  } catch {
    return null;
  }
}

async function main() {
  const outNodes = [];
  for (const spec of NODES_SPEC) {
    const wiki = await fetchSummary(spec.wikiTitle);
    outNodes.push({
      id: spec.id,
      title: spec.fallbackTitle,
      wikiTitle: wiki?.title || spec.fallbackTitle,
      summary: wiki?.summary
        ? wiki.summary.slice(0, 320) + (wiki.summary.length > 320 ? '…' : '')
        : 'Resumen histórico en caché local de TGP Atlas.',
      thumbnail: wiki?.thumbnail || null,
      wikiUrl: wiki?.wikiUrl || `https://es.wikipedia.org/wiki/${spec.wikiTitle}`,
      year: spec.year,
      track: spec.track,
      phase: spec.phase,
      block: spec.block,
      perspectives: spec.perspectives,
      coords: spec.coords,
      portName: spec.portName,
      hingeToMap9: spec.hingeToMap9 || null,
      hingeToGrafo: spec.hingeToGrafo || null
    });
    await new Promise((r) => setTimeout(r, 120));
  }

  const outPath = path.resolve('src/data/atlas/mapa-08-cards.json');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(
    outPath,
    JSON.stringify(
      {
        id: 'mapa-08-expansion-ultramarina',
        titulo: 'Mapa #8: La expansión ultramarina (1453–1520) y transición al Orden Colonial (s. XVI)',
        generatedAt: new Date().toISOString(),
        sourceNote: 'Fichas cacheadas desde Wikipedia REST Summary API (es.wikipedia.org) para carga instantánea sin dependencia en vivo.',
        nodes: outNodes,
        edges: EDGES_SPEC
      },
      null,
      2
    ),
    'utf-8'
  );
  console.log(`OK: ${outNodes.length} nodos cacheados en ${outPath} (${outNodes.filter((n) => n.thumbnail).length} con miniatura)`);
}

main();
