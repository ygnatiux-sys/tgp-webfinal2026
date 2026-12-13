// src/data/magazineCatalog.ts
export interface MagazinePage {
  folio: string;
  tag: string;
  title: string;
  subtitle: string;
  excerpt: string;
  body: string;
  imageUrl: string;
  imageCaption: string;
  imageCredit: string;
  date: string;
  slug: string;
  readingTime: string;
}

export const GOBEKLI_PAGES: MagazinePage[] = [
  {
    folio: '01',
    tag: 'FOLIO I · EL ORIGEN SAGRADO',
    title: 'Göbekli Tepe',
    subtitle: 'El santuario antes del tiempo',
    excerpt: 'Doce mil años antes de que los primeros faraones pusieran la primera piedra, manos anónimas esculpieron pilares de caliza de seis toneladas en las colinas de Anatolia. Göbekli Tepe no es solo el templo más antiguo del mundo: es la evidencia de que la religión antecede a la agricultura.',
    body: 'En 1994, el arqueólogo Klaus Schmidt llegó a una colina ondulada que los lugareños llamaban la montaña con ombligo. Lo que encontró bajo la superficie reescribió los manuales de prehistoria. Göbekli Tepe reveló un complejo de al menos veinte recintos circulares con pilares en forma de T de hasta cinco metros y dieciséis toneladas.\n\nPara levantar estas estructuras se necesitaron cientos de personas coordinadas durante generaciones. Pero no hay rastros de vivienda permanente: Göbekli Tepe era un destino ritual periódico.',
    imageUrl: 'https://storage.thegreatpuzzleproject.com/vault-media/1792044290145-53f05a9f.webp',
    imageCaption: 'Recinto C de Göbekli Tepe, ca. 9500 a.C. Los pilares centrales representan figuras antropomorfas estilizadas.',
    imageCredit: 'Archaeological survey, southeast Anatolia',
    date: '3 septiembre 2026',
    slug: 'gobekli-tepe',
    readingTime: '6 min'
  },
  {
    folio: '02',
    tag: 'FOLIO II · LA ARQUITECTURA CÓSMICA',
    title: 'La Geometría de lo Sagrado',
    subtitle: 'Estratigrafía del décimo milenio',
    excerpt: 'Bajo la colina se entrelazan al menos veinte círculos concéntricos de piedra. Cada recinto fue deliberadamente enterrado tras siglos de uso ceremonial, como si la clausura del templo fuera tan sagrada como su consagración.',
    body: 'La precisión geométrica de los recintos A, B, C y D sugiere alineaciones astronómicas con Sirio y las Pléyades. Los constructores del Neolítico Precerámico no solo dominaban la extracción megalítica, sino un calendario ritual vinculado a los ciclos celestes y a la memoria colectiva.',
    imageUrl: 'https://storage.thegreatpuzzleproject.com/vault-media/1792044304672-7a6c3054.webp',
    imageCaption: 'Excavación general del recinto megalítico principal con estructuras circulares de soporte.',
    imageCredit: 'Deutsches Archäologisches Institut',
    date: '3 septiembre 2026',
    slug: 'gobekli-tepe/estratigrafia',
    readingTime: '4 min'
  },
  {
    folio: '03',
    tag: 'FOLIO III · EL BESTIARIO TOTÉMICO',
    title: 'El Umbral Simbólico',
    subtitle: 'Relieves en el corazón de la caliza',
    excerpt: 'Leopardos, buitres sin cabeza, zorros y escorpiones pueblan la superficie de los monolitos. No son meras decoraciones cinegéticas: representan el umbral mítico entre los cazadores y el más allá.',
    body: 'En las culturas chamánicas de Anatolia, el buitre es el psicopompo que transporta el alma de los difuntos hacia el firmamento. Los pilares de Göbekli Tepe son monolitos personificados: brazos estilizados doblados hacia el cinturón y manos talladas en bajo relieve protegiendo el centro del mundo.',
    imageUrl: 'https://storage.thegreatpuzzleproject.com/vault-media/1792044305548-4e99d2aa.webp',
    imageCaption: 'Pilar con grabado zoomorfo de leopardo y relieves de la fauna pleistocénica.',
    imageCredit: 'Şanlıurfa Museum Collection',
    date: '3 septiembre 2026',
    slug: 'gobekli-tepe/simbologia',
    readingTime: '5 min'
  }
];

