/**
 * src/data/atlas/atlas-salas-catalog.ts
 * Catálogo liviano de salas temáticas del Atlas TGP.
 * IMPORTANTE: No importa React Flow ni los grafos internos de nodos/aristas.
 * Aislado 100% dentro de atlas.* (cero enlaces externos hacia grafo.*).
 */

export type AtlasEje =
  | 'Todos'
  | 'Geopolítica & Rutas'
  | 'Cultura & Música'
  | 'Arqueosemiótica'
  | 'Historia Social'
  | 'Historia de las Ideas';

export type AtlasEpoca =
  | 'Todas'
  | 'Antigüedad'
  | 'Edad Media'
  | 'Edad Moderna'
  | 'Siglos XIX–XX'
  | 'Transversal';

export interface AtlasGalleryImage {
  url: string;
  alt: string;
  credito: string;
}

export interface AtlasBriefCruce {
  sigloYLugar: string;
  tesis: string;
  friccion: string;
  arista: string;
  fuente: string;
}

export interface AtlasBriefCuratorial {
  precisionHistoriografica: string;
  titulosAlternativos?: string[];
  cruces: AtlasBriefCruce[];
  aristas?: { codigo: string; etiqueta: string; uso: string }[];
  marcoHistoriografico: string[];
}

export interface AtlasSalaItem {
  slug: string;
  titulo: string;
  tesis: string;
  eje: Exclude<AtlasEje, 'Todos'>;
  epoca: Exclude<AtlasEpoca, 'Todas'>;
  rangoCronologico: string;
  territorio: string;
  nodosCount: number;
  fuenteChip: string;
  destacada?: boolean;
  imagenUrl: string;
  imagenAlt: string;
  imagenCredito: string;
  imagenesGaleria?: AtlasGalleryImage[];
  briefCuratorial?: AtlasBriefCuratorial;
  href: string;
  estado: 'interactiva' | 'proximamente';
}

export const ATLAS_EJES: AtlasEje[] = [
  'Todos',
  'Geopolítica & Rutas',
  'Cultura & Música',
  'Arqueosemiótica',
  'Historia Social',
  'Historia de las Ideas',
];

export const ATLAS_EPOCAS: AtlasEpoca[] = [
  'Todas',
  'Antigüedad',
  'Edad Media',
  'Edad Moderna',
  'Siglos XIX–XX',
  'Transversal',
];

