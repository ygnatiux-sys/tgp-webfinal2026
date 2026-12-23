#!/usr/bin/env node
/**
 * scripts/enrich-sala-escolastica-r2.mjs
 * Enriquecimiento Wikidata/Wikimedia Commons -> WebP -> Cloudflare R2 (tgp-storage)
 * para los 20 nodos de la sala `disputa-escolastica-neotomismo` + 3 láminas Ken Burns de portada.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const WRANGLER_BIN = path.join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const R2_BUCKET = 'tgp-storage';
const R2_PUBLIC_BASE = 'https://storage.thegreatpuzzleproject.com';
const UA = 'TheGreatPuzzleProjectBot/1.0 (https://thegreatpuzzleproject.com)';

const SCRATCH_DIR = path.join(ROOT_DIR, 'scratch', 'sala-escolastica');
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const NODES_SEED = [
  {
    slug: 'lanfranco-de-bec',
    label: 'Lanfranco de Bec',
    qid: 'Q206980',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XI',
    year_start: 1005,
    year_end: 1089,
    region: 'Normandía / Inglaterra',
    city_name: 'Bec / Canterbury',
    lat: 49.23,
    lng: 0.72,
    summary: 'Maestro en la abadía de Bec y arzobispo de Canterbury; fijó los límites de la dialéctica frente al dogma eucarístico.',
  },
  {
    slug: 'berengario-de-tours',
    label: 'Berengario de Tours',
    qid: 'Q318636',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XI',
    year_start: 999,
    year_end: 1088,
    region: 'Francia',
    city_name: 'Tours',
    lat: 47.39,
    lng: 0.69,
    summary: 'Dialéctico de la escuela de Chartres; aplicó la gramática y la lógica aristotélico-boeciana para cuestionar la transformación física en la Eucaristía.',
  },
  {
    slug: 'pedro-damian',
    label: 'Pedro Damián',
    qid: 'Q205543',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XI',
    year_start: 1007,
    year_end: 1072,
    region: 'Italia',
    city_name: 'Rávena',
    lat: 44.42,
    lng: 12.2,
    summary: 'Monje reformador y antidialéctico; defendió la subordinación estricta de las artes liberales y la gramática a la revelación divina.',
  },
  {
    slug: 'pedro-abelardo',
    label: 'Pedro Abelardo',
    qid: 'Q4295',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XII',
    year_start: 1079,
    year_end: 1142,
    region: 'Francia',
    city_name: 'París',
    lat: 48.85,
    lng: 2.35,
    summary: 'Maestro en París y pionero de la logica modernorum; mediante la erística y el análisis semántico (sermo frente a vox), desplazó la querella de los universales hacia el lenguaje.',
  },
  {
    slug: 'guillermo-de-champeaux',
    label: 'Guillermo de Champeaux',
    qid: 'Q314111',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XII',
    year_start: 1070,
    year_end: 1121,
    region: 'Francia',
    city_name: 'París',
    lat: 48.85,
    lng: 2.35,
    summary: 'Representante del realismo exagerado en la escuela catedralicia de París; sus tesis sobre la realidad sustancial de los universales fueron refutadas públicamente por Abelardo.',
  },
  {
    slug: 'tomas-de-aquino',
    label: 'Tomás de Aquino',
    qid: 'Q9438',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIII',
    year_start: 1225,
    year_end: 1274,
    region: 'Italia / Francia',
    city_name: 'París / Nápoles',
    lat: 48.85,
    lng: 2.35,
    summary: 'Teólogo dominico en París; integró el aristotelismo en la teología cristiana combatiendo el monopsiquismo de los averroístas latinos.',
  },
  {
    slug: 'siger-de-brabante',
    label: 'Siger de Brabante',
    qid: 'Q317673',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIII',
    year_start: 1240,
    year_end: 1284,
    region: 'Bélgica / Francia',
    city_name: 'París',
    lat: 48.85,
    lng: 2.35,
    summary: 'Maestro de la Facultad de Artes de París; defendió la autonomía radical de la filosofía aristotélica frente a la teología.',
  },
  {
    slug: 'boecio-de-dacia',
    label: 'Boecio de Dacia',
    qid: 'Q551946',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIII',
    year_start: 1240,
    year_end: 1284,
    region: 'Dinamarca / Francia',
    city_name: 'París',
    lat: 48.85,
    lng: 2.35,
    summary: 'Figura central de los gramáticos especulativos (modistae) en París; articuló la teoría de los modi significandi y la autonomía del filósofo.',
  },
  {
    slug: 'etienne-tempier',
    label: 'Étienne Tempier',
    qid: 'Q290105',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIII',
    year_start: 1210,
    year_end: 1279,
    region: 'Francia',
    city_name: 'París',
    lat: 48.85,
    lng: 2.35,
    summary: 'Obispo de París; promulgó el Syllabus del 7 de marzo de 1277 condenando 219 proposiciones de la Facultad de Artes.',
  },
  {
    slug: 'buenaventura-de-bagnoregio',
    label: 'Buenaventura de Bagnoregio',
    qid: 'Q43706',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIII',
    year_start: 1221,
    year_end: 1274,
    region: 'Italia / Francia',
    city_name: 'París / Bagnoregio',
    lat: 42.63,
    lng: 12.11,
    summary: 'Teólogo franciscano y exponente del agustinismo medieval; polemizó contra el aristotelismo radical y contrastó con la síntesis de Tomás de Aquino.',
  },
  {
    slug: 'pedro-hispano',
    label: 'Pedro Hispano',
    qid: 'Q172916',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIII',
    year_start: 1215,
    year_end: 1277,
    region: 'Portugal / Francia / Italia',
    city_name: 'Lisboa / París',
    lat: 38.72,
    lng: -9.14,
    summary: 'Autor de las Summulae Logicales (luego papa Juan XXI); sistematizó la logica modernorum y la teoría de las propiedades de los términos heredada de Abelardo.',
  },
  {
    slug: 'martin-de-dacia',
    label: 'Martín de Dacia',
    qid: 'Q1387006',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIII',
    year_start: 1240,
    year_end: 1304,
    region: 'Dinamarca / Francia',
    city_name: 'París',
    lat: 48.85,
    lng: 2.35,
    summary: 'Maestro en la Facultad de Artes de París y autor de Modi significandi; junto a Boecio de Dacia formalizó la gramática especulativa de los modistae.',
  },
  {
    slug: 'guillermo-de-ockham',
    label: 'Guillermo de Ockham',
    qid: 'Q43739',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIV',
    year_start: 1285,
    year_end: 1347,
    region: 'Inglaterra / Francia / Alemania',
    city_name: 'Oxford / Aviñón',
    lat: 51.75,
    lng: -1.25,
    summary: 'Franciscano inglés formado en Oxford; desmontó el realismo escolástico mediante la lógica de la suppositio y el principio de economía explicativa.',
  },
  {
    slug: 'juan-duns-escoto',
    label: 'Juan Duns Escoto',
    qid: 'Q190089',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIII–XIV',
    year_start: 1266,
    year_end: 1308,
    region: 'Escocia / Inglaterra / Francia',
    city_name: 'Oxford / París',
    lat: 51.75,
    lng: -1.25,
    summary: 'Teólogo franciscano (Doctor Subtilis); formuló la doctrina de la naturaleza común y la distinción formal, blanco central de la crítica nominalista de Ockham.',
  },
  {
    slug: 'leon-xiii',
    label: 'León XIII',
    qid: 'Q43922',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XIX · Espejo Historiográfico',
    year_start: 1810,
    year_end: 1903,
    region: 'Italia',
    city_name: 'Roma',
    lat: 41.9,
    lng: 12.45,
    summary: 'Pontífice que impulsó el movimiento neotomista moderno mediante la encíclica Aeterni Patris (1879), restaurando a Tomás de Aquino como eje doctrinal.',
  },
  {
    slug: 'etienne-gilson',
    label: 'Étienne Gilson',
    qid: 'Q290127',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX · Espejo Historiográfico',
    year_start: 1884,
    year_end: 1978,
    region: 'Francia / Canadá',
    city_name: 'París / Toronto',
    lat: 48.85,
    lng: 2.35,
    summary: 'Historiador francés, titular en el Collège de France y fundador del PIMS en Toronto; consolidó el neotomismo histórico y la categoría de filosofía cristiana centrada en Tomás de Aquino.',
  },
  {
    slug: 'jacques-maritain',
    label: 'Jacques Maritain',
    qid: 'Q159710',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX · Espejo Historiográfico',
    year_start: 1882,
    year_end: 1973,
    region: 'Francia / Estados Unidos',
    city_name: 'París',
    lat: 48.85,
    lng: 2.35,
    summary: 'Filósofo francés que junto a Étienne Gilson consolidó el neotomismo del siglo XX a partir del impulso de Aeterni Patris.',
  },
  {
    slug: 'alain-de-libera',
    label: 'Alain de Libera',
    qid: 'Q1382524',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX–XXI · Espejo Historiográfico',
    year_start: 1948,
    year_end: null,
    region: 'Francia / Suiza',
    city_name: 'París / Ginebra',
    lat: 48.85,
    lng: 2.35,
    summary: 'Medievalista contemporáneo; desplazó el prisma neotomista para reconstruir la Facultad de Artes, la erística, la querella de los universales y la transmisión árabe-latina.',
  },
  {
    slug: 'jan-pinborg',
    label: 'Jan Pinborg',
    qid: 'Q12319009',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX · Espejo Historiográfico',
    year_start: 1937,
    year_end: 1982,
    region: 'Dinamarca',
    city_name: 'Copenhague',
    lat: 55.68,
    lng: 12.57,
    summary: 'Historiador danés de la lógica y la lingüística medieval; referente fundamental para el estudio de la gramática especulativa de los modistae (Boecio y Martín de Dacia).',
  },
  {
    slug: 'olga-weijers',
    label: 'Olga Weijers',
    qid: 'Q3350455',
    type: 'autor',
    subtipo_entidad: 'persona',
    epoch: 'Siglo XX–XXI · Espejo Historiográfico',
    year_start: 1944,
    year_end: null,
    region: 'Países Bajos / Francia',
    city_name: 'La Haya / París',
    lat: 52.07,
    lng: 4.3,
    summary: 'Historiadora de las universidades medievales; analizó la anatomía concreta de la disputatio y el ars obligatoria como técnicas erísticas en las aulas parisinas.',
  },
];

const EDGES_SEED = [
  // 7 aristas originales del JSON-LD
  {
    source_ref: 'lanfranco-de-bec',
    target_ref: 'berengario-de-tours',
    relation_type: 'DESMONTA_A',
    sub_arista: 'refuta_o_corrige',
    relation_label: 'Refuta o corrige a',
    anio_inicio: 1063,
    fuente: 'Lanfranco de Bec, De corpore et sanguine Domini (c. 1063)',
    nota_breve: 'Defiende la subordinación estricta de las artes liberales y la gramática frente al dogma eucarístico.',
  },
  {
    source_ref: 'pedro-damian',
    target_ref: 'berengario-de-tours',
    relation_type: 'DESMONTA_A',
    sub_arista: 'rompe_o_polemiza',
    relation_label: 'Refuta o corrige a',
    anio_inicio: 1067,
    fuente: 'Pedro Damián, De divina omnipotentia (c. 1067)',
    nota_breve: 'Respalda la posición antidialéctica: la gramática no puede dictar las leyes de lo sagrado.',
  },
  {
    source_ref: 'pedro-abelardo',
    target_ref: 'guillermo-de-champeaux',
    relation_type: 'DESMONTA_A',
    sub_arista: 'refuta_o_corrige',
    relation_label: 'Refuta o corrige a',
    anio_inicio: 1118,
    fuente: 'Pedro Abelardo, Logica Ingredientibus / Historia calamitatum (c. 1118–1132)',
    nota_breve: 'Obliga a Champeaux a reformular su realismo exagerado reduciendo los universales a predicados del lenguaje (sermo frente a vox).',
  },
  {
    source_ref: 'pedro-hispano',
    target_ref: 'pedro-abelardo',
    relation_type: 'DERIVA_DE',
    sub_arista: 'genealogia_o_influencia',
    relation_label: 'Toma y formaliza el método de',
    matiz_tecnico: 'SISTEMATIZA_A',
    anio_inicio: 1240,
    fuente: 'Pedro Hispano, Summulae Logicales (c. 1230–1245)',
    nota_breve: 'Sistematiza la logica modernorum y la lógica de los términos inaugurada por Abelardo.',
  },
  {
    source_ref: 'boecio-de-dacia',
    target_ref: 'pedro-abelardo',
    relation_type: 'DERIVA_DE',
    sub_arista: 'genealogia_o_influencia',
    relation_label: 'Toma y formaliza el método de',
    matiz_tecnico: 'SISTEMATIZA_A',
    anio_inicio: 1270,
    fuente: 'Boecio de Dacia, Modi significandi sive Quaestiones super Priscianum Maiorem (c. 1270)',
    nota_breve: 'Hereda el giro semántico para construir la gramática especulativa de los modistae en la Facultad de Artes de París.',
  },
  {
    source_ref: 'martin-de-dacia',
    target_ref: 'boecio-de-dacia',
    relation_type: 'DERIVA_DE',
    sub_arista: 'genealogia_o_influencia',
    relation_label: 'Toma y formaliza el método de',
    matiz_tecnico: 'SISTEMATIZA_A',
    anio_inicio: 1275,
    fuente: 'Martín de Dacia, Modi significandi (c. 1270–1280)',
    nota_breve: 'Formaliza junto a Boecio de Dacia la sintaxis y los modos de significar en las aulas parisinas.',
  },
  {
    source_ref: 'tomas-de-aquino',
    target_ref: 'siger-de-brabante',
    relation_type: 'DESMONTA_A',
    sub_arista: 'refuta_o_corrige',
    relation_label: 'Refuta o corrige a',
    anio_inicio: 1270,
    fuente: 'Tomás de Aquino, De unitate intellectus contra Averroistas (1270)',
    nota_breve: 'Combate el monopsiquismo y la autonomía radical de la Facultad de Artes parisina.',
  },
  {
    source_ref: 'buenaventura-de-bagnoregio',
    target_ref: 'tomas-de-aquino',
    relation_type: 'DESMONTA_A',
    sub_arista: 'rompe_o_polemiza',
    relation_label: 'Polemiza desde el agustinismo con',
    anio_inicio: 1273,
    fuente: 'Buenaventura, Collationes in Hexaëmeron (1273) · É. Gilson, La filosofía en la Edad Media (1944)',
    nota_breve: 'Choque entre el agustinismo franciscano y la integración aristotélica de Tomás de Aquino en París.',
  },
  {
    source_ref: 'etienne-tempier',
    target_ref: 'boecio-de-dacia',
    relation_type: 'DESMONTA_A',
    sub_arista: 'rompe_o_polemiza',
    relation_label: 'Censura institucionalmente a',
    matiz_tecnico: 'CONDENA_A',
    anio_inicio: 1277,
    fuente: 'Syllabus de París, 219 proposiciones condenadas (7 de marzo de 1277)',
    nota_breve: 'Condena episcopal contra las tesis de autonomía filosófica y naturalismo de los maestros de Artes.',
  },
  {
    source_ref: 'etienne-tempier',
    target_ref: 'siger-de-brabante',
    relation_type: 'DESMONTA_A',
    sub_arista: 'rompe_o_polemiza',
    relation_label: 'Censura institucionalmente a',
    matiz_tecnico: 'CONDENA_A',
    anio_inicio: 1277,
    fuente: 'Syllabus de París, 219 proposiciones condenadas (7 de marzo de 1277)',
    nota_breve: 'Censura institucional del averroísmo latino en la Universidad de París.',
  },
  {
    source_ref: 'guillermo-de-ockham',
    target_ref: 'tomas-de-aquino',
    relation_type: 'DESMONTA_A',
    sub_arista: 'refuta_o_corrige',
    relation_label: 'Refuta o corrige a',
    anio_inicio: 1323,
    fuente: 'Guillermo de Ockham, Summa Logicae (c. 1323)',
    nota_breve: 'Desmantela el realismo metafísico de las esencias mediante la lógica de la suppositio y el principio de economía explicativa.',
  },
  {
    source_ref: 'guillermo-de-ockham',
    target_ref: 'juan-duns-escoto',
    relation_type: 'DESMONTA_A',
    sub_arista: 'refuta_o_corrige',
    relation_label: 'Refuta o corrige a',
    anio_inicio: 1323,
    fuente: 'Guillermo de Ockham, Summa Logicae / Ordinatio (c. 1318–1323)',
    nota_breve: 'Ataca las naturalezas comunes y distinciones formales escotistas para consolidar el giro nominalista.',
  },
  {
    source_ref: 'etienne-gilson',
    target_ref: 'leon-xiii',
    relation_type: 'DERIVA_DE',
    sub_arista: 'genealogia_o_influencia',
    relation_label: 'Consolida el programa neotomista de',
    matiz_tecnico: 'SISTEMATIZA_A',
    anio_inicio: 1922,
    fuente: 'León XIII, Aeterni Patris (1879) · É. Gilson, La filosofía en la Edad Media (1922/1944)',
    nota_breve: 'Traduce el impulso neotomista de Aeterni Patris en una historiografía sistemática de la filosofía cristiana.',
  },
  {
    source_ref: 'jacques-maritain',
    target_ref: 'leon-xiii',
    relation_type: 'DERIVA_DE',
    sub_arista: 'genealogia_o_influencia',
    relation_label: 'Consolida el programa neotomista de',
    matiz_tecnico: 'SISTEMATIZA_A',
    anio_inicio: 1932,
    fuente: 'León XIII, Aeterni Patris (1879) · J. Maritain, Distinguer pour unir (1932)',
    nota_breve: 'Sistematiza filosóficamente el neotomismo moderno junto a Étienne Gilson.',
  },
  {
    source_ref: 'etienne-gilson',
    target_ref: 'tomas-de-aquino',
    relation_type: 'DERIVA_DE',
    sub_arista: 'genealogia_o_influencia',
    relation_label: 'Ordena el mapa medieval hacia',
    anio_inicio: 1944,
    fuente: 'Étienne Gilson, La filosofía en la Edad Media (1944) / El espíritu de la filosofía medieval (1932)',
    nota_breve: 'Rescata el Medioevo del prejuicio ilustrado pero lee las disputas escolásticas de forma teleológica hacia el aquinate.',
  },
  {
    source_ref: 'alain-de-libera',
    target_ref: 'etienne-gilson',
    relation_type: 'DESMONTA_A',
    sub_arista: 'refuta_o_corrige',
    relation_label: 'Cuestiona el marco historiográfico de',
    matiz_tecnico: 'REVISA_A',
    anio_inicio: 1991,
    fuente: 'Alain de Libera, Pensar en la Edad Media (1991) / La querelle des universaux (1996) vs. É. Gilson (1944)',
    nota_breve: 'Rompe la centralidad teológica neotomista para reconstruir la Facultad de Artes, la erística y la transmisión árabe-latina.',
  },
  {
    source_ref: 'jan-pinborg',
    target_ref: 'boecio-de-dacia',
    relation_type: 'DESMONTA_A',
    sub_arista: 'refuta_o_corrige',
    relation_label: 'Reconstruye la gramática especulativa de',
    matiz_tecnico: 'REVISA_A',
    anio_inicio: 1967,
    fuente: 'Jan Pinborg, Die Entwicklung der Sprachtheorie im Mittelalter (1967)',
    nota_breve: 'Cubre el punto ciego gramatical del neotomismo rescatando la maquinaria lingüística de los modistae.',
  },
  {
    source_ref: 'olga-weijers',
    target_ref: 'pedro-abelardo',
    relation_type: 'DESMONTA_A',
    sub_arista: 'refuta_o_corrige',
    relation_label: 'Analiza la técnica erística heredada de',
    matiz_tecnico: 'REVISA_A',
    anio_inicio: 2002,
    fuente: 'Olga Weijers, La disputatio dans les Facultés des arts au moyen âge (2002)',
    nota_breve: 'Estudia la anatomía concreta de la disputatio y el ars obligatoria como laboratorio erístico en las aulas parisinas.',
  },
];

// 3 láminas Wikimedia Commons de alta calidad para el Ken Burns lento de la portada
const COVER_GALLERY_CANDIDATES = [
  {
    key: 'vault-media/hubs-bg/disputa-escolastica-neotomismo/01-triunfo-tomas-gozzoli.webp',
    file: 'File:Benozzo Gozzoli - Triumph of St Thomas Aquinas - WGA10306.jpg',
    fallbackFiles: ['File:Triomphe de saint Thomas d\'Aquin - Benozzo Gozzoli - Louvre MI 465.jpg'],
    alt: 'El triunfo de Santo Tomás de Aquino rodeado de Aristóteles, Platón y la disputa escolástica (Benozzo Gozzoli, s. XV)',
    defaultCredit: 'Benozzo Gozzoli · Public domain / Wikimedia',
  },
  {
    key: 'vault-media/hubs-bg/disputa-escolastica-neotomismo/02-disputatio-santa-maria-novella.webp',
    file: 'File:Andrea di Bonaiuto - Triumph of St. Thomas Aquinas (detail) - WGA00303.jpg',
    fallbackFiles: ['File:Andrea da Firenze, trionfo di san tommaso d\'aquino.jpg'],
    alt: 'Alegoría de las Artes Liberales y la disputa teológica en la Capilla de los Españoles, Santa Maria Novella',
    defaultCredit: 'Andrea di Bonaiuto · Public domain / Wikimedia',
  },
  {
    key: 'vault-media/hubs-bg/disputa-escolastica-neotomismo/03-universidad-paris-disputatio.webp',
    file: 'File:Laurentius de Voltolina 001.jpg',
    fallbackFiles: ['File:Meeting of doctors at the university of Paris.jpg'],
    alt: 'Cátedra universitaria medieval en plena lectio y disputatio (manuscrito iluminado del siglo XIV)',
    defaultCredit: 'Laurentius de Voltolina · Public domain / Wikimedia',
  },
];

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchCommonsImageInfo(fileTitle, thumbWidth = 900) {
  const cleanTitle = fileTitle.startsWith('File:') ? fileTitle : `File:${fileTitle}`;
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(cleanTitle)}` +
    `&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=${thumbWidth}&format=json`;
  const data = await fetchJson(url);
  const pages = data?.query?.pages || {};
  const page = Object.values(pages)[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata || {};
  return {
    thumbUrl: info.thumburl || info.url,
    origUrl: info.url,
    artist: stripHtml(meta.Artist?.value || meta.Credit?.value || '').slice(0, 110) || 'Wikimedia Commons',
    license: stripHtml(meta.LicenseShortName?.value || meta.UsageTerms?.value || '').slice(0, 60) || 'Public domain',
  };
}

async function downloadAndUploadToR2(imageUrl, r2Key, maxWidth = 800) {
  const res = await fetch(imageUrl, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Download failed HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const webpBuf = await sharp(buf)
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();

  const localTmp = path.join(SCRATCH_DIR, path.basename(r2Key));
  fs.writeFileSync(localTmp, webpBuf);

  execFileSync(
    process.execPath,
    [WRANGLER_BIN, 'r2', 'object', 'put', `${R2_BUCKET}/${r2Key}`, '--file', localTmp, '--content-type', 'image/webp', '--remote'],
    { cwd: ROOT_DIR, stdio: 'pipe' }
  );

  return `${R2_PUBLIC_BASE}/${r2Key}`;
}

async function enrichNodeFromWikidata(node) {
  const wdUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${node.qid}&props=claims|sitelinks|descriptions&languages=es|en&format=json`;
  const data = await fetchJson(wdUrl);
  const ent = data?.entities?.[node.qid];
  if (!ent) return { ...node };

  const claims = ent.claims || {};
  const p18 = claims.P18?.[0]?.mainsnak?.datavalue?.value || null;
  const esTitle = ent.sitelinks?.eswiki?.title || null;
  const enTitle = ent.sitelinks?.enwiki?.title || null;

  let wikiExtract = null;
  if (esTitle) {
    try {
      const sum = await fetchJson(`https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(esTitle)}`);
      if (sum?.extract) wikiExtract = sum.extract;
    } catch {}
  } else if (enTitle) {
    try {
      const sum = await fetchJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(enTitle)}`);
      if (sum?.extract) wikiExtract = sum.extract;
    } catch {}
  }

  let r2Key = null;
  let primaryUrl = null;
  let imgAutor = null;
  let imgLicencia = null;

  if (p18) {
    try {
      const info = await fetchCommonsImageInfo(p18, 900);
      if (info?.thumbUrl) {
        r2Key = `bento-graph/nodes/${node.slug}.webp`;
        primaryUrl = await downloadAndUploadToR2(info.thumbUrl, r2Key, 800);
        imgAutor = info.artist;
        imgLicencia = info.license;
        console.log(`  ✓ [R2] ${node.slug} -> ${r2Key}`);
      }
    } catch (err) {
      console.warn(`  ⚠️  Imagen falló para ${node.slug}: ${err.message}`);
    }
  } else {
    console.log(`  · [Sin P18] ${node.slug}`);
  }

  const enlaces = [];
  if (esTitle) enlaces.push({ label: 'Wikipedia (ES)', url: `https://es.wikipedia.org/wiki/${encodeURIComponent(esTitle.replace(/ /g, '_'))}` });
  if (enTitle) enlaces.push({ label: 'Wikipedia (EN)', url: `https://en.wikipedia.org/wiki/${encodeURIComponent(enTitle.replace(/ /g, '_'))}` });
  enlaces.push({ label: 'Wikidata', url: `https://www.wikidata.org/wiki/${node.qid}` });

  const enrichedData = {
    extracto_wiki_es: wikiExtract || node.summary,
    datos_duros: {
      epoca: node.epoch,
      cronologia: node.year_start ? `${node.year_start}–${node.year_end || 'presente'}` : 'Sin datar',
      territorio: [node.city_name, node.region].filter(Boolean).join(', '),
    },
    enlaces_externos: enlaces,
  };

  return {
    ...node,
    wikidata_qid: node.qid,
    primary_image_url: primaryUrl,
    r2_thumb_key: r2Key,
    img_autor: imgAutor,
    img_licencia: imgLicencia,
    enriched_data: enrichedData,
  };
}

async function main() {
  console.log('=== 1. Procesando 3 láminas Wikimedia -> R2 (Ken Burns de portada) ===');
  const coverResults = [];
  for (const c of COVER_GALLERY_CANDIDATES) {
    const tries = [c.file, ...(c.fallbackFiles || [])];
    let done = false;
    for (const fileTitle of tries) {
      try {
        const info = await fetchCommonsImageInfo(fileTitle, 1400);
        if (!info?.thumbUrl) continue;
        const url = await downloadAndUploadToR2(info.thumbUrl, c.key, 1400);
        coverResults.push({
          url,
          alt: c.alt,
          credito: `${info.artist} · ${info.license}`,
        });
        console.log(`  ✓ [COVER R2] ${url}`);
        done = true;
        break;
      } catch (err) {
        console.warn(`  ⚠️  Cover fallo (${fileTitle}): ${err.message}`);
      }
    }
    if (!done) console.warn(`  ❌ No se pudo descargar cover: ${c.key}`);
  }

  console.log('\n=== 2. Enriqueciendo 20 nodos desde Wikidata -> R2 ===');
  const enrichedNodes = [];
  for (const n of NODES_SEED) {
    const out = await enrichNodeFromWikidata(n);
    enrichedNodes.push(out);
    await new Promise((r) => setTimeout(r, 250));
  }

  const batchPayload = {
    puzzle_slug: 'disputa-escolastica-neotomismo',
    room: {
      slug: 'disputa-escolastica-neotomismo',
      titulo: 'La Arena Escolástica: Gramática, Erística y Disputa Teológica (Siglos XI–XIV)',
      descripcion:
        'Disputas escolásticas entre dialécticos, gramáticos especulativos (modistae), averroístas, tomistas y nominalistas (siglos XI–XIV), cruzadas con el espejo historiográfico neotomista del siglo XX.',
      categoria_hub: 'Historia de las Ideas',
    },
    nodes: enrichedNodes,
    edges: EDGES_SEED,
  };

  const outJsonPath = path.join(SCRATCH_DIR, 'sala-escolastica-enriched.json');
  fs.writeFileSync(outJsonPath, JSON.stringify(batchPayload, null, 2), 'utf8');
  const coverJsonPath = path.join(SCRATCH_DIR, 'covers-r2.json');
  fs.writeFileSync(coverJsonPath, JSON.stringify(coverResults, null, 2), 'utf8');

  console.log(`\n✅ Batch enriquecido guardado en: ${outJsonPath}`);
  console.log(`✅ Covers Ken Burns guardados en: ${coverJsonPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