export const POMPEYA_PAGES: MagazinePage[] = [
  {
    folio: '01',
    tag: 'FOLIO I · LA CATÁSTROFE Y LA ROCA',
    title: 'Pompeya y el Vesubio',
    subtitle: 'La paradoja de la piedra y la eternidad',
    excerpt: 'Bajo el manto de cenizas del 79 d.C., una civilización quedó petrificada en un diálogo suspendido entre la fragilidad humana y la fuerza geológica.',
    body: 'En el otoño del 79 d.C., el Vesubio despertó con una fuerza descomunal. La lluvia de piedra pómez y los flujos piroclásticos sellaron una ciudad viva en el cenit de su dinamismo comercial y artístico.\n\nPompeya no es solo una ruina: es una fotografía geológica tridimensional de la vida romana cotidiana, donde los frescos aún respiran con el rojo cinabrio intacto.',
    imageUrl: 'https://storage.thegreatpuzzleproject.com/vault-media/magazine/pompeya-y-el-vesubio/vesuvius-from-pompeii-hires-version-2png.webp',
    imageCaption: 'El cono del Vesubio recortado contra el horizonte desde el Foro civil de Pompeya.',
    imageCredit: 'Archivo TGP Vault / Wikimedia Commons',
    date: '3 septiembre 2026',
    slug: 'pompeya/vesubio',
    readingTime: '5 min'
  },
  {
    folio: '02',
    tag: 'FOLIO II · LA INTIMIDAD EN LOS MUROS',
    title: 'El Cuarto Estilo Pompeyano',
    subtitle: 'Mitos, dioses y pasiones cotidianas',
    excerpt: 'Los muros domésticos y los espacios públicos se transformaron en complejas arquitecturas ilusionistas. Desde los cultos a Príapo e Isis hasta los frescos del Lupanar, la sexualidad y la religión convivían sin la censura moderna.',
    body: 'El arte pompeyano del Cuarto Estilo desafía la rigidez del mármol. En las casas de los Vettii y del Fauno, los pintores anónimos crearon perspectivas fantásticas y representaciones mitológicas que servían tanto de talismanes apotropaicos como de manifiestos de estatus.\n\nCada pigmento extraído de minerales orientales testimonia las vastas redes comerciales del Mediterráneo antiguo.',
    imageUrl: 'https://storage.thegreatpuzzleproject.com/vault-media/1792044239172-978b4dc7.webp',
    imageCaption: 'Fresco de Pirítoo e Hipodamía recibiendo el homenaje de los centauros, Museo Arqueológico Nacional de Nápoles.',
    imageCredit: 'MANN Collection / Dominio Público',
    date: '3 septiembre 2026',
    slug: 'pompeya/frescos',
    readingTime: '4 min'
  },
  {
    folio: '03',
    tag: 'FOLIO III · LA ESTRATIGRAFÍA DEL OLVIDO',
    title: 'El Silencio de la Ceniza',
    subtitle: 'Memoria preservada por la destrucción',
    excerpt: 'La misma capa piroclástica que aniquiló la vida preservó las cartas, los grafitis electorales, las recetas de cocina y los moldes de yeso de los últimos habitantes.',
    body: 'La paradoja de Pompeya es que su supervivencia histórica dependió de su destrucción total. Mientras el resto del Imperio Romano se degradó por el expolio medieval y las sucesivas reconstrucciones, Pompeya quedó detenida en una cápsula hermética.\n\nCaminar hoy por la Vía de la Abundancia es escuchar los ecos de una conversación interrumpida hace dos mil años.',
    imageUrl: 'https://storage.thegreatpuzzleproject.com/vault-media/1792044252228-f6d01134.webp',
    imageCaption: 'Estructuras ornamentales con iconografía isíaca en las domus de Pompeya.',
    imageCredit: 'Parco Archeologico di Pompei',
    date: '3 septiembre 2026',
    slug: 'pompeya/memoria',
    readingTime: '4 min'
  }
];