export const ATLAS_SALAS_CATALOG: AtlasSalaItem[] = [
  {
    slug: 'disputa-escolastica-neotomismo',
    titulo: 'La Arena Escolástica: Gramática, Erística y Disputa Teológica',
    tesis:
      'De la disputa eucarística del siglo XI al giro nominalista de Ockham y el espejo neotomista del siglo XX: cómo dialécticos, modistae, averroístas y teólogos convirtieron el lenguaje en campo de batalla doctrinal.',
    eje: 'Historia de las Ideas',
    epoca: 'Edad Media',
    rangoCronologico: 'Siglos XI–XIV · Espejo s. XX',
    territorio: 'París · Oxford · Chartres · Toronto',
    nodosCount: 20,
    fuenteChip: 'Wikidata · R2 Curado',
    destacada: true,
    imagenUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/disputa-escolastica-neotomismo/01-triunfo-tomas-gozzoli.webp',
    imagenAlt: 'El triunfo de Santo Tomás de Aquino (Benozzo Gozzoli, Museo del Louvre)',
    imagenCredito: 'Benozzo Gozzoli · Public domain / Wikimedia',
    imagenesGaleria: [
      {
        url: 'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/disputa-escolastica-neotomismo/01-triunfo-tomas-gozzoli.webp',
        alt: 'El triunfo de Santo Tomás de Aquino rodeado de Aristóteles, Platón y la disputa escolástica (Benozzo Gozzoli)',
        credito: 'Benozzo Gozzoli · Public domain / Wikimedia',
      },
      {
        url: 'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/disputa-escolastica-neotomismo/02-disputatio-santa-maria-novella.webp',
        alt: 'Maestros y doctores en la universidad medieval (Escuela francesa, siglo XIV)',
        credito: 'Escuela francesa, s. XIV · Public domain / Wikimedia',
      },
      {
        url: 'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/disputa-escolastica-neotomismo/03-universidad-paris-disputatio.webp',
        alt: 'Cátedra universitaria medieval en plena lectio y disputatio (Laurentius de Voltolina, s. XIV)',
        credito: 'Laurentius de Voltolina · Public domain / Wikimedia',
      },
    ],
    briefCuratorial: {
      precisionHistoriografica:
        'Antes de leer la sala, conviene marcar una precisión historiográfica para evitar un anacronismo en el grafo: el neotomismo no es un fenómeno medieval, sino un movimiento de los siglos XIX y XX (impulsado por la encíclica Aeterni Patris de León XIII en 1879 y consolidado por Étienne Gilson y Jacques Maritain). Lo que ocurre entre los siglos XI y XIV son las disputas escolásticas entre dialécticos, gramáticos especulativos (modistae), averroístas, tomistas y nominalistas. Étienne Gilson opera en esta sala como el espejo historiográfico del siglo XX que ordena (y sesga) el mapa medieval —del mismo modo que Hans Jonas o Ioan Petru Culianu operan en la sala de Gnosticismo.',
      titulosAlternativos: [
        'Foco en la arquitectura del conflicto: La Arena Escolástica: Gramática, Erística y Disputa Teológica (Siglos XI–XIV)',
        'Foco en la tensión con el prisma neotomista: El Prisma Neotomista y la Disputa Medieval: De la Dialéctica al Nominalismo (1050–1944)',
      ],
      cruces: [
        {
          sigloYLugar: 'Siglo XI · Lenguaje y Dogma (Francia / Italia)',
          tesis:
            'Lanfranco de Bec (y Pedro Damián). Defienden la subordinación estricta de las artes liberales a la revelación; la gramática no puede dictar las leyes de lo sagrado.',
          friccion:
            'Berengario de Tours. Aplica las categorías de la grammatica y la dialéctica aristotélico-boeciana para cuestionar la presencia real en la Eucaristía.',
          arista: 'DESMONTA_A · Refuta o corrige a',
          fuente: 'Lanfranco de Bec, De corpore et sanguine Domini (c. 1063).',
        },
        {
          sigloYLugar: 'Siglo XII · La Querella de los Universales (París)',
          tesis:
            'Pedro Abelardo. Fundador de la logica modernorum; mediante la erística y el análisis semántico (sermo frente a vox), reduce los universales a predicados del lenguaje y no a cosas reales.',
          friccion:
            'Guillermo de Champeaux. Maestro realista de la escuela catedralicia de París, obligado por las refutaciones públicas de Abelardo a reformular su doctrina.',
          arista: 'DESMONTA_A · Refuta o corrige a',
          fuente: 'Pedro Abelardo, Logica Ingredientibus y Historia calamitatum (c. 1118–1132).',
        },
        {
          sigloYLugar: 'Siglo XIII · Averroísmo Latino y Gramática Especulativa (París, 1270–1277)',
          tesis:
            'Tomás de Aquino (y el obispo Étienne Tempier). Articulan la síntesis entre fe y razón, combatiendo la autonomía radical de la Facultad de Artes.',
          friccion:
            'Siger de Brabante y Boecio de Dacia. Líderes de los artistas parisinos y de los modistae (gramáticos especulativos que estudian los modi significandi, los modos de significar del lenguaje).',
          arista: 'DESMONTA_A / CONDENA_A',
          fuente:
            'Tomás de Aquino, De unitate intellectus contra Averroistas (1270) y Syllabus de Étienne Tempier (219 tesis condenadas en 1277).',
        },
        {
          sigloYLugar: 'Siglo XIV · El Giro Nominalista (Oxford / Aviñón)',
          tesis:
            'Guillermo de Ockham. Desmantela el realismo metafísico mediante la teoría lógica de la suppositio (la función referencial de los términos en la proposición) y el principio de economía explicativa.',
          friccion:
            'Tomás de Aquino (y Juan Duns Escoto). El edificio metafísico de las esencias y naturalezas comunes del siglo XIII.',
          arista: 'DESMONTA_A · Refuta o corrige a',
          fuente: 'Guillermo de Ockham, Summa Logicae (c. 1323).',
        },
        {
          sigloYLugar: 'Siglo XX · El Espejo Historiográfico (París / Toronto)',
          tesis:
            'Alain de Libera. Reconstruye el Medioevo desde la Facultad de Artes, la lógica y la erística árabe-latina, rompiendo la centralidad exclusiva de la teología.',
          friccion:
            'Étienne Gilson. Arquitecto del neotomismo histórico y de la categoría de «filosofía cristiana», cuya narrativa ordena el Medioevo hacia Tomás de Aquino.',
          arista: 'REVISA_A · Cuestiona el marco historiográfico de',
          fuente:
            'Alain de Libera, Pensar en la Edad Media (1991) frente a Étienne Gilson, La filosofía en la Edad Media (1944).',
        },
      ],
      aristas: [
        {
          codigo: 'DESMONTA_A',
          etiqueta: 'Refuta o corrige a',
          uso: 'Para choques directos en disputatio o tratados polémicos.',
        },
        {
          codigo: 'CONDENA_A',
          etiqueta: 'Censura institucionalmente a',
          uso: 'Clave para el eje Tempier (1277) o los sínodos contra Berengario y Abelardo.',
        },
        {
          codigo: 'REVISA_A',
          etiqueta: 'Cuestiona el marco historiográfico de',
          uso: 'Conecta el siglo XX (De Libera ↔ Gilson) con la capa medieval sin mezclar épocas.',
        },
        {
          codigo: 'SISTEMATIZA_A',
          etiqueta: 'Toma y formaliza el método de',
          uso: 'Pedro Hispano (Summulae Logicales) y los modistae heredando la lógica de Abelardo.',
        },
      ],
      marcoHistoriografico: [
        'Étienne Gilson (París, 1884–Auxerre, 1978) no solo es recordado, sino que sigue siendo uno de los pilares historiográficos ineludibles para el estudio del pensamiento medieval. Profesor en la Sorbona, titular de la cátedra de Historia de la Filosofía Medieval en el Collège de France y fundador en 1929 del Pontifical Institute of Mediaeval Studies en Toronto, Gilson rescató a la Edad Media del prejuicio ilustrado que la reducía a un paréntesis dogmático. Su obra es perfectamente conseguible hoy en español: su libro de cabecera es La filosofía en la Edad Media: desde los orígenes patrísticos hasta el fin del siglo XIV (La philosophie au Moyen Âge, 1922, con edición definitiva ampliada en 1944 y traducción clásica en Editorial Gredos), complementado por El espíritu de la filosofía medieval (1932, publicado en español por Rialp), nacido de sus conferencias Gifford en Aberdeen.',
        'Sin embargo, conviene señalar un punto ciego historiográfico antes de apoyarse exclusivamente en él: Gilson lee el Medioevo desde una matriz neotomista y es el gran arquitecto del concepto de «filosofía cristiana». Esto hace que su mirada sea extraordinariamente sólida para reconstruir las grandes disputas teológicas y metafísicas —como la crisis del averroísmo latino en la Universidad de París, las condenas del obispo Étienne Tempier en 1277, el choque entre el agustinismo franciscano de Buenaventura y el aristotelismo de Tomás de Aquino, o el giro nominalista de Guillermo de Ockham en el siglo XIV—, pero tiende a ordenar la historia de manera teleológica hacia el aquinate, restando autonomía a los conflictos técnicos de la Facultad de Artes.',
        'Es precisamente allí donde aparece la limitación para las polémicas erísticas y gramaticales. La erística (del griego eristikḗ, derivado de éris, «contienda» o «disputa», el arte de argumentar orientado a vencer al adversario mediante la refutación formal) y la grammatica (del griego grammatikḗ, el estudio de las letras y la estructura del lenguaje, base del Trivium) no fueron meros adornos retóricos en la Edad Media, sino campos de batalla doctrinales. En el siglo XI, el choque entre dialécticos y antidialécticos —con Berengario de Tours aplicando categorías gramaticales y lógicas a la Eucaristía frente a Lanfranco de Bec y Pedro Damián— fue un conflicto sobre los límites del lenguaje frente al dogma. Más tarde, entre los siglos XII y XIII, la logica modernorum (la lógica de los términos de Pedro Abelardo o Pedro Hispano) y los gramáticos especulativos o modistae (como Boecio de Dacia o Martín de Dacia en París) convirtieron la sintaxis y los modos de significar (modi significandi) en el verdadero laboratorio de la disputa universitaria, institucionalizada en la disputatio y el ars obligatoria.',
        'Gilson registra el marco general de estos debates, pero su foco metafísico suele pasar por alto la maquinaria técnica del lenguaje y la erística. Para cubrir ese flanco con rigor y evitar que el mapa quede sesgado hacia la teología pura, lo ideal es cruzar a Gilson con la historiografía contemporánea del lenguaje medieval: Alain de Libera (Pensar en la Edad Media, 1991, y La querelle des universaux, 1996, que desmonta la lectura excesivamente tomista), Jan Pinborg para la gramática especulativa de los modistae, y Olga Weijers para la anatomía concreta de la disputatio como técnica erística en las aulas parisinas.',
      ],
    },
    href: '/atlas/sala/disputa-escolastica-neotomismo',
    estado: 'interactiva',
  },
  {
    slug: 'la-expansion-ultramarina',
    titulo: 'La expansión ultramarina y el orden atlántico',
    tesis:
      'Del bloqueo otomano en Constantinopla a la bisagra oceánica de 1492: cómo la carabela, las rutas portuguesas y los mundos americanos convergieron en el primer circuito global.',
    eje: 'Geopolítica & Rutas',
    epoca: 'Edad Moderna',
    rangoCronologico: '1453 – 1520',
    territorio: 'Afro-Eurasia · Atlántico · América',
    nodosCount: 18,
    fuenteChip: 'Wikidata · Mapa #8',
    destacada: true,
    imagenUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1797864524109-00eef01b.webp',
    imagenAlt: 'Grabado histórico del asedio y caída de Constantinopla en 1453',
    imagenCredito: 'Public domain / Wikimedia',
    href: '/atlas/sala/la-expansion-ultramarina',
    estado: 'interactiva',
  },
  {
    slug: 'tango',
    titulo: 'Tango: matriz porteña y vanguardia',
    tesis:
      'Genealogía de orquestas, poetas y rupturas rítmicas que convirtieron un género de orilla en un lenguaje musical y literario universal desde el Río de la Plata.',
    eje: 'Cultura & Música',
    epoca: 'Siglos XIX–XX',
    rangoCronologico: '1880 – 1992',
    territorio: 'Río de la Plata · Buenos Aires',
    nodosCount: 36,
    fuenteChip: 'Wikidata · Q8266',
    destacada: true,
    imagenUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/tango/02-bandoneon-curved.webp',
    imagenAlt: 'Bandoneón curvo de concierto, instrumento eje del tango rioplatense',
    imagenCredito: 'CC BY-SA / Wikimedia',
    href: '/atlas/sala/tango',
    estado: 'interactiva',
  },
  {
    slug: 'arqueosemiotica-material',
    titulo: 'Arqueosemiótica material: sitios y artefactos',
    tesis:
      'Lectura estratigráfica de recintos megalíticos, santuarios astronómicos y piezas anómalas donde la piedra operó como tecnología de memoria colectiva.',
    eje: 'Arqueosemiótica',
    epoca: 'Antigüedad',
    rangoCronologico: '9600 a.C. – 1500 d.C.',
    territorio: 'Anatolia · Andes · Levante',
    nodosCount: 42,
    fuenteChip: 'Wikidata · R2 Curado',
    destacada: false,
    imagenUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/arqueosemiotica-material/01-gobekli-tepe-urfa.webp',
    imagenAlt: 'Pilares tallados en T del recinto megalítico de Göbekli Tepe',
    imagenCredito: 'Public domain / Wikimedia',
    href: '/atlas/sala/arqueosemiotica-material',
    estado: 'interactiva',
  },
  {
    slug: 'historia-argentina-1880-1910',
    titulo: 'Historia argentina: orden, prensa y cultura',
    tesis:
      'La arquitectura institucional del Centenario, la explosión de la prensa gráfica y los debates estéticos y políticos que moldearon la Argentina moderna.',
    eje: 'Historia Social',
    epoca: 'Siglos XIX–XX',
    rangoCronologico: '1880 – 1910',
    territorio: 'Buenos Aires y Provincias',
    nodosCount: 28,
    fuenteChip: 'Wikidata · Archivo AR',
    destacada: false,
    imagenUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/historia-argentina-1880-1910/01-teatro-colon-buenos-aires-01.webp',
    imagenAlt: 'Fachada histórica del Teatro Colón en Buenos Aires',
    imagenCredito: 'CC BY-SA / Wikimedia',
    href: '/atlas/sala/historia-argentina-1880-1910',
    estado: 'interactiva',
  },
  {
    slug: 'gnosticismo',
    titulo: 'Gnosticismo y saberes ocultos',
    tesis:
      'De los códices de Nag Hammadi a las herejías medievales: cartografía de las corrientes que cuestionaron la ortodoxia y el origen del mundo material.',
    eje: 'Historia de las Ideas',
    epoca: 'Antigüedad',
    rangoCronologico: 's. I – XVI',
    territorio: 'Mediterráneo · Egipto · Occitania',
    nodosCount: 31,
    fuenteChip: 'Wikidata · Q48420',
    destacada: false,
    imagenUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/gnosticismo/01-manuscrito-copto-ezequiel.webp',
    imagenAlt: 'Folio de manuscrito copto antiguo',
    imagenCredito: 'Public domain / Wikimedia',
    href: '/atlas/sala/gnosticismo',
    estado: 'interactiva',
  },
  {
    slug: 'pie-linguistica-global',
    titulo: 'PIE: lingüística global y lenguas indoeuropeas',
    tesis:
      'Rastreo comparativo de raíces, inscripciones cuneiformes y migraciones esteparias que conectan el sánscrito, el griego, el latín y las lenguas europeas.',
    eje: 'Arqueosemiótica',
    epoca: 'Antigüedad',
    rangoCronologico: '4500 a.C. – 500 d.C.',
    territorio: 'Estepa Póntica a Eurasia',
    nodosCount: 26,
    fuenteChip: 'Wikidata · Q37178',
    destacada: false,
    imagenUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/pie-linguistica-global/02-proto-cuneiform-tablet-oim-a12259.webp',
    imagenAlt: 'Tablilla proto-cuneiforme antigua',
    imagenCredito: 'Public domain / Wikimedia',
    href: '/atlas/sala/pie-linguistica-global',
    estado: 'interactiva',
  },
  {
    slug: 'erotica-oriente-occidente',
    titulo: 'Erótica: historia del cuerpo en Oriente y Occidente',
    tesis:
      'Relieves de Khajuraho, grabados ukiyo-e y iconografía grecorromana: cómo distintas civilizaciones codificaron el deseo, lo sagrado y la censura.',
    eje: 'Cultura & Música',
    epoca: 'Transversal',
    rangoCronologico: 'Antigüedad – s. XIX',
    territorio: 'India · Japón · Mediterráneo',
    nodosCount: 24,
    fuenteChip: 'Wikidata · Curaduría',
    destacada: false,
    imagenUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/erotica-oriente-occidente/02-khajuraho-india-chitragupta-temple-sculpture-01.webp',
    imagenAlt: 'Escultura en relieve del templo Chitragupta en Khajuraho',
    imagenCredito: 'CC BY-SA / Wikimedia',
    href: '/atlas/sala/erotica-oriente-occidente',
    estado: 'interactiva',
  },
  {
    slug: 'epistemologia-de-la-clasificacion',
    titulo: 'Epistemología de la clasificación: facetas y ficheros en red',
    tesis:
      'Del árbol enumerativo de Dewey a la Clasificación Colonada (PMEST) de Ranganathan, el Zettelkasten de Luhmann y su transposición al Grafo relacional TGP.',
    eje: 'Historia de las Ideas',
    epoca: 'Siglos XIX–XX',
    rangoCronologico: '1876 – 2026',
    territorio: 'Madrás · Bielefeld · Buenos Aires',
    nodosCount: 6,
    fuenteChip: 'Wikidata · R2 Curado',
    destacada: false,
    imagenUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/entidades/Q457933.webp',
    imagenAlt: 'Retrato de S. R. Ranganathan, creador de la Clasificación Colonada (PMEST)',
    imagenCredito: 'CC BY-SA 4.0 / Wikimedia · R2',
    imagenesGaleria: [
      {
        url: 'https://storage.thegreatpuzzleproject.com/vault-media/entidades/Q457933.webp',
        alt: 'S. R. Ranganathan, matemático y bibliotecario indio',
        credito: 'CC BY-SA 4.0 / Wikimedia · R2',
      },
      {
        url: 'https://storage.thegreatpuzzleproject.com/vault-media/entidades/Q57238.webp',
        alt: 'Niklas Luhmann, sociólogo y teórico del Zettelkasten',
        credito: 'CC BY-SA 4.0 / Wikimedia · R2',
      },
    ],
    href: '/atlas/sala/epistemologia-de-la-clasificacion',
    estado: 'interactiva',
  },
];

export function getAtlasSalaBySlug(slug: string): AtlasSalaItem | undefined {
  return ATLAS_SALAS_CATALOG.find((s) => s.slug === slug);
}
