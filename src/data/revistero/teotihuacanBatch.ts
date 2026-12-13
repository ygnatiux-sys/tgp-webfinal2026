/**
 * src/data/revistero/teotihuacanBatch.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Lote canónico de alta resolución de Teotihuacán (12 Láminas Curadas) y
 * catálogo de estilos editoriales de revista (TGP Scriptorium).
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface LaminaItem {
  id: string;
  title: string;
  cleanTitle: string;
  url: string;
  thumbUrl: string;
  author: string;
  license: string;
  licenseShortName: string;
  isCC0OrPublicDomain: boolean;
  width: number;
  height: number;
  era: string;
  description: string;
}

export interface StyleItem {
  id: string;
  number: string;
  title: string;
  kicker: string;
  badge: string;
  era: string;
  description: string;
  frameUrl: string;
}

export const TEOTIHUACAN_BATCH: LaminaItem[] = [
  {
    id: "File:Teotihuacan_Sun_Pyramid_regina.jpg",
    title: "Pirámide del Sol, Teotihuacán",
    cleanTitle: "Pirámide del Sol (Amanecer Monumental)",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304774493-9bfa5547.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304775278-da290bce.webp",
    author: "Diego Delso",
    license: "CC BY-SA 3.0",
    licenseShortName: "CC BY-SA 3.0",
    isCC0OrPublicDomain: false,
    width: 5557,
    height: 2530,
    era: "c. 200 d.C. · Clásico Temprano",
    description: "Vista panorámica de la Pirámide del Sol, el edificio más grande de Teotihuacán y uno de los mayores de Mesoamérica."
  },
  {
    id: "File:Piramide_Luna_Teotihuacan.jpg",
    title: "Pirámide de la Luna",
    cleanTitle: "Pirámide de la Luna y Plaza Ceremonial",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304776166-690e94d8.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304777063-c8916c89.webp",
    author: "Ralf Roletschek",
    license: "GFDL / CC BY-SA",
    licenseShortName: "CC BY-SA",
    isCC0OrPublicDomain: false,
    width: 4896,
    height: 3264,
    era: "c. 250 d.C. · Plataforma Luna",
    description: "Ubicada en el extremo norte de la Calzada de los Muertos, dedicada a la Gran Diosa de Teotihuacán."
  },
  {
    id: "File:Quetzalcoatl_Teotihuacan.jpg",
    title: "Templo de la Serpiente Emplumada",
    cleanTitle: "Templo de Quetzalcóatl (Alto Relieve)",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304778073-924aaa4e.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304778895-56fcabf2.webp",
    author: "Ralf Roletschek",
    license: "GFDL / CC BY-SA",
    licenseShortName: "CC BY-SA",
    isCC0OrPublicDomain: false,
    width: 6016,
    height: 4016,
    era: "c. 150-200 d.C. · La Ciudadela",
    description: "Cabezas esculpidas de la serpiente ondulante con collar de plumas y el tocado de Cipactli / Tláloc."
  },
  {
    id: "File:Talud_Tablero_Quetzalcoatl.jpg",
    title: "Fachada de la Ciudadela y Talud-Tablero",
    cleanTitle: "Arquitectura Talud-Tablero de la Ciudadela",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304779806-6800ea67.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304780773-68747241.webp",
    author: "Ralf Roletschek",
    license: "GFDL / CC BY-SA",
    licenseShortName: "CC BY-SA",
    isCC0OrPublicDomain: false,
    width: 6016,
    height: 4016,
    era: "c. 200 d.C. · Estilo Canónico",
    description: "Módulos repetitivos de talud inclinado y tablero rectangular con cornisas voladizas policromadas."
  },
  {
    id: "File:Chac_Mool_Teotihuacan.jpg",
    title: "Chac Mool Esculpido",
    cleanTitle: "Chac Mool de Teotihuacán",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304781665-9414db29.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304782661-6235f674.webp",
    author: "AlejandroLinaresGarcia",
    license: "CC BY-SA 4.0",
    licenseShortName: "CC BY-SA 4.0",
    isCC0OrPublicDomain: false,
    width: 4750,
    height: 3442,
    era: "Periodo Epiclásico",
    description: "Figura humana reclinada sosteniendo un recipiente ceremonial sobre el vientre, encontrada en la zona arqueológica."
  },
  {
    id: "File:Calzada_Muertos_Panoramica.jpg",
    title: "Calzada de los Muertos",
    cleanTitle: "Calzada de los Muertos (Miccaotli)",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304783590-50175f57.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304784492-a90a6c89.webp",
    author: "Ralf Roletschek",
    license: "GFDL / CC BY-SA",
    licenseShortName: "CC BY-SA",
    isCC0OrPublicDomain: false,
    width: 4288,
    height: 2848,
    era: "Eje Urbano · 4 km longitud",
    description: "Eje axial de la metrópoli que articula los templos y residencias palaciegas de la élite teotihuacana."
  },
  {
    id: "File:Teotihuacan_Megalitos_Boulders.jpg",
    title: "Monolitos Megalíticos de Teotihuacán",
    cleanTitle: "Bloques de Basalto y Toba Volcánica",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304785586-677b6b0d.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304786548-83c412c9.webp",
    author: "Gary Todd",
    license: "CC0 / Public Domain",
    licenseShortName: "CC0 Public Domain",
    isCC0OrPublicDomain: true,
    width: 3264,
    height: 2448,
    era: "Cantera Preclásica",
    description: "Bloques ciclópeos labrados con escuadras perfectas y técnicas de cantería mesoamericana."
  },
  {
    id: "File:Teotihuacan_Muro_Ciclópeo.jpg",
    title: "Muro Ciclópeo y Aparejo Arquitectónico",
    cleanTitle: "Mampostería Ciclópea Teotihuacana",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304787658-daab8b94.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304788807-14ad0ee9.webp",
    author: "Gary Todd",
    license: "CC0 / Public Domain",
    licenseShortName: "CC0 Public Domain",
    isCC0OrPublicDomain: true,
    width: 3264,
    height: 2448,
    era: "Fase Tlamimilolpa",
    description: "Aparejo de piedra volcánica unida con mortero de cal y tezontle triturado."
  },
  {
    id: "File:Teotihuacan_Doorway_Palacio.jpg",
    title: "Dintel y Vano de Acceso Palaciego",
    cleanTitle: "Dintel y Pórtico Residencial",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304789892-3f96eb45.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304790780-98851243.webp",
    author: "Gary Todd",
    license: "CC0 / Public Domain",
    licenseShortName: "CC0 Public Domain",
    isCC0OrPublicDomain: true,
    width: 3264,
    height: 2448,
    era: "Palacio de Tetitla",
    description: "Vano monumental con jambas de piedra basáltica pulida que daba acceso a patios interiores."
  },
  {
    id: "File:Teotihuacan_Escultura_Serpiente.jpg",
    title: "Escultura de Serpiente de Piedra",
    cleanTitle: "Ofrenda Votiva Serpentina",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304791748-ec44fc2e.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304792741-92fdf7a6.webp",
    author: "Gary Todd",
    license: "CC0 / Public Domain",
    licenseShortName: "CC0 Public Domain",
    isCC0OrPublicDomain: true,
    width: 2048,
    height: 1536,
    era: "c. 300 d.C.",
    description: "Escultura exenta que decoraba los balaustres de las escalinatas principales."
  },
  {
    id: "File:Teotihuacan_Columna_Tallada.jpg",
    title: "Pilar Tallado con Relieves Sagrados",
    cleanTitle: "Pilar del Quetzal-Mariposa",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304793856-01982b92.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304795094-e7fd2c41.webp",
    author: "Gary Todd",
    license: "CC0 / Public Domain",
    licenseShortName: "CC0 Public Domain",
    isCC0OrPublicDomain: true,
    width: 1536,
    height: 2048,
    era: "Palacio de Quetzalpapálotl",
    description: "Bajorrelieve que representa aves míticas con incrustaciones de obsidiana en los ojos."
  },
  {
    id: "File:Teotihuacan_Plataforma_Altar.jpg",
    title: "Altar Central y Escalinata Ceremonial",
    cleanTitle: "Altar Cuadrangular de la Plaza de la Luna",
    url: "https://storage.thegreatpuzzleproject.com/vault-media/1795304796053-be17023f.webp",
    thumbUrl: "https://storage.thegreatpuzzleproject.com/vault-media/1795304796949-ca52f2d1.webp",
    author: "Gary Todd",
    license: "CC0 / Public Domain",
    licenseShortName: "CC0 Public Domain",
    isCC0OrPublicDomain: true,
    width: 2048,
    height: 1536,
    era: "c. 350 d.C. · Plaza de la Luna",
    description: "Estructura central donde se congregaban las multitudes durante los solsticios y alineaciones celestes."
  }
];

export const STYLES_LIST: StyleItem[] = [
  {
    id: "apple-bento",
    number: "01",
    title: "Vitrina Lítica Flotante",
    kicker: "Esculturas en Main BG",
    badge: "Esculturas Flotantes",
    era: "Cinzel & Inter · Fading Suave",
    description: "Monolitos y relieves flotando directamente sobre el fondo principal con sombras de contacto y rotación automática.",
    frameUrl: "/revistero-estilos/apple-dual-bento.html"
  },
  {
    id: "dark-academia",
    number: "02",
    title: "Códice Paleográfico Flotante",
    kicker: "Lámina y Folios en Main BG",
    badge: "Códice Flotante",
    era: "Cinzel & Newsreader · Halo Áureo",
    description: "Lámina manuscrita flotante con halo áureo sutil y carrusel continuo de folios históricos en rotación suave.",
    frameUrl: "/revistero-estilos/dark-academia.html"
  },
  {
    id: "cinematic-factory",
    number: "03",
    title: "IMAX 16:10 · Galería Autoplay",
    kicker: "Gran Formato dvh86",
    badge: "IMAX 16:10 Minimalista",
    era: "Cinzel & Inter · Rotación Suave",
    description: "La fotografía como protagonista absoluta en ratio IMAX 16:10 sin elementos distractores, con carrusel inferior sincronizado.",
    frameUrl: "/revistero-estilos/cinematic-factory.html"
  },
  {
    id: "broken-editorial",
    number: "04",
    title: "Broken · Museo Suizo",
    kicker: "Grilla Strozzi & Fractura",
    badge: "Fragmento Editorial",
    era: "Inter & Grotesk · Borgoña #5D1926",
    description: "Diseño contemporáneo inspirado en el Palazzo Strozzi: fragmento escultórico con sombra de relieve, fractura tipográfica en H1 y metadata suiza asimétrica.",
    frameUrl: "/revistero-estilos/broken-editorial.html"
  }
];