export const ALEJANDRIA_PAGES: MagazinePage[] = [
  {
    folio: '01',
    tag: 'FOLIO I · LA UTOPÍA EPISTEMOLÓGICA',
    title: 'La Biblioteca de Alejandría',
    subtitle: 'El sueño del conocimiento universal',
    excerpt: 'El intento más ambicioso de la antigüedad por concentrar todo el saber del mundo conocido en un solo espacio sagrado de papiros y filosofía.',
    body: 'En la desembocadura del Nilo, los Ptolomeos no erigieron un mero archivo, sino un palacio del pensamiento. Los navíos que fondeaban en el puerto eran obligados a entregar cualquier manuscrito para ser copiado con fervor.\n\nAlejandría demostró que el saber no es una acumulación pasiva, sino una arquitectura activa que conecta civilizaciones.',
    imageUrl: 'https://storage.thegreatpuzzleproject.com/vault-media/1792044852021-861c97cb.webp',
    imageCaption: 'Reconstrucción histórica del interior de la Gran Biblioteca de Alejandría.',
    imageCredit: 'Archivo Histórico Clásico / Wikimedia Commons',
    date: 'Agosto 2026',
    slug: 'alejandria/origen',
    readingTime: '5 min'
  },
  {
    folio: '02',
    tag: 'FOLIO II · EL MAPA DEL SABER',
    title: 'Calímaco y los Pinakes',
    subtitle: 'La invención de la memoria clasificada',
    excerpt: 'Al ordenar miles de rollos por disciplinas, Calímaco inventó el catálogo bibliográfico y demostró que pensar es clasificar y conectar fragmentos dispersos.',
    body: 'En las salas del Museo alejandrino, Eratóstenes calculó la circunferencia de la Tierra con una vara y una sombra, mientras Euclides sistematizaba la geometría del espacio.\n\nAquel centro del mundo helénico fue la cuna donde la ciencia moderna aprendió a formular sus preguntas cardinales.',
    imageUrl: 'https://storage.thegreatpuzzleproject.com/vault-media/1792044929055-b1b217fb.webp',
    imageCaption: 'Atardecer sobre las aguas del Mediterráneo oriental frente al antiguo Faro de Alejandría.',
    imageCredit: 'Wikimedia Commons · Dominio Público',
    date: 'Agosto 2026',
    slug: 'alejandria/pinakes',
    readingTime: '4 min'
  },
  {
    folio: '03',
    tag: 'FOLIO III · LA MEMORIA ROTA',
    title: 'El Mito del Fuego',
    subtitle: 'La disolución del diálogo entre los siglos',
    excerpt: 'Más allá de la leyenda del incendio dramático, la biblioteca se desvaneció lentamente en el polvo del abandono, recordándonos que el saber muere cuando se deja de leer.',
    body: 'La pérdida de Alejandría nos legó una advertencia indeleble para la era digital: ningún servidor ni soporte físico es invulnerable al olvido institucional si se quiebra la voluntad de preservar el sentido colectivo.',
    imageUrl: 'https://storage.thegreatpuzzleproject.com/vault-media/1792044290145-53f05a9f.webp',
    imageCaption: 'Monolito megalítico evocador de las primeras inscripciones de la memoria humana.',
    imageCredit: 'The Great Puzzle Project Archive',
    date: 'Agosto 2026',
    slug: 'alejandria/olvido',
    readingTime: '4 min'
  }
];

