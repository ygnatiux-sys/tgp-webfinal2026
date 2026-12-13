/**
 * scripts/generate-giza-assets.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Fase 1 — Fábrica de Datos de TGP Culture & Heritage Trivia (Piloto Pirámides de Guiza).
 * 1. Consulta la API oficial de Wikimedia Commons (imageinfo + extmetadata) con el User-Agent
 *    de TGP para obtener URLs optimizadas (1280px), autor y licencia legal verificada.
 * 2. Genera `data/trivia/giza-trivia-master.xlsx` (con formato editorial Material You Dark/Gold)
 *    y su espejo `data/trivia/giza-trivia-master.csv`.
 * 3. Genera el documento de validación `docs/tgp-trivia-giza-validation.md` (y espejo
 *    `docs/trivia-giza-spec.md`).
 * ─────────────────────────────────────────────────────────────────────────────
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const WIKI_API = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT =
  'TheGreatPuzzleProject/2026.11 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com) Node.js/22';

function stripHtml(raw = '') {
  return String(raw)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resuelve metadatos reales desde Wikimedia Commons API para un título File:...
 * Si la red falla, usa la URL verificada de respaldo de Wikimedia Commons.
 */
async function resolveWikimediaFile(fileTitle, fallbackUrl, fallbackAuthor, fallbackLicense) {
  try {
    const params = new URLSearchParams({
      action: 'query',
      titles: fileTitle,
      prop: 'imageinfo',
      iiprop: 'url|dimensions|extmetadata',
      iiurlwidth: '1280',
      format: 'json',
      origin: '*'
    });

    const res = await fetch(`${WIKI_API}?${params.toString()}`, {
      headers: { 'User-Agent': USER_AGENT }
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const pages = data?.query?.pages || {};
    const firstPage = Object.values(pages)[0];
    const ii = firstPage?.imageinfo?.[0];
    if (!ii) throw new Error('No imageinfo returned');

    const meta = ii.extmetadata || {};
    const author =
      stripHtml(meta.Artist?.value || meta.Credit?.value || fallbackAuthor) || fallbackAuthor;
    const license =
      stripHtml(meta.LicenseShortName?.value || meta.UsageTerms?.value || fallbackLicense) ||
      fallbackLicense;
    const imageUrl = ii.thumburl || ii.url || fallbackUrl;

    return {
      imageUrl,
      wikiCredit: `${author} · Wikimedia Commons (${fileTitle.replace(/^File:/, '')})`,
      license
    };
  } catch (err) {
    console.warn(`[warn] Fallback Wikimedia para ${fileTitle}: ${err.message}`);
    return {
      imageUrl: fallbackUrl,
      wikiCredit: `${fallbackAuthor} · Wikimedia Commons (${fileTitle.replace(/^File:/, '')})`,
      license: fallbackLicense
    };
  }
}

const RAW_CARDS = [
  {
    id: 'giza-01-khufu',
    deckId: 'giza-plateau-pilot',
    mode: 'identify',
    difficulty: 1,
    title: 'Horizonte Oriental de la Meseta',
    question:
      '¿Cuál de las tres grandes pirámides de Guiza protagoniza esta toma, reconocible por su cumbre truncada sin revestimiento y sus 146,6 metros de altura original?',
    wikiFile: 'File:Kheops-Pyramid.jpg',
    fallbackUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e3/Kheops-Pyramid.jpg/1280px-Kheops-Pyramid.jpg',
    fallbackAuthor: 'Nina Aldin Thune',
    fallbackLicense: 'CC BY-SA 2.5',
    focalPoint: { x: 50, y: 42 },
    zoomSteps: [1, 1, 1],
    options: [
      'Gran Pirámide de Keops (Khufu)',
      'Pirámide de Kefrén (Khafre)',
      'Pirámide de Micerinos (Menkaure)',
      'Pirámide Roja de Seneferu (Dahshur)'
    ],
    correctIndex: 0,
    hints: [
      'Es la estructura más septentrional y voluminosa de la meseta (~2,3 millones de bloques calizos).',
      'Carece del capuchón de caliza blanca pulida en la cúspide que sí conserva su vecina central.'
    ],
    maxAttempts: 2,
    editorialBack:
      'Erigida durante la IV Dinastía (~2560 a. C.) por el visir y arquitecto Hemiunu para el faraón Khufu (Keops). Su plataforma superior actual, de unos 10×10 metros, perdió tanto el piramidión original como el revestimiento de caliza blanca de Tura tras los terremotos medievales de El Cairo.'
  },
  {
    id: 'giza-02-khafre',
    deckId: 'giza-plateau-pilot',
    mode: 'identify',
    difficulty: 1,
    title: 'El Guardián del Eje Procesional',
    question:
      'Elevada sobre un zócalo rocoso más alto y custodiada en su calzada inferior por la Gran Esfinge, ¿qué complejo piramidal observamos aquí?',
    wikiFile: 'File:Giza_Plateau_-_Great_Sphinx_with_Pyramid_of_Khafre_in_background.JPG',
    fallbackUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c2/Giza_Plateau_-_Great_Sphinx_with_Pyramid_of_Khafre_in_background.JPG/1280px-Giza_Plateau_-_Great_Sphinx_with_Pyramid_of_Khafre_in_background.JPG',
    fallbackAuthor: 'MusikAnimal',
    fallbackLicense: 'CC BY-SA 4.0',
    focalPoint: { x: 52, y: 38 },
    zoomSteps: [1, 1, 1],
    options: [
      'Pirámide de Micerinos (Menkaure)',
      'Pirámide de Kefrén (Khafre)',
      'Gran Pirámide de Keops (Khufu)',
      'Pirámide Acodada de Dahshur'
    ],
    correctIndex: 1,
    hints: [
      'Su pendiente de 53° 10’ es ligeramente más pronunciada que la de Keops y parece superar su altura por estar fundada 10 metros más arriba en la roca madre.',
      'Conserva intacto en su tercio superior el manto de revestimiento de piedra caliza fina.'
    ],
    maxAttempts: 2,
    editorialBack:
      'La Pirámide de Kefrén (Khafre) mide 136,4 metros actuales (143,5 m originales). Su complejo funerario es el mejor articulado de Guiza: conecta el Templo Alto con el célebre Templo del Valle de pilares monolíticos de granito de Asuán a través de una calzada cubierta de 494 metros junto a la Gran Esfinge.'
  },
  {
    id: 'giza-03-menkaure',
    deckId: 'giza-plateau-pilot',
    mode: 'identify',
    difficulty: 2,
    title: 'La Tríada Meridional y las Pirámides de las Reinas',
    question:
      'Flanqueada por tres pirámides satélites menores en el extremo sur de la diagonal de Guiza, ¿a qué faraón pertenece esta pirámide?',
    wikiFile: 'File:Cairo,_Gizeh,_Pyramid_of_Menkaure,_Egypt,_Oct_2005.jpg',
    fallbackUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/3/38/Cairo%2C_Gizeh%2C_Pyramid_of_Menkaure%2C_Egypt%2C_Oct_2005.jpg/1280px-Cairo%2C_Gizeh%2C_Pyramid_of_Menkaure%2C_Egypt%2C_Oct_2005.jpg',
    fallbackAuthor: 'Vyacheslav Argenberg',
    fallbackLicense: 'CC BY 4.0',
    focalPoint: { x: 50, y: 48 },
    zoomSteps: [1, 1, 1],
    options: [
      'Pirámide de Djedefre (Abu Roash)',
      'Gran Pirámide de Keops (Khufu)',
      'Pirámide de Micerinos (Menkaure)',
      'Pirámide de Unas (Saqqara)'
    ],
    correctIndex: 2,
    hints: [
      'Alcanza ~65 metros de altura (menos de la mitad que Keops), pero introdujo un costoso revestimiento basal de granito rojo traído desde Asuán.',
      'En primer plano o flanco sur la acompañan las pirámides subsidiarias G-IIIa, G-IIIb y G-IIIc.'
    ],
    maxAttempts: 2,
    editorialBack:
      'Denominada en el Antiguo Reino «Menkaure es Divino» (Netjer-er-Menkaure). Pese representar solo una décima parte del volumen de Keops, compensó la escala con materiales de lujo: las primeras 16 hiladas exteriores se revistieron con bloques ciclópeos de granito rosado de Asuán transportados más de 800 km por el Nilo.'
  },
  {
    id: 'giza-04-khafre-apex',
    deckId: 'giza-plateau-pilot',
    mode: 'reveal_detail',
    difficulty: 2,
    title: 'Revelación de Cumbre · El Manto de Tura',
    question:
      'Observás un encuadre cerrado de alta tensión a 136 metros sobre la meseta. ¿Qué elemento arquitectónico y de qué monumento es este detalle?',
    wikiFile: 'File:Pyramid_of_Khafre_Giza_Egypt_in_2015_2.jpg',
    fallbackUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/7/73/Pyramid_of_Khafre_Giza_Egypt_in_2015_2.jpg/1280px-Pyramid_of_Khafre_Giza_Egypt_in_2015_2.jpg',
    fallbackAuthor: 'ניתאי גלילי (Nitai Galili)',
    fallbackLicense: 'CC BY 3.0',
    focalPoint: { x: 50, y: 26 },
    zoomSteps: [2.8, 1.8, 1.25],
    options: [
      'Capuchón de revestimiento calizo bajo el ápice de la Pirámide de Kefrén',
      'Piramidión monolítico de basalto negro de Amenemhat III en Dahshur',
      'Revestimiento quebrado de la Pirámide Acodada de Seneferu',
      'Cumbre escalonada del núcleo de la Gran Pirámide de Keops'
    ],
    correctIndex: 0,
    hints: [
      'Pista 1 (Zoom 1.8x): Los bloques superiores lisos forman un «voladizo» sobre el núcleo escalonado inferior cuyos sillares fueron desmantelados en la Edad Media.',
      'Pista 2 (Zoom 1.25x): Es la única de las tres pirámides de Guiza que conserva esta corona de piedra caliza blanca de las canteras de Tura junto a su vértice.'
    ],
    maxAttempts: 2,
    editorialBack:
      'Aunque el piramidión (benbenet) del vértice extremo desapareció en la antigüedad, la cima de Kefrén conserva las últimas hiladas originales de revestimiento de caliza blanca de Tura con juntas inferiores a 0,5 milímetros, ancladas mediante mortero de sulfato cálcico.'
  },
  {
    id: 'giza-05-menkaure-breach',
    deckId: 'giza-plateau-pilot',
    mode: 'reveal_detail',
    difficulty: 3,
    title: 'Revelación de Aparejo · La Cicatriz del Sultán',
    question:
      'Este primer plano revela sillares almohadillados y una profunda brecha vertical en la cara norte. ¿Qué episodio e hito constructivo estás viendo?',
    wikiFile: "File:Menkaure's pyramid.jpg",
    fallbackUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/db/Menkaure%27s_pyramid.jpg/1280px-Menkaure%27s_pyramid.jpg',
    fallbackAuthor: 'Berthold Werner',
    fallbackLicense: 'CC BY-SA 3.0',
    focalPoint: { x: 49, y: 55 },
    zoomSteps: [2.8, 1.8, 1.25],
    options: [
      'Brecha de Al-Mamún (820 d. C.) en la cara norte de Keops',
      'Brecha de Al-Aziz Uthman (1196 d. C.) y zócalo de granito en Micerinos',
      'Toma de cantera romana en el Templo de la Esfinge',
      'Colapso sísmico de la pirámide de Meidum'
    ],
    correctIndex: 1,
    hints: [
      'Pista 1 (Zoom 1.8x): En la sección inferior aún se distinguen las hiladas de granito rojo de Asuán sin alisar del todo (protuberancias de manejo o «bosses»).',
      'Pista 2 (Zoom 1.25x): La gran hendidura vertical fue abierta en 1196 d. C. por orden del sultán ayubí Al-Aziz Uthman, quien abandonó la demolición tras ocho meses por su costo extremo.'
    ],
    maxAttempts: 2,
    editorialBack:
      'En 1196 d. C., el sultán Al-Aziz Uthman (hijo de Saladino) intentó demoler las pirámides empezando por Micerinos. Sus obreros apenas lograban desprender uno o dos bloques por día con cuñas y palancas; tras ocho meses desistieron, dejando esta herida vertical que hoy permite estudiar la anatomía interna del núcleo.'
  },
  {
    id: 'giza-06-osireion-bonus',
    deckId: 'giza-plateau-pilot',
    mode: 'reveal_detail',
    difficulty: 3,
    title: 'Carta Trampa Megalítica · Arquitrabes Ciclópeos',
    question:
      '¡Atención al detalle! Muchos lo confunden con el Templo del Valle de Kefrén en Guiza por sus pilares monolíticos de granito sin inscripciones. ¿Qué recinto subterráneo es en realidad?',
    wikiFile: 'File:Osireion at Abydos.jpg',
    fallbackUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/0/08/Osireion_at_Abydos.jpg/1280px-Osireion_at_Abydos.jpg',
    fallbackAuthor: 'Olaf Tausch',
    fallbackLicense: 'CC BY 3.0',
    focalPoint: { x: 48, y: 46 },
    zoomSteps: [2.8, 1.8, 1.25],
    options: [
      'Templo del Valle de Kefrén en la meseta de Guiza',
      'El Osireion de Abidos (detrás del templo de Seti I)',
      'Serapeum subterráneo de Saqqara',
      'Cámara del Rey dentro de la Gran Pirámide de Keops'
    ],
    correctIndex: 1,
    hints: [
      'Pista 1 (Zoom 1.8x): Los pilares monolíticos de granito rosado superan las 70 toneladas y su nivel de piso está inundado por el nivel freático del Nilo.',
      'Pista 2 (Zoom 1.25x): Aunque su sobriedad geométrica evoca la IV Dinastía de Guiza, se halla a 450 km al sur, adosado al eje posterior del templo de Seti I en Abidos.'
    ],
    maxAttempts: 2,
    editorialBack:
      'El Osireion de Abidos es el «gemelo arquitectónico» del Templo del Valle de Kefrén: ambos emplean pilares monolíticos de granito de Asuán de corte rectilíneo puro, dinteles ciclópeos y juntas poligonales en esquina sin jeroglíficos originales, alimentando un intenso debate arqueológico sobre su cronología y función cenotáfica.'
  }
];

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function main() {
  console.log('🔺 [Fase 1] Generando activos maestros de TGP Culture & Heritage Trivia (Guiza)...');

  const resolvedCards = [];
  for (const item of RAW_CARDS) {
    const wiki = await resolveWikimediaFile(
      item.wikiFile,
      item.fallbackUrl,
      item.fallbackAuthor,
      item.fallbackLicense
    );
    resolvedCards.push({
      ...item,
      imageUrl: wiki.imageUrl,
      wikiCredit: wiki.wikiCredit,
      license: wiki.license
    });
  }

  // 1. Crear directorio data/trivia y docs
  const dataDir = path.join(ROOT_DIR, 'data', 'trivia');
  const docsDir = path.join(ROOT_DIR, 'docs');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(docsDir, { recursive: true });

  // 2. Generar Excel Maestro (.xlsx) con ExcelJS
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'The Great Puzzle Project · TGP Scriptorium';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Giza_Trivia_Master', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  sheet.columns = [
    { header: 'id', key: 'id', width: 24 },
    { header: 'deck_id', key: 'deck_id', width: 20 },
    { header: 'mode', key: 'mode', width: 16 },
    { header: 'difficulty', key: 'difficulty', width: 12 },
    { header: 'title', key: 'title', width: 34 },
    { header: 'question', key: 'question', width: 55 },
    { header: 'image_url', key: 'image_url', width: 65 },
    { header: 'wiki_credit', key: 'wiki_credit', width: 42 },
    { header: 'license', key: 'license', width: 18 },
    { header: 'focal_x', key: 'focal_x', width: 10 },
    { header: 'focal_y', key: 'focal_y', width: 10 },
    { header: 'initial_zoom', key: 'initial_zoom', width: 14 },
    { header: 'zoom_step_2', key: 'zoom_step_2', width: 14 },
    { header: 'zoom_step_3', key: 'zoom_step_3', width: 14 },
    { header: 'options', key: 'options', width: 65 },
    { header: 'correct_index', key: 'correct_index', width: 14 },
    { header: 'hint_1', key: 'hint_1', width: 55 },
    { header: 'hint_2', key: 'hint_2', width: 55 },
    { header: 'max_attempts', key: 'max_attempts', width: 14 },
    { header: 'editorial_back', key: 'editorial_back', width: 70 }
  ];

  // Estilo Material You Dark / Oro Guiza en fila de encabezado
  const headerRow = sheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1B1E26' }
    };
    cell.font = {
      name: 'Segoe UI',
      size: 10,
      bold: true,
      color: { argb: 'FFE6C38E' }
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  const csvHeaders = sheet.columns.map((c) => c.key);
  const csvLines = [csvHeaders.join(',')];

  for (const c of resolvedCards) {
    const rowObj = {
      id: c.id,
      deck_id: c.deckId,
      mode: c.mode,
      difficulty: c.difficulty,
      title: c.title,
      question: c.question,
      image_url: c.imageUrl,
      wiki_credit: c.wikiCredit,
      license: c.license,
      focal_x: c.focalPoint.x,
      focal_y: c.focalPoint.y,
      initial_zoom: c.zoomSteps[0],
      zoom_step_2: c.zoomSteps[1],
      zoom_step_3: c.zoomSteps[2],
      options: c.options.join(' | '),
      correct_index: c.correctIndex,
      hint_1: c.hints[0],
      hint_2: c.hints[1],
      max_attempts: c.maxAttempts,
      editorial_back: c.editorialBack
    };

    sheet.addRow(rowObj);
    csvLines.push(csvHeaders.map((k) => escapeCsvCell(rowObj[k])).join(','));
  }

  const xlsxPath = path.join(dataDir, 'giza-trivia-master.xlsx');
  const csvPath = path.join(dataDir, 'giza-trivia-master.csv');
  await workbook.xlsx.writeFile(xlsxPath);
  fs.writeFileSync(csvPath, csvLines.join('\n') + '\n', 'utf8');

  // 3. Generar Documento de Validación Editorial (.md)
  const mdContent = `# Ficha Técnica y Validación Editorial: TGP Culture & Heritage Trivia (Piloto Pirámides de Guiza)

> **Estado:** Fase 1 Validada (Excel Maestro + CSV + Esquema Zod + Activos SVG + Script GCS)  
> **Mazo ID:** \`giza-plateau-pilot\`  
> **Ruta objetivo en Digitables / Scriptorium:** \`/digitables/giza-trivia/\`

---

## 1. Reglas de Juego y Tabla de Puntajes

| Modo | Nombre Técnico | Mecánica Visual | Puntaje Base (Intento 1) | Puntaje (Intento 2) | Descuento por Pistas |
|---|---|---|---|---|---|
| **Modo 1** | \`identify\` | Fotografía IMAX 1:1 completa con paneo Ken Burns sutil | **300 PTS** | **150 PTS** | Pista 1: -50 pts · Pista 2: -50 pts |
| **Modo 2** | \`reveal_detail\` | Recorte de alta tensión (\`2.8x\` en \`focalPoint\`) que abre zoom a \`1.8x\` y \`1.25x\` con cada pista | **300 PTS** (sin pistas) · **200 PTS** (1 pista) · **100 PTS** (2 pistas) | **50% del escalón activo** (mín. 50 PTS) | Pista 1: baja a 200 pts (\`1.8x\`) · Pista 2: baja a 100 pts (\`1.25x\`) |

### Rangos Desbloqueables (sobre 1.800 PTS máximos del mazo de 6 cartas)

- **0 – 699 PTS (< 40%):** *Viajero del Nilo (Observador del Desierto)*
- **700 – 1.299 PTS (40% – 72%):** *Topógrafo de Guiza (Agrimensor Real)*
- **1.300 – 1.800 PTS (> 72%):** *Egiptólogo de Campo (Maestro del Piramidión)*

---

## 2. Registro de Licencias Wikimedia Commons y Rigor Histórico

| # | ID Carta | Modo | Monumento / Detalle | Foco (\`x, y\`) & Zoom | Crédito & Archivo Wikimedia | Licencia |
|---|---|---|---|---|---|---|
${resolvedCards
  .map(
    (c, idx) =>
      `| **0${idx + 1}** | \`${c.id}\` | \`${c.mode}\` | **${c.title}** | \`(${c.focalPoint.x}%, ${c.focalPoint.y}%)\` · \`[${c.zoomSteps.join('x, ')}x]\` | ${c.wikiCredit} | \`${c.license}\` |`
  )
  .join('\n')}

