// src/scripts/revista/revistaContent.ts

export interface MoaiStory {
  title: string;
  lines: string;
  era: string;
  site: string;
  quote: string;
}

export interface DefaultMagazineImage {
  id: string;
  title: string;
  cleanTitle: string;
  url: string;
  thumbUrl: string;
  author: string;
  license: string;
  licenseShortName?: string;
  width: number;
  height: number;
}

// Relatos arqueológicos pre-generados de alta calidad para los 12 Moáis
export const MOAI_STORIES: MoaiStory[] = [
  {
    title: "La Cantera Dormida de Rano Raraku",
    lines: "En las laderas escarpadas del cráter volcánico, decenas de figuras yacen todavía adheridas a la roca madre, como si los escultores hubiesen abandonado los cinceles de basalto en una sola noche de tempestad. Las cuencas vacías aguardan el coral que nunca llegó a coronarlas.",
    era: "Siglo XIII - XVI d.C.",
    site: "Rano Raraku, Isla de Pascua",
    quote: "El cráter no es una ruina: es una fábrica petrificada de antepasados."
  },
  {
    title: "El Santuario Mayor de Ahu Tongariki",
    lines: "Quince colosos alineados de espaldas al océano protegen el asentamiento ancestral. Es la mayor plataforma ceremonial de toda la Polinesia oriental, restaurada bloque a bloque tras el maremoto sísmico de 1960.",
    era: "Fase Ahu Moai tardía",
    site: "Plataforma de Tongariki",
    quote: "Quince titanes custodian la tierra desde la línea de marea."
  },
  {
    title: "Cinceles de Basalto y Toba Volcánica",
    lines: "Cada escultura era desprendida de la ladera mediante socavones perimetrales excavados con 'toki'. El transporte sobre trineos de madera o la marcha bípeda con tracción de cuerdas sigue siendo uno de los mayores enigmas de la tecnología megalítica.",
    era: "Tecnología Megalítica Rapa Nui",
    site: "Cantera Interior",
    quote: "La piedra no se arrastraba: caminaba mediante cuerdas rituales."
  },
  {
    title: "El Moai Traspasado de Océano",
    lines: "Piezas singulares talladas en roca de grano fino que fueron trasladadas en fragatas decimonónicas hacia los museos de Europa, conservando las incisiones de las cuencas oculares y los petroglifos dorsales del culto al Hombre Pájaro.",
    era: "Colección Histórica del Pacífico",
    site: "Museo del Hombre, París",
    quote: "Desarraigado de su ahu, el monolito conserva el eco del Pacífico."
  },
  {
    title: "La Mirada que Contempla el Clan",
    lines: "Contrario al mito popular, los Moáis jamás miraron hacia el horizonte marino: sus ojos dirigen el 'Maná' —energía espiritual acumulada por los antepasados— hacia el corazón de las aldeas para bendecir las cosechas y la descendencia.",
    era: "Cosmología Polinésica",
    site: "Ladera Sur de la Isla",
    quote: "Su espalda frena el viento salino; su frente custodia la tribu."
  },
  {
    title: "El Testimonio de William Hodges (1774)",
    lines: "Durante el segundo viaje del Capitán James Cook a bordo del HMS Resolution, los grabadores británicos retrataron los primeros colosos derrumbados, registrando el cambio radical tras la crisis ecológica y las guerras civiles de clanes.",
    era: "Grabado Ilustrado del Siglo XVIII",
    site: "Expedición HMS Resolution",
    quote: "El grabado dieciochesco captura la caída de los antiguos dioses."
  },
  {
    title: "Moai Kavakava y Anatomía Esquelética",
    lines: "Las tallas antropomorfas con costillas prominentes y vientres hundidos representan a los espíritus de los ancestros hambrientos (Aku-Aku), guardianes domésticos de toromiro suspendidos del cuello de los jefes de linaje.",
    era: "Escultura Sagrada en Madera",
    site: "Madera de Toromiro",
    quote: "La delgadez del espíritu trasciende la corpulencia de la piedra."
  },
  {
    title: "La Cabeza Monumental de Vinapu",
    lines: "El rostro semienterrado en Vinapu exhibe una técnica de cantería ciclópea con uniones sin argamasa tan perfectas que inspiraron a Thor Heyerdahl sus hipótesis de contactos precolombinos entre el Titicaca y la Polinesia.",
    era: "Ahu Vinapu",
    site: "Costa Suroeste",
    quote: "Junturas tan herméticas que ni una brizna de hierba puede penetrar."
  },
  {
    title: "El Emisario en Papeete, Tahití",
    lines: "Testimonio del éxodo de reliquias oceánicas durante la era del caucho y las incursiones negreras en el Pacífico sur, erigido en la histórica hacienda de John Brander antes de su ingreso a los catálogos etnográficos.",
    era: "Archivo Fotográfico Siglo XIX",
    site: "Papeete, Tahití",
    quote: "Una estatua errante en los jardines coloniales de ultramar."
  },
  {
    title: "La Pendiente de los Rostros Enterrados",
    lines: "Las cabezas que asoman en las postales esconden torsos completos de hasta ocho metros bajo tierra, cubiertos por siglos de sedimentación pluvial y aluviones de ceniza volcánica compactada.",
    era: "Fase de Abandono Arqueológico",
    site: "Rano Raraku Exterior",
    quote: "La tierra ocultó el cuerpo para preservar la majestad del rostro."
  },
  {
    title: "Presencia en el Museo de Historia Natural",
    lines: "Monolitos estudiados bajo espectrometría de fluorescencia de rayos X para identificar la huella mineralógica exacta del flujo piroclástico del que fueron extraídos hace ochocientos años.",
    era: "Análisis Petrológico Moderno",
    site: "Exhibición Internacional",
    quote: "La geoquímica descifra las rutas que la tradición oral veló."
  },
  {
    title: "El Moai Peregrino y el Renacer Rapa Nui",
    lines: "Símbolo vivo de la memoria del pueblo Rapa Nui y de las demandas contemporáneas de repatriación cultural. Su silueta recortada contra el cielo austral sintetiza un milenio de resiliencia y soberanía.",
    era: "Patrimonio de la Humanidad UNESCO",
    site: "Ahu Tongariki",
    quote: "El patrimonio no es arqueología muerta: es raíz viva del pueblo."
  }
];