export const TANOS_PAGES: MagazinePage[] = [
  {
    folio: '01',
    tag: 'FOLIO I · EL EXILIO LÍRICO',
    title: 'Gian Franco Pagliaro',
    subtitle: 'La voz rebelde de la balada italo-porteña',
    excerpt: 'Llegado de Nápoles a Buenos Aires a los 15 años, Pagliaro convirtió el dolor del desarraigo y la épica de la libertad en himnos que definieron a dos generaciones.',
    body: 'Ganador del IV Festival Buenos Aires de la Canción con «Las cosas que me alejan de ti», Gian Franco Pagliaro nunca aceptó ser un mero cantor de baladas complacientes. Con «Yo te nombro, Libertad» desafió la censura y fundó una poética ítalo-argentina sin precedentes.',
    imageUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80',
    imageCaption: 'Sesión discográfica en los estudios de grabación de Buenos Aires, circa 1974.',
    imageCredit: 'Archivo Fonográfico Rioplatense / TGP Hemeroteca',
    date: 'Septiembre 2026',
    slug: 'los-ultimos-tanos/pagliaro',
    readingTime: '5 min'
  },
  {
    folio: '02',
    tag: 'FOLIO II · LA NOSTALGIA DE SANREMO',
    title: 'Nicola Di Bari',
    subtitle: 'El vagabundo que conquistó el Río de la Plata',
    excerpt: 'Doble ganador consagrado del Festival de Sanremo, Nicola Di Bari encontró en Argentina su segundo hogar espiritual, donde sus vinilos de RCA batieron récords de venta.',
    body: 'Temas como «El corazón es un gitano», «Los días del arco iris» y «Lisa de los ojos azules» sonaron en los tocadiscos Winco de millones de hogares. Su timbre desgarrado sintetizaba la melancolía del sur italiano trasladada a la pampa húmeda.',
    imageUrl: 'https://images.unsplash.com/photo-1461360370896-922624d12aa1?auto=format&fit=crop&w=1200&q=80',
    imageCaption: 'Presentación en vivo televisada en Canal 9 Libertad, Buenos Aires.',
    imageCredit: 'Colección Revistas Radiolandia / Archivo TGP',
    date: 'Septiembre 2026',
    slug: 'los-ultimos-tanos/di-bari',
    readingTime: '4 min'
  },
  {
    folio: '03',
    tag: 'FOLIO III · LA REVOLUCIÓN DEL CANTO',
    title: 'Domenico Modugno',
    subtitle: 'La tempestad mediterránea en el Luna Park',
    excerpt: 'Con los brazos abiertos hacia el cielo, Modugno demolió la tradición estática del bel canto. Sus visitas a Buenos Aires colmaron estadios y teatros.',
    body: 'Cuando Modugno entonó «Nel blu dipinto di blu» y «La distancia es como el viento» frente al público porteño, selló un pacto cultural indestructible. Esta edición documenta las cintas maestras y programas de mano de su histórica serie de conciertos.',
    imageUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
    imageCaption: 'Domenico Modugno dirigiendo la orquesta en su gira sudamericana.',
    imageCredit: 'Hemeroteca Editorial TGP',
    date: 'Septiembre 2026',
    slug: 'los-ultimos-tanos/modugno',
    readingTime: '6 min'
  },
  {
    folio: '04',
    tag: 'FOLIO IV · EL POETA DE LA CANCIÓN',
    title: 'Franco Simone',
    subtitle: 'La poesía intimista que musicalizó el continente',
    excerpt: 'Autor de «Paisaje» y «Respiro», Franco Simone tradujo la sensibilidad lírica del Salento a melodías que ingresaron para siempre en el cancionero popular latinoamericano.',
    body: 'Su voz inconfundible y su rigor literario lo distanciaron de la música ligera. Simone compuso álbumes enteros en español grabados con los mejores músicos de sesión de Sudamérica, consolidando el puente dorado entre Roma y Buenos Aires.',
    imageUrl: 'https://images.unsplash.com/photo-1520523839898-50712b4d7c36?auto=format&fit=crop&w=1200&q=80',
    imageCaption: 'Tapa del vinilo LP promocional editado en Argentina, 1978.',
    imageCredit: 'Bóveda Sonora TGP Vault',
    date: 'Septiembre 2026',
    slug: 'los-ultimos-tanos/franco-simone',
    readingTime: '4 min'
  }
];