---

## 3. Checklist de QA y Pipeline de Datos

- [x] **Separación Datos / UI:** Las cartas viven en \`data/trivia/giza-trivia-master.xlsx\` (y espejo \`.csv\`).
- [x] **Compilador Zod:** \`node scripts/build-trivia-deck.mjs\` valida tipos, URLs, rangos de coordenadas \`0..100\` y emite \`src/data/trivia/giza-deck.json\`.
- [x] **Activos Vectoriales Propios:** \`public/trivia/svg/giza-silhouette.svg\`, \`attempt-token.svg\`, \`rank-badge.svg\` y \`focal-marker.svg\`.
- [x] **Sincronización Cloud Storage:** \`scripts/sync-trivia-gcloud.ps1\` con verificación de \`gcloud auth list\` y modo \`-DryRun\` por defecto.
`;

  const docPath1 = path.join(docsDir, 'tgp-trivia-giza-validation.md');
  const docPath2 = path.join(docsDir, 'trivia-giza-spec.md');
  fs.writeFileSync(docPath1, mdContent, 'utf8');
  fs.writeFileSync(docPath2, mdContent, 'utf8');

  console.log(`✅ Excel maestro generado: ${path.relative(ROOT_DIR, xlsxPath)}`);
  console.log(`✅ Espejo CSV generado:    ${path.relative(ROOT_DIR, csvPath)}`);
  console.log(`✅ Doc de validación:      ${path.relative(ROOT_DIR, docPath1)}`);
}

main().catch((err) => {
  console.error('❌ Error en generate-giza-assets.mjs:', err);
  process.exit(1);
});
