/**
 * src/data/trivia/imhotep-codex-wiki.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Fork 3 · Datos estructurados del Códice / Ebook de Imhotep (.md + Fotos Wikimedia).
 * Alimenta tanto la página dedicada `/digitables/codice-imhotep/` como el Drawer
 * Lector in-game que se abre al pisar las Estelas Epigráficas (`?`) en los 12 niveles.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface CodexChapter {
  chapterNumber: number;
  roman: string;
  levelId: number;
  title: string;
  era: string;
  imageUrl: string;
  wikiCredit: string;
  license: string;
  historicalBody: string;
  huntKey: string;
}

export const IMHOTEP_CODEX_CHAPTERS: CodexChapter[] = [
  {
    chapterNumber: 1,
    roman: 'I',
    levelId: 1,
    title: 'El Patio de las Seis Gradas (Saqqara)',
    era: 'III Dinastía (~2650 a. C.) · Arquitecto Imhotep',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304804234-11cf9681.webp',
    wikiCredit: 'Charlesjsharp · Wikimedia Commons (Saqqara_pyramid_ver_2.jpg)',
    license: 'CC BY-SA 4.0',
    historicalBody:
      'Bajo el reinado de Djoser (Zoser), el canciller y arquitecto Imhotep sustituyó por primera vez el adobe por sillares de piedra caliza tallada. Lo que comenzó como una mastaba cuadrada fue ampliado en 6 gradas superpuestas hasta alcanzar 62 metros de altura.',
    huntKey:
      'El muro perimetral de Saqqara tenía 14 puertas falsas y un único acceso real al sudeste. Recolectá primero los escarabajos del ala norte antes de bajar por la galería oriental hacia el Sarcófago.'
  },
  {
    chapterNumber: 2,
    roman: 'II',
    levelId: 2,
    title: 'La Estrella Circumpolar y los Sellos de Ra y Anubis',
    era: 'IV Dinastía (~2560 a. C.) · Astronomía de Orientación',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304805289-b58a20d0.webp',
    wikiCredit: 'Ricardo Liberato · Wikimedia Commons (All_Gizah_Pyramids.jpg)',
    license: 'CC BY-SA 2.0',
    historicalBody:
      'Los arquitectos del Antiguo Reino alineaban los corredores descendentes hacia el Norte verdadero observando las estrellas circumpolares («las Imperecederas», como Thuban en Draco). Mientras el Sello Dorado de Ra rige el curso solar, el Sello Azul de Anubis abre las cámaras de embalsamamiento.',
    huntKey:
      'Apuntá siempre primero al Norte: usá tu primer Sello Dorado (Y) en la cámara superior norte. Allí recuperarás el Sello Azul (b) y un segundo Sello Dorado para abrir el resto del santuario sin quedarte encerrado.'
  },
  {
    chapterNumber: 3,
    roman: 'III',
    levelId: 3,
    title: 'El Dique de Menes y la Hidráulica del Nilo',
    era: 'Antiguo Reino · Canales de Transporte Lítico',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304806188-6137d741.webp',
    wikiCredit: 'Nina Aldin Thune · Wikimedia Commons (Kheops-Pyramid.jpg)',
    license: 'CC BY-SA 2.5',
    historicalBody:
      'En las canteras de Guiza y Tura, los bloques de caliza y granito llegaban desde los muelles de inundación a través de canales artificiales excavados en la roca madre hasta el pie mismo de las calzadas procesionales.',
    huntKey:
      'Empujá los 3 sillares de piedra caliza (*) en vertical directa hacia abajo dentro del canal del Nilo (~) para formar 3 puentes de piedra (+). Nunca empujes un sillar contra una pared lateral.'
  },
  {
    chapterNumber: 4,
    roman: 'IV',
    levelId: 4,
    title: 'El Guardián del Serdab y el Sello Eterno de Osiris',
    era: 'III Dinastía · Cámara del Ka de Zoser',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304804234-11cf9681.webp',
    wikiCredit: 'Charlesjsharp · Wikimedia Commons (Saqqara_pyramid_ver_2.jpg)',
    license: 'CC BY-SA 4.0',
    historicalBody:
      'Adosado al flanco norte de la pirámide de Zoser se halla el Serdab, una cámara cerrada donde la estatua del Ka real observa el cielo septentrional a través de dos mirillas perforadas a 17 grados de inclinación.',
    huntKey:
      'A diferencia de los sellos oro, azul y rojo (que se gastan al usarse), el Sello Verde de Osiris (g) es eterno y no se consume. Tomalo primero y esperá en los nichos laterales a que pase la Momia Patrulla.'
  },
  {
    chapterNumber: 5,
    roman: 'V',
    levelId: 5,
    title: 'El Manto Espejado de las Canteras de Tura',
    era: 'IV Dinastía · Revestimiento Calizo de Kefrén',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304734756-d2f41da6.webp',
    wikiCredit: 'Nitai Galili · Wikimedia Commons (Pyramid_of_Khafre_Giza_Egypt_in_2015_2.jpg)',
    license: 'CC BY-SA 3.0',
    historicalBody:
      'Las pirámides estaban revestidas con bloques de piedra caliza blanca de Tura pulidos hasta brillar como un espejo bajo el sol, con juntas inferiores a 0,5 milímetros que aún sobreviven en la cúspide de Kefrén.',
    huntKey:
      'Sobre el Mármol Pulido (=) resbalarás en línea recta hasta el próximo tope. Entrá por la galería izquierda para recoger el Bastón de Equilibrio (3): con él equipado podrás caminar sobre el mármol sin patinar.'
  },
  {
    chapterNumber: 6,
    roman: 'VI',
    levelId: 6,
    title: 'Las Aguas Freáticas del Osireion de Abidos',
    era: 'Arquitectura Megalítica Subterránea · Abidos',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304730974-e22ca257.webp',
    wikiCredit: 'Olaf Tausch · Wikimedia Commons (Osireion_at_Abydos.jpg)',
    license: 'CC BY 3.0',
    historicalBody:
      'Quince metros bajo el nivel del templo de Seti I en Abidos yace el Osireion: un recinto de pilares monolíticos de granito rosado de 100 toneladas que rodea una isla ritual rodeada por aguas freáticas del Nilo.',
    huntKey:
      'Empujá el sillar inicial al agua para cruzar al islote oeste y equipar las Sandalias de Papiro (1). Con las Sandalias podrás caminar libremente sobre toda la laguna del Osireion.'
  },
  {
    chapterNumber: 7,
    roman: 'VII',
    levelId: 7,
    title: 'Los Tapones de Granito y la Gran Galería',
    era: 'IV Dinastía · Ingeniería Interna de Keops',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304807351-efd2da76.webp',
    wikiCredit: "Berthold Werner · Wikimedia Commons (Menkaure's_pyramid.jpg)",
    license: 'CC BY-SA 3.0',
    historicalBody:
      'La Gran Galería de Keops (47 m de largo y 8,5 m de alto con bóveda por aproximación de hiladas) alojaba los bloques-tapón de granito que sellaron el Corredor Ascendente tras el funeral real.',
    huntKey:
      'Empujá el sillar de piedra caliza (*) hasta dejarlo apoyado encima de la Placa de Presión de bronce (o): eso mantendrá abiertas todas las Compuertas (T) hacia las cámaras laterales.'
  },
  {
    chapterNumber: 8,
    roman: 'VIII',
    levelId: 8,
    title: 'El Juicio de Maat y los Cuatro Hijos de Horus',
    era: 'Ritual de las Cuatro Cámaras Canópicas',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304806188-6137d741.webp',
    wikiCredit:
      'MusikAnimal · Wikimedia Commons (Giza_Plateau_-_Great_Sphinx_with_Pyramid_of_Khafre_in_background.JPG)',
    license: 'CC BY-SA 4.0',
    historicalBody:
      'En la psicostasia ante la pluma de Maat, los cuatro puntos cardinales del sarcófago quedan custodiados por los Cuatro Hijos de Horus (Imsety, Hapi, Duamutef y Qebehsenuef), cada uno asociado a un sello de color.',
    huntKey:
      'Secuencia ritual exacta para no quedarte sin llaves: 1° Puerta Verde (Osiris G) → 2° Puerta Dorada (Ra Y) → 3° Puerta Azul (Anubis B) → 4° Puerta Roja (Seth R).'
  },
  {
    chapterNumber: 9,
    roman: 'IX',
    levelId: 9,
    title: 'Los Conductos Estelares de Orión y Sirio',
    era: 'IV Dinastía · Conductos Astronómicos de la Cámara del Rey',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304805289-b58a20d0.webp',
    wikiCredit: 'Ricardo Liberato · Wikimedia Commons (All_Gizah_Pyramids.jpg)',
    license: 'CC BY-SA 2.0',
    historicalBody:
      'Desde la Cámara del Rey y de la Reina parten cuatro conductos de ~20×20 cm que atraviesan el núcleo de la Gran Pirámide apuntando hacia el Cinturón de Orión (Alnitak) y Sirio al sur, y hacia Thuban al norte.',
    huntKey:
      'Los Portales Estelares de Orión (O) te teletransportan al siguiente portal conservando tu dirección de marcha. Entrá al portal central moviéndote hacia la Derecha (Este →) o Abajo (Sur ↓) para salir en terreno seguro.'
  },
  {
    chapterNumber: 10,
    roman: 'X',
    levelId: 10,
    title: 'La Antorcha de Belzoni y la Arena Ardiente de Seth',
    era: '2 de Marzo de 1818 · Apertura de la Cámara de Kefrén',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304734756-d2f41da6.webp',
    wikiCredit: 'Nitai Galili · Wikimedia Commons (Pyramid_of_Khafre_Giza_Egypt_in_2015_2.jpg)',
    license: 'CC BY-SA 3.0',
    historicalBody:
      'Tras calcular el desplazamiento de la entrada superior respecto del eje axial, el explorador italiano Giovanni Battista Belzoni penetró con antorchas hasta la cámara sepulcral de Kefrén en marzo de 1818.',
    huntKey:
      'En esta sala con niebla de antorcha, no pises las Brasas de Seth (^) todavía: bajá primero al rincón sudoeste (abajo a la izquierda) para equipar el Amuleto Solar de Ra (2) y cruzar el fuego sin daño.'
  },
  {
    chapterNumber: 11,
    roman: 'XI',
    levelId: 11,
    title: 'La Proporción 3:4:5 y la Danza de los Guardianes',
    era: 'Geometría Sagrada · Triángulo Egipcio de Doce Nudos',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304808377-3140eefa.webp',
    wikiCredit: 'Vyacheslav Argenberg · Wikimedia Commons (Pyramid_of_Menkaure.jpg)',
    license: 'CC BY 4.0',
    historicalBody:
      'La pendiente de 53° 10′ de Kefrén materializa el triángulo rectángulo 3-4-5, trazado por los estiradores de cuerda (Harpedonaptai) para fijar ángulos rectos perfectos sobre la roca madre.',
    huntKey:
      'Recogé las Sandalias de Papiro (1) arriba y el Bastón de Equilibrio (3) abajo; luego empujá el sillar sobre la placa de presión (o) para abrir las Compuertas de Bronce (T) del santuario central.'
  },
  {
    chapterNumber: 12,
    roman: 'XII',
    levelId: 12,
    title: 'El Archivo Oculto de Hemiunu (Cámara Suprema)',
    era: 'IV Dinastía · Cámaras de Descarga de la Gran Pirámide',
    imageUrl:
      'https://storage.thegreatpuzzleproject.com/vault-media/1795304806188-6137d741.webp',
    wikiCredit: 'Nina Aldin Thune · Wikimedia Commons (Kheops-Pyramid.jpg)',
    license: 'CC BY-SA 2.5',
    historicalBody:
      'En las cinco cámaras de descarga de granito sobre la Cámara del Rey se conservaron los únicos cartuchos en ocre rojo pintados por las cuadrillas de obreros («Los Amigos de Khufu»), testimonio vivo de la obra de Hemiunu.',
    huntKey:
      'Gran Final: Equipá las 3 Reliquias en el ala izquierda (Sandalias 1, Amuleto 2 y Bastón 3), tomá el Sello Eterno de Osiris (g) en el centro y usá el Portal de Orión (O) para reunir los 6 escarabajos finales.'
  }
];