export const BUDAS_PAGES: MagazinePage[] = [
  {
    folio: '01',
    tag: 'FOLIO I · EL COLOSO DEL RÍO MIN',
    title: 'El Gran Buda de Leshan',
    subtitle: 'Setenta y un metros tallados en la roca viva de Sichuan',
    excerpt: 'En la confluencia de tres ríos turbulentos, el monje Hai Tong inició en el 713 d.C. una de las hazañas escultóricas más imponentes de la humanidad: vaciar un acantilado de arenisca roja para apaciguar las aguas.',
    body: 'Durante noventa años, miles de canteros tallaron la ladera del monte Lingyun. Los escombros extraídos fueron arrojados al cauce del río Min, alterando las corrientes y volviendo navegable un paso fluvial mortal.\n\nEl Gran Buda de Leshan no solo representa a Maitreya con una serenidad monumental de 71 metros: sus orejas de madera de siete metros y un sofisticado sistema de drenaje interno invisible han evacuado las lluvias monzónicas durante más de mil doscientos años.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/18/Leshan_Giant_Buddha_-_Sichuan.jpg/1280px-Leshan_Giant_Buddha_-_Sichuan.jpg',
    imageCaption: 'El Gran Buda de Leshan tallado en el acantilado frente al río Min, Sichuan, China.',
    imageCredit: 'Wikimedia Commons · CC BY-SA 4.0',
    date: 'Octubre 2026',
    slug: 'los-budas-gigantes-de-asia/leshan',
    readingTime: '6 min'
  },
  {
    folio: '02',
    tag: 'FOLIO II · EL VACÍO DE LA MEMORIA',
    title: 'Los Budas de Bamiyán',
    subtitle: 'El eco sincretista en la Ruta de la Seda',
    excerpt: 'Tallados en el siglo VI en las paredes del valle de Bamiyán, estos gigantes representaban la cumbre del arte greco-budista de Gandhara antes de su trágica destrucción en 2001.',
    body: 'Durante siglos, peregrinos y caravanas de la Ruta de la Seda contemplaron a los dos colosos de 38 y 55 metros recortados contra las montañas del Hindu Kush. Pintados originalmente con pigmentos de cinabrio y lapislázuli, combinaban las túnicas helénicas con el misticismo del canon budista.\n\nHoy, sus nichos vacíos se han convertido en un monumento aún más elocuente: la presencia imborrable de la memoria frente a la furia iconoclasta.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/Buddha_of_Bamiyan_1963.jpg/1280px-Buddha_of_Bamiyan_1963.jpg',
    imageCaption: 'Fotografía histórica de 1963 que documenta el Buda mayor de Bamiyán antes de su demolición.',
    imageCredit: 'UNESCO Historical Archive / Dominio Público',
    date: 'Octubre 2026',
    slug: 'los-budas-gigantes-de-asia/bamiyan',
    readingTime: '5 min'
  },
  {
    folio: '03',
    tag: 'FOLIO III · LA ESCALA DEL ABSOLUTO',
    title: 'El Buda del Templo de la Primavera',
    subtitle: 'Ciento veintiocho metros de cobre en las colinas de Henan',
    excerpt: 'Erigido sobre un pedestal de loto de veinte metros, el coloso de Zhaocun personifica a Vairochana en una escala que desafía el horizonte y la percepción humana.',
    body: 'Con una altura total de 208 metros incluyendo el monasterio base y compuesta por más de mil cien piezas de cobre fundido, esta efigie fue la respuesta del siglo XXI al anhelo milenario de monumentalidad.\n\nEn la tradición mahayana, Vairochana es el Buda cósmico cuya luz penetra todos los reinos de la existencia. La escala no busca abrumar, sino empequeñecer el ego del observador ante la inmensidad del cosmos.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4b/Spring_Temple_Buddha%2C_September_2008.jpg/1280px-Spring_Temple_Buddha%2C_September_2008.jpg',
    imageCaption: 'El Buda del Templo de la Primavera elevándose sobre el valle de Lushan en Henan.',
    imageCredit: 'Wikimedia Commons · CC BY-SA 3.0',
    date: 'Octubre 2026',
    slug: 'los-budas-gigantes-de-asia/foquan',
    readingTime: '4 min'
  },
  {
    folio: '04',
    tag: 'FOLIO IV · EL BRONCE SILENCIOSO',
    title: 'El Gran Daibutsu de Kamakura',
    subtitle: 'El templo al aire libre esculpido por el tsunami de 1498',
    excerpt: 'Fundido en bronce en 1252 dentro de un templo de madera que fue arrasado por olas y tifones, el Daibutsu de Amida permanece impasible a cielo abierto desde hace más de quinientos años.',
    body: 'Con noventa y tres toneladas de aleación de bronce y trece metros de altura, el Buda de Kamakura encarna la doctrina de la Tierra Pura en el periodo Kamakura.\n\nEl templo original fue destruido por tifones en 1334 y 1369, y definitivamente borrado por el gran tsunami de Meio en 1498. La estatua sobrevivió al agua y al viento, convirtiendo el cielo y las montañas circundantes en su santuario definitivo.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Kotoku-in_Kamakura_Daibutsu.jpg/1280px-Kotoku-in_Kamakura_Daibutsu.jpg',
    imageCaption: 'El Daibutsu de Kotoku-in en Kamakura, bronce monumental al aire libre.',
    imageCredit: 'Wikimedia Commons · Dominio Público',
    date: 'Octubre 2026',
    slug: 'los-budas-gigantes-de-asia/kamakura',
    readingTime: '5 min'
  }
];