export const DEFAULT_MOAI_IMAGES: DefaultMagazineImage[] = [
  {
    id: "File:Moai_Rano_raraku.jpg",
    title: "Moai Rano raraku",
    cleanTitle: "Moai Rano raraku",
    url: "https://upload.wikimedia.org/wikipedia/commons/a/a2/Moai_Rano_raraku.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/Moai_Rano_raraku.jpg/1280px-Moai_Rano_raraku.jpg",
    author: "Aurbina",
    license: "Public domain",
    width: 1944,
    height: 2592
  },
  {
    id: "File:Ahu_Tongariki.jpg",
    title: "Ahu Tongariki",
    cleanTitle: "Ahu Tongariki",
    url: "https://upload.wikimedia.org/wikipedia/commons/7/72/Ahu_Tongariki.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/Ahu_Tongariki.jpg/1280px-Ahu_Tongariki.jpg",
    author: "Rivi",
    license: "CC BY-SA 3.0",
    width: 3008,
    height: 2000
  },
  {
    id: "File:Rano_Raraku_quarry.jpg",
    title: "Rano Raraku quarry",
    cleanTitle: "Rano Raraku quarry",
    url: "https://upload.wikimedia.org/wikipedia/commons/4/40/Rano_Raraku_quarry.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Rano_Raraku_quarry.jpg/1280px-Rano_Raraku_quarry.jpg",
    author: "Rivi",
    license: "CC BY-SA 3.0",
    width: 3008,
    height: 2000
  },
  {
    id: "File:Moai_in_crater_where_it_was_carved_on_Rapa_Nui.jpg",
    title: "Moai in crater where it was carved on Rapa Nui",
    cleanTitle: "Moai in crater where it was carved on Rapa Nui",
    url: "https://upload.wikimedia.org/wikipedia/commons/8/82/Moai_in_crater_where_it_was_carved_on_Rapa_Nui.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/82/Moai_in_crater_where_it_was_carved_on_Rapa_Nui.jpg/1280px-Moai_in_crater_where_it_was_carved_on_Rapa_Nui.jpg",
    author: "Mgiganteus1",
    license: "CC BY-SA 4.0",
    width: 4272,
    height: 2848
  },
  {
    id: "File:Moai_in_various_stages_of_completion_in_the_crater_quarry,_Rapa_Nui.jpg",
    title: "Moai in various stages of completion in the crater quarry, Rapa Nui",
    cleanTitle: "Moai in various stages of completion in the crater quarry, Rapa Nui",
    url: "https://upload.wikimedia.org/wikipedia/commons/6/67/Moai_in_various_stages_of_completion_in_the_crater_quarry%2C_Rapa_Nui.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/67/Moai_in_various_stages_of_completion_in_the_crater_quarry%2C_Rapa_Nui.jpg/1280px-Moai_in_various_stages_of_completion_in_the_crater_quarry%2C_Rapa_Nui.jpg",
    author: "Mgiganteus1",
    license: "CC BY-SA 4.0",
    width: 4272,
    height: 2848
  },
  {
    id: "File:Partially_carved_moai_abandoned_in_place,_Rapa_Nui.jpg",
    title: "Partially carved moai abandoned in place, Rapa Nui",
    cleanTitle: "Partially carved moai abandoned in place, Rapa Nui",
    url: "https://upload.wikimedia.org/wikipedia/commons/1/14/Partially_carved_moai_abandoned_in_place%2C_Rapa_Nui.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Partially_carved_moai_abandoned_in_place%2C_Rapa_Nui.jpg/1280px-Partially_carved_moai_abandoned_in_place%2C_Rapa_Nui.jpg",
    author: "Mgiganteus1",
    license: "CC BY-SA 4.0",
    width: 4272,
    height: 2848
  },
  {
    id: "File:Escultura_Rapa_Nui_(Moai)_A74353920250105.jpg",
    title: "Escultura Rapa Nui (Moai)",
    cleanTitle: "Escultura Rapa Nui (Moai)",
    url: "https://upload.wikimedia.org/wikipedia/commons/a/a7/Escultura_Rapa_Nui_%28Moai%29_A74353920250105.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Escultura_Rapa_Nui_%28Moai%29_A74353920250105.jpg/1280px-Escultura_Rapa_Nui_%28Moai%29_A74353920250105.jpg",
    author: "R. A. H.",
    license: "CC BY-SA 4.0",
    width: 3997,
    height: 4872
  },
  {
    id: "File:William_Hodges_002.jpg",
    title: "William Hodges (1774) - Monuments in Easter Island",
    cleanTitle: "William Hodges (1774) - Monuments in Easter Island",
    url: "https://upload.wikimedia.org/wikipedia/commons/6/6a/William_Hodges_002.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/William_Hodges_002.jpg/1280px-William_Hodges_002.jpg",
    author: "William Hodges",
    license: "Public domain",
    width: 2536,
    height: 1827
  },
  {
    id: "File:Moai_kavakava_1.jpg",
    title: "Moai kavakava",
    cleanTitle: "Moai kavakava",
    url: "https://upload.wikimedia.org/wikipedia/commons/7/7f/Moai_kavakava_1.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Moai_kavakava_1.jpg/1280px-Moai_kavakava_1.jpg",
    author: "Didier Descouens",
    license: "CC BY-SA 4.0",
    width: 2656,
    height: 4000
  },
  {
    id: "File:Moai_head_Vinapu_Easterisland.jpg",
    title: "Moai head Vinapu Easterisland",
    cleanTitle: "Moai head Vinapu Easterisland",
    url: "https://upload.wikimedia.org/wikipedia/commons/c/cb/Moai_head_Vinapu_Easterisland.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Moai_head_Vinapu_Easterisland.jpg/1280px-Moai_head_Vinapu_Easterisland.jpg",
    author: "Aurbina",
    license: "Public domain",
    width: 2848,
    height: 2136
  },
  {
    id: "File:Moai_at_Jardin_des_Plantes_Papeete_Tahiti.jpg",
    title: "Moai at Jardin des Plantes Papeete Tahiti",
    cleanTitle: "Moai at Jardin des Plantes Papeete Tahiti",
    url: "https://upload.wikimedia.org/wikipedia/commons/7/79/Moai_at_Jardin_des_Plantes_Papeete_Tahiti.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/79/Moai_at_Jardin_des_Plantes_Papeete_Tahiti.jpg/1280px-Moai_at_Jardin_des_Plantes_Papeete_Tahiti.jpg",
    author: "Makemake",
    license: "CC BY-SA 3.0",
    width: 2592,
    height: 1944
  },
  {
    id: "File:Moai_in_Rano_Raraku.jpg",
    title: "Moai in Rano Raraku",
    cleanTitle: "Moai in Rano Raraku",
    url: "https://upload.wikimedia.org/wikipedia/commons/6/66/Moai_in_Rano_Raraku.jpg",
    thumbUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/Moai_in_Rano_Raraku.jpg/1280px-Moai_in_Rano_Raraku.jpg",
    author: "Rivi",
    license: "CC BY-SA 3.0",
    width: 3008,
    height: 2000
  }
];

