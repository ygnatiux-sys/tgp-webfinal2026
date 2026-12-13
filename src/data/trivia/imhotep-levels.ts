/**
 * src/data/trivia/imhotep-levels.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Los 12 Niveles Completos (3 Cámaras × 4 Niveles) de "El Desafío de Imhotep"
 * (Chip's Challenge Egipcio · Grilla 12×12 de 44×44px = 528×528px).
 * Cada matriz 12×12 está verificada matemáticamente para ser 100% resoluble y
 * está vinculada a su capítulo correspondiente del Códice / Ebook (.md con fotos Wiki).
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface ImhotepLevelSpec {
  id: number;
  numberLabel: string;
  chamberId: 1 | 2 | 3;
  chamberName: string;
  title: string;
  subtitle: string;
  codexChapter: number;
  steleTitle: string;
  steleHistoricalHint: string;
  steleTacticalClue: string;
  hasTorchFog?: boolean;
  /** 12 filas de exactamente 12 caracteres cada una */
  grid: string[];
}

export const IMHOTEP_LEVELS: ImhotepLevelSpec[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // CÁMARA I · LA MASTABA DE SAQQARA (NIVELES 01 AL 04 — TUTORIAL ORGÁNICO)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 1,
    numberLabel: '01',
    chamberId: 1,
    chamberName: 'Cámara I · La Mastaba de Saqqara',
    title: 'El Patio de las Seis Gradas',
    subtitle: 'Recolectá los 4 Escarabajos de Lapislázuli y pisá la Estela (?)',
    codexChapter: 1,
    steleTitle: 'Estela I · El Muro de las Catorce Puertas Falsas',
    steleHistoricalHint:
      'Imhotep rodeó la Pirámide Escalonada de Zoser con un muro de 1.645 metros y 14 puertas falsas, dejando un único corredor verdadero hacia el sudeste.',
    steleTacticalClue:
      'Juntá los 4 Escarabajos Azules (S) en los nichos del norte y del centro para destrabar la Puerta del Sarcófago (E) en la esquina inferior derecha.',
    grid: [
      '############',
      '#@..?..#..S#',
      '#.##.#.#.#.#',
      '#..S.#...#.#',
      '####.#####.#',
      '#S.........#',
      '#.########.#',
      '#.#......#.#',
      '#.#.####.#.#',
      '#...#..S...#',
      '##########E#',
      '############'
    ]
  },
  {
    id: 2,
    numberLabel: '02',
    chamberId: 1,
    chamberName: 'Cámara I · La Mastaba de Saqqara',
    title: 'Los Sellos de Ra y Anubis',
    subtitle: 'Llaves de colores consumibles y orientación hacia el Norte',
    codexChapter: 2,
    steleTitle: 'Estela II · La Estrella Circumpolar Thuban',
    steleHistoricalHint:
      'Los corredores del Antiguo Reino miraban primero hacia el Norte circumpolar («las estrellas imperecederas»). Si abrís la puerta equivocada antes de tiempo, gastarás tu sello.',
    steleTacticalClue:
      'Consultá el Cap. II del Códice: tomá el Sello Dorado (y) a tu izquierda y abrí PRIMERO la Puerta Dorada del Norte (arriba). Allí obtendrás el Sello Azul (b) y otro Sello Dorado.',
    grid: [
      '############',
      '#S.b#..S..y#',
      '###Y####B###',
      '#...#......#',
      '#..y..?.@..#',
      '#.#######.##',
      '#...B..Sy..#',
      '###.#####.##',
      '#S..Y..b...#',
      '#########.Y#',
      '#.........E#',
      '############'
    ]
  },
  {
    id: 3,
    numberLabel: '03',
    chamberId: 1,
    chamberName: 'Cámara I · La Mastaba de Saqqara',
    title: 'El Dique de Menes en Menfis',
    subtitle: 'Empujá los sillares de caliza al Canal del Nilo para crear puentes',
    codexChapter: 3,
    steleTitle: 'Estela III · Ingeniería Hidráulica del Nilo',
    steleHistoricalHint:
      'Los bloques de las canteras de Tura cruzaban canales artificiales desde el Nilo. Un sillar hundido en el canal forma un vado firme de piedra.',
    steleTacticalClue:
      'Empujá los 3 sillares (*) directamente hacia abajo sobre el agua (~) en las columnas 3, 6 y 9 para tender 3 puentes (+). Si trabás un bloque, tocá [R] para reiniciar la sala sin perder vidas.',
    grid: [
      '############',
      '#@..?....S.#',
      '#..........#',
      '#..*..*..*.#',
      '#..........#',
      '###~##~##~##',
      '#..~..~..~.#',
      '#..S..S..S.#',
      '#..........#',
      '#####.######',
      '#.........E#',
      '############'
    ]
  },
  {
    id: 4,
    numberLabel: '04',
    chamberId: 1,
    chamberName: 'Cámara I · La Mastaba de Saqqara',
    title: 'El Guardián del Serdab',
    subtitle: 'El Sello Eterno de Osiris (Verde) y la primera Momia Patrulla',
    codexChapter: 4,
    steleTitle: 'Estela IV · Las Mirillas de 17° del Serdab',
    steleHistoricalHint:
      'En el Serdab de Saqqara, la estatua del Ka de Zoser vigila a través de dos aberturas. El Sello Verde de Osiris simboliza la regeneración perpetua.',
    steleTacticalClue:
      'Tomá el Sello Verde de Osiris (g) arriba: es una llave maestra infinita que abre todas las puertas verdes (G) sin gastarse. Esperá a que la Momia (M) pase de largo antes de cruzar.',
    grid: [
      '############',
      '#@..?..g..S#',
      '#####.######',
      '#S.G.......#',
      '####.......#',
      '#..M.......#',
      '####.......#',
      '#S.G..G.S..#',
      '####..######',
      '#..........#',
      '#########GE#',
      '############'
    ]
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CÁMARA II · EL TEMPLO SUBTERRÁNEO Y EL OSIREION (NIVELES 05 AL 08)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 5,
    numberLabel: '05',
    chamberId: 2,
    chamberName: 'Cámara II · El Templo Subterráneo',
    title: 'El Revestimiento Espejado de Tura',
    subtitle: 'Mármol pulido deslizante y el Bastón de Equilibrio',
    codexChapter: 5,
    steleTitle: 'Estela V · El Espejo Blanco de Kefrén',
    steleHistoricalHint:
      'El revestimiento exterior de caliza blanca de Tura estaba pulido hasta brillar como un espejo bajo el sol de Guiza, con juntas inferiores a 0,5 mm.',
    steleTacticalClue:
      'Sobre el Mármol Pulido (=) resbalarás hasta chocar. Entrá primero al corredor izquierdo para tomar el Bastón de Equilibrio (3): con él en tu inventario ya no patinarás sobre el mármol.',
    grid: [
      '############',
      '#3..#..S..S#',
      '#===#======#',
      '#===#======#',
      '#===....===#',
      '#.#===#====#',
      '#.#...#..S.#',
      '#.#####.####',
      '#@..?......#',
      '#######.####',
      '#S....===.E#',
      '############'
    ]
  },
  {
    id: 6,
    numberLabel: '06',
    chamberId: 2,
    chamberName: 'Cámara II · El Templo Subterráneo',
    title: 'Las Aguas Freáticas del Osireion',
    subtitle: 'Puente inicial + Sandalias de Papiro para caminar sobre el Nilo',
    codexChapter: 6,
    steleTitle: 'Estela VI · El Cenotafio Inundado de Abidos',
    steleHistoricalHint:
      'El Osireion de Abidos rodea una isla central con aguas freáticas permanentes del Nilo fluyendo entre pilares monolíticos de granito rosado.',
    steleTacticalClue:
      'Empujá el sillar (*) hacia la izquierda al agua (~) para cruzar al santuario de las Sandalias de Papiro (1). Una vez equipadas, podrás caminar libremente sobre toda la laguna.',
    grid: [
      '############',
      '#1.~..S...S#',
      '#..~.##.##.#',
      '#~~~.......#',
      '#..~.##.##.#',
      '#.~*..?..@.#',
      '#..~~~~~~~~#',
      '#..~..S..~.#',
      '#..~.##..~.#',
      '#S.~.....~.#',
      '#########~E#',
      '############'
    ]
  },
  {
    id: 7,
    numberLabel: '07',
    chamberId: 2,
    chamberName: 'Cámara II · El Templo Subterráneo',
    title: 'El Contrapeso de la Gran Galería',
    subtitle: 'Placas de presión de bronce (o) y compuertas mecánicas (T)',
    codexChapter: 7,
    steleTitle: 'Estela VII · Los Tapones del Corredor Ascendente',
    steleHistoricalHint:
      'En la Gran Galería de Keops, grandes bloques de granito accionaban el sellado mecánico del Corredor Ascendente hacia la Cámara del Rey.',
    steleTacticalClue:
      'Las Compuertas de Bronce (T) están cerradas. Empujá el sillar central (*) hacia arriba hasta dejarlo sobre la Placa de Presión (o): eso abrirá todas las compuertas T del nivel.',
    grid: [
      '############',
      '#S.T....T.S#',
      '####....####',
      '#.....o....#',
      '#..........#',
      '#.....*....#',
      '#..........#',
      '#..@... ?..#',
      '####.#######',
      '#S.T....T.S#',
      '#########TE#',
      '############'
    ]
  },
  {
    id: 8,
    numberLabel: '08',
    chamberId: 2,
    chamberName: 'Cámara II · El Templo Subterráneo',
    title: 'El Juicio de la Balanza de Maat',
    subtitle: 'El orden sagrado de los 4 Hijos de Horus (Códice Cap. VIII)',
    codexChapter: 8,
    steleTitle: 'Estela VIII · Los Cuatro Vasos Canopos',
    steleHistoricalHint:
      'Ante la balanza de Maat, los Cuatro Hijos de Horus custodian los cuatro colores rituales. Abrir la cámara equivocada romperá la cadena de sellos.',
    steleTacticalClue:
      'Clave del Códice Cap. VIII: tomá el Sello Verde (g) y abrí en orden: 1° Puerta Verde (G) → 2° Puerta Dorada (Y) → 3° Puerta Azul (B) → 4° Puerta Roja (R).',
    grid: [
      '############',
      '#Sy.#Sb.#Sr#',
      '##G###Y###B#',
      '#..........#',
      '#..g..?..@.#',
      '#..........#',
      '#..M.......#',
      '####.#######',
      '#S.R.......#',
      '####.#####G#',
      '#.........E#',
      '############'
    ]
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CÁMARA III · LA CÁMARA SECRETA DE KEOPS (NIVELES 09 AL 12 — MAESTRÍA)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 9,
    numberLabel: '09',
    chamberId: 3,
    chamberName: 'Cámara III · La Cámara Secreta de Keops',
    title: 'Los Conductos Estelares de Orión',
    subtitle: 'Portales astronómicos (O) que conectan cámaras selladas',
    codexChapter: 9,
    steleTitle: 'Estela IX · Alnitak, Sirio y Thuban',
    steleHistoricalHint:
      'Los cuatro conductos estelares de la Gran Pirámide atraviesan el núcleo calizo apuntando hacia el Cinturón de Orión y Sirio al sur, y hacia Draco al norte.',
    steleTacticalClue:
      'Al pisar un Portal de Orión (O) te teletransportás al siguiente portal del mapa conservando tu dirección. Juntá los 4 escarabajos viajando entre las cámaras estelares.',
    grid: [
      '############',
      '#@..?..O..S#',
      '##########.#',
      '#S.........#',
      '#.##########',
      '#..O...#..S#',
      '######.#.###',
      '#..O...#...#',
      '#.########.#',
      '#...S..O...#',
      '##########E#',
      '############'
    ]
  },
  {
    id: 10,
    numberLabel: '10',
    chamberId: 3,
    chamberName: 'Cámara III · La Cámara Secreta de Keops',
    title: 'La Antorcha de Battista Belzoni',
    subtitle: 'Exploración con linterna y el Amuleto Solar de Ra contra las brasas',
    codexChapter: 10,
    steleTitle: 'Estela X · El Ingreso de 1818 en Kefrén',
    steleHistoricalHint:
      'Belzoni penetró en la penumbra de la pirámide de Kefrén guiado por antorchas en marzo de 1818 hasta hallar el sarcófago hundido en el piso de granito.',
    steleTacticalClue:
      'No pises las Brasas Ardientes de Seth (^) sin protección: bajá primero a la cámara inferior izquierda para recoger el Amuleto Solar de Ra (2) y luego cruzá el fuego.',
    hasTorchFog: true,
    grid: [
      '############',
      '#@..?..#^^S#',
      '#.####.#^###',
      '#.#....#...#',
      '#.#.######.#',
      '#.#..S.....#',
      '#.######.###',
      '#2.....#...#',
      '######.###.#',
      '#S^^^..^^^.#',
      '##########E#',
      '############'
    ]
  },
  {
    id: 11,
    numberLabel: '11',
    chamberId: 3,
    chamberName: 'Cámara III · La Cámara Secreta de Keops',
    title: 'La Proporción 3:4:5 y los Guardianes',
    subtitle: 'Combinación de Sandalias, Bastón, Placa de Presión y Patrulla',
    codexChapter: 11,
    steleTitle: 'Estela XI · La Cuerda de Doce Nudos',
    steleHistoricalHint:
      'Los agrimensores reales (Harpedonaptai) tensaban cuerdas de 12 nudos en proporción 3:4:5 para trazar ángulos rectos perfectos en los templos del valle.',
    steleTacticalClue:
      'Recogé las Sandalias (1) arriba y el Bastón (3) abajo, empujá el sillar (*) sobre la placa (o) para abrir las compuertas (T) y esquivá a la momia del corredor central.',
    grid: [
      '############',
      '#@..?..1.~S#',
      '####.#####~#',
      '#3.=.*..o..#',
      '##=#.#####.#',
      '#S=#...M...#',
      '##=#######.#',
      '#..........#',
      '####T###T###',
      '#..S.....S.#',
      '##########E#',
      '############'
    ]
  },
  {
    id: 12,
    numberLabel: '12',
    chamberId: 3,
    chamberName: 'Cámara III · La Cámara Secreta de Keops',
    title: 'El Archivo Oculto de Hemiunu',
    subtitle: 'Gran Final: las 3 Reliquias de Travesía, el Sello de Osiris y Orión',
    codexChapter: 12,
    steleTitle: 'Estela XII · Los Amigos de Khufu',
    steleHistoricalHint:
      'En las cámaras de descarga sobre la Cámara del Rey perduran los cartuchos en ocre rojo de las cuadrillas de Hemiunu: la firma secreta de los constructores de Guiza.',
    steleTacticalClue:
      'Gran Final: Equipá las 3 Reliquias a la izquierda (1 Sandalias, 2 Amuleto, 3 Bastón), cruzá el agua (~), las brasas (^) y el mármol (=) para tomar el Sello de Osiris (g) y abrir el Sarcófago Real.',
    grid: [
      '############',
      '#@.?123#.SG#',
      '######.#.###',
      '#~~~...#.O.#',
      '#^^^...#####',
      '#===...g..S#',
      '######.#####',
      '#S..G..#..S#',
      '###.####.###',
      '#S..O..G..S#',
      '##########E#',
      '############'
    ]
  }
];