export const MAGAZINES_DATABASE: Record<string, MagazinePage[]> = {
  'gobekli-tepe': GOBEKLI_PAGES,
  'test': GOBEKLI_PAGES,
  'pompeya': POMPEYA_PAGES,
  'pompeya-vesubio': POMPEYA_PAGES,
  'biblioteca-alejandria': ALEJANDRIA_PAGES,
  'viewer': ALEJANDRIA_PAGES,
  'los-ultimos-tanos': TANOS_PAGES,
  'grandes-enigmas': GOBEKLI_PAGES,
  'la-curva-moderna': POMPEYA_PAGES,
  'los-budas-gigantes-de-asia': BUDAS_PAGES,
};

export function getMagazinePages(id?: string): MagazinePage[] {
  if (!id) return GOBEKLI_PAGES;
  return MAGAZINES_DATABASE[id] || GOBEKLI_PAGES;
}

export function getMagazineStaticPaths() {
  return [
    { params: { id: 'test' } },
    { params: { id: 'viewer' } },
    { params: { id: 'draft' } },
    { params: { id: 'draft_id' } },
    { params: { id: 'gobekli-tepe' } },
    { params: { id: 'pompeya' } },
    { params: { id: 'pompeya-vesubio' } },
    { params: { id: 'biblioteca-alejandria' } },
    { params: { id: 'los-ultimos-tanos' } },
    { params: { id: 'grandes-enigmas' } },
    { params: { id: 'la-curva-moderna' } },
    { params: { id: 'los-budas-gigantes-de-asia' } },
  ];
}

