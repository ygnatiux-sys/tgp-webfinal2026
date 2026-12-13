export type DigitableAnimalId =
  | 'carpincho'
  | 'aguara'
  | 'lagarto-overo'
  | 'hornero'
  | 'tero'
  | 'perdiz'
  | 'gato-montes'
  | 'llama'
  | 'puma'
  | 'venado'
  | 'tapir'
  | 'mono-aullador';

export interface PaletteSwatch {
  id: string;
  name: string;
  hex: string;
}

export interface EasterEggSecret {
  emoji: string;
  label: string;
  fact: string;
}

export interface FaunaSpecies {
  level: number;
  numberLabel: string;
  id: DigitableAnimalId;
  name: string;
  subtitle?: string;
  scientificName: string;
  biome: string;
  region: string;
  conservationStatus: string;
  funFactBadge: string;
  nextClueBadge: string;
  storageKey: string;
  accentColor: string;
  palette: PaletteSwatch[];
  ready: boolean;
  plannedPhase: string;
  realImagePath?: string;
  easterEgg: EasterEggSecret;
}

export const FREE_STUDIO_PALETTE: PaletteSwatch[] = [
  { id: 'f-marron', name: 'Marrón Iberá', hex: '#C68B59' },
  { id: 'f-verde', name: 'Verde Esteros', hex: '#68A357' },
  { id: 'f-celeste', name: 'Celeste Laguna', hex: '#62A8D1' },
  { id: 'f-rojo', name: 'Rojo Aguará', hex: '#D96B3B' },
  { id: 'f-ocre', name: 'Ocre Pampa', hex: '#E3A84F' },
  { id: 'f-rosa', name: 'Rosa Tero', hex: '#D46A7E' },
  { id: 'f-puna', name: 'Azul Puna', hex: '#5487B5' },
  { id: 'f-crema', name: 'Crema Lana', hex: '#EAE0CE' },
  { id: 'f-carbon', name: 'Negro Crin', hex: '#33302E' }
];

export const FAUNA_ARGENTINA: FaunaSpecies[] = [
  {
    level: 1,
    numberLabel: '01',
    id: 'carpincho',
    name: 'Carpincho',
    scientificName: 'Hydrochoerus hydrochaeris',
    biome: 'Esteros del Iberá',
    region: 'Corrientes · Litoral',
    conservationStatus: 'Preocupación menor',
    funFactBadge: 'Roedor más grande del mundo · Gran nadador',
    nextClueBadge: 'Pista 02: Zorro de patas largas y crin oscura en el pastizal',
    storageKey: 'tgp_lab_carpincho_v1',
    accentColor: '#68A357',
    palette: [
      { id: 'marron', name: 'Marrón Carpincho', hex: '#C68B59' },
      { id: 'verde', name: 'Verde Esteros', hex: '#68A357' },
      { id: 'celeste', name: 'Celeste Laguna', hex: '#62A8D1' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304759352-5f865c71.webp',
    easterEgg: {
      emoji: '🪷',
      label: 'Secreto del Camalote',
      fact: 'Puede aguantar hasta 5 minutos bajo el agua y dormir medio sumergido dejando solo ojos y nariz afuera.'
    }
  },
  {
    level: 2,
    numberLabel: '02',
    id: 'aguara',
    name: 'Aguará Guazú',
    scientificName: 'Chrysocyon brachyurus',
    biome: 'Pastizales del Iberá',
    region: 'Litoral · Chaco Húmedo',
    conservationStatus: 'Amenazado',
    funFactBadge: 'Camina en ambladura · Guardián crepuscular',
    nextClueBadge: 'Pista 03: Reptil overo que toma sol en el monte',
    storageKey: 'tgp_lab_aguara_v1',
    accentColor: '#D96B3B',
    palette: [
      { id: 'rojo', name: 'Rojo Aguará', hex: '#D96B3B' },
      { id: 'crin', name: 'Negro Crin', hex: '#3B3532' },
      { id: 'ocre', name: 'Ocre Crepúsculo', hex: '#E3A84F' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304760615-633be97a.webp',
    easterEgg: {
      emoji: '🌙',
      label: 'Eco del Crepúsculo',
      fact: 'Mueve al mismo tiempo ambas patas del mismo lado (ambladura) para desplazarse sin ruido entre pastos altos.'
    }
  },
  {
    level: 3,
    numberLabel: '03',
    id: 'lagarto-overo',
    name: 'Lagarto Overo',
    scientificName: 'Salvator merianae',
    biome: 'Monte y Esteros',
    region: 'Centro y Norte Argentino',
    conservationStatus: 'Preocupación menor',
    funFactBadge: 'Lengua bífida · Hiberna en invierno',
    nextClueBadge: 'Pista 04: Ave arquitecta que moldea hornos de barro',
    storageKey: 'tgp_lab_lagarto_overo_v1',
    accentColor: '#A67C52',
    palette: [
      { id: 'carbon', name: 'Negro Carbón', hex: '#33302E' },
      { id: 'marfil', name: 'Marfil Overo', hex: '#E8DEC8' },
      { id: 'tierra', name: 'Tierra Ocre', hex: '#B57B4C' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304761800-d1800f09.webp',
    easterEgg: {
      emoji: '☀️',
      label: 'Termómetro Vivo',
      fact: 'En época reproductiva puede generar su propio calor corporal interno, algo rarísimo entre reptiles.'
    }
  },
  {
    level: 4,
    numberLabel: '04',
    id: 'hornero',
    name: 'Hornero',
    scientificName: 'Furnarius rufus',
    biome: 'Llanura Pampeana',
    region: 'Ave Nacional Argentina',
    conservationStatus: 'Preocupación menor',
    funFactBadge: 'Construye nidos de barro y paja en pareja',
    nextClueBadge: 'Pista 05: Centinela del campo con espolones rojos',
    storageKey: 'tgp_lab_hornero_v1',
    accentColor: '#B85D3B',
    palette: [
      { id: 'barro', name: 'Terracota Barro', hex: '#B85D3B' },
      { id: 'pardo', name: 'Pardo Pluma', hex: '#8F6248' },
      { id: 'cielo', name: 'Azul Cielo', hex: '#6DA4CE' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304762668-9887359b.webp',
    easterEgg: {
      emoji: '🏡',
      label: 'Arquitectura Solar',
      fact: 'Su horno pesa hasta 5 kilos y tiene un tabique interior curvo que frena el viento y protege los huevos.'
    }
  },
  {
    level: 5,
    numberLabel: '05',
    id: 'tero',
    name: 'Tero',
    scientificName: 'Vanellus chilensis',
    biome: 'Campos y Lagunas',
    region: 'Todo el país',
    conservationStatus: 'Preocupación menor',
    funFactBadge: 'Finge alas heridas para proteger su nido',
    nextClueBadge: 'Pista 06: Ave caminadora mimetizada en el pasto',
    storageKey: 'tgp_lab_tero_v1',
    accentColor: '#D46A7E',
    palette: [
      { id: 'gris', name: 'Gris Perla', hex: '#9AA3AB' },
      { id: 'negro', name: 'Negro Pecho', hex: '#2F3136' },
      { id: 'rosa', name: 'Rosa Pico', hex: '#D46A7E' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304763766-a790f04e.webp',
    easterEgg: {
      emoji: '🎭',
      label: 'Truco Teatral',
      fact: 'Grita siempre lejos de su nido real para distraer curiosos: de ahí nace el dicho criollo del tero.'
    }
  },
  {
    level: 6,
    numberLabel: '06',
    id: 'perdiz',
    name: 'Perdiz Pampeana',
    scientificName: 'Nothura maculosa',
    biome: 'Pastizal Pampeano',
    region: 'Pampa Húmeda y Espinal',
    conservationStatus: 'Preocupación menor',
    funFactBadge: 'Silbido agudo al caer la tarde · Inambú',
    nextClueBadge: 'Pista 07: Felino sigiloso entre ramas ribereñas',
    storageKey: 'tgp_lab_perdiz_v1',
    accentColor: '#C59B5F',
    palette: [
      { id: 'arena', name: 'Arena Dorada', hex: '#D8B77A' },
      { id: 'pardo', name: 'Pardo Rayado', hex: '#7C5D41' },
      { id: 'pampa', name: 'Verde Pampa', hex: '#769A58' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304764873-656fba39.webp',
    easterEgg: {
      emoji: '🥚',
      label: 'Huevos de Porcelana',
      fact: 'Sus huevos tienen un brillo color chocolate liso como cerámica esmaltada, y los incuba el macho.'
    }
  },
  {
    level: 7,
    numberLabel: '07',
    id: 'gato-montes',
    name: 'Gato Montés',
    scientificName: 'Leopardus geoffroyi',
    biome: 'Selva en Galería',
    region: 'Espinal · Delta · Monte',
    conservationStatus: 'Preocupación menor',
    funFactBadge: 'Ágil trepador y excelente nadador nocturno',
    nextClueBadge: 'Pista 08: Camélido sereno de las nubes andinas',
    storageKey: 'tgp_lab_gato_montes_v1',
    accentColor: '#B58443',
    palette: [
      { id: 'ocre', name: 'Ocre Felino', hex: '#C69653' },
      { id: 'manchas', name: 'Pardo Manchas', hex: '#4B3A2E' },
      { id: 'galeria', name: 'Verde Galería', hex: '#4D7C52' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304766196-4f97bbe9.webp',
    easterEgg: {
      emoji: '🐾',
      label: 'Vigilante en Dos Patas',
      fact: 'Suele erguirse sobre sus patas traseras apoyándose en la cola para otear sobre los pajonales.'
    }
  },
  {
    level: 8,
    numberLabel: '08',
    id: 'llama',
    name: 'Llama',
    scientificName: 'Lama glama',
    biome: 'Altiplano / Puna',
    region: 'Jujuy · Salta · Catamarca',
    conservationStatus: 'Doméstica andina',
    funFactBadge: 'Compañera milenaria de caravanas a 4.000 m',
    nextClueBadge: 'Pista 09: Gran felino silencioso de la cordillera',
    storageKey: 'tgp_lab_llama_v1',
    accentColor: '#C76D4F',
    palette: [
      { id: 'lana', name: 'Crema Lana', hex: '#EAE0CE' },
      { id: 'andina', name: 'Terracota Andina', hex: '#C76D4F' },
      { id: 'puna', name: 'Azul Puna', hex: '#5487B5' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304767083-a1bb81d0.webp',
    easterEgg: {
      emoji: '🏔️',
      label: 'Sangre de Altura',
      fact: 'Sus glóbulos rojos ovalados capturan mucho más oxígeno, permitiéndole caminar a más de 4.500 m.'
    }
  },
  {
    level: 9,
    numberLabel: '09',
    id: 'puma',
    name: 'Puma',
    scientificName: 'Puma concolor',
    biome: 'Cordillera y Estepa',
    region: 'Andes · Patagonia · Monte',
    conservationStatus: 'Preocupación menor',
    funFactBadge: 'Puede saltar más de 5 metros en un impulso',
    nextClueBadge: 'Pista 10: Ciervo veloz de nuestros pastizales',
    storageKey: 'tgp_lab_puma_v1',
    accentColor: '#C48F5A',
    palette: [
      { id: 'leonado', name: 'Leonado Puma', hex: '#C48F5A' },
      { id: 'roca', name: 'Gris Roca', hex: '#7D8287' },
      { id: 'cordillera', name: 'Azul Cordillera', hex: '#4A6E8C' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304768232-664666bb.webp',
    easterEgg: {
      emoji: '🦁',
      label: 'El Felino que Ronronea',
      fact: 'A diferencia del yaguareté, el puma no ruge: ronronea y emite silbidos agudos como un ave.'
    }
  },
  {
    level: 10,
    numberLabel: '10',
    id: 'venado',
    name: 'Venado de las Pampas',
    scientificName: 'Ozotoceros bezoarticus',
    biome: 'Pastizal y Espinal',
    region: 'San Luis · Corrientes · Bs. As.',
    conservationStatus: 'En peligro',
    funFactBadge: 'Monumento Natural · Emblema del pastizal nativo',
    nextClueBadge: 'Pista 11: Jardinero gigante de trompa móvil en la selva',
    storageKey: 'tgp_lab_venado_v1',
    accentColor: '#B98354',
    palette: [
      { id: 'canela', name: 'Canela Venado', hex: '#B98354' },
      { id: 'crema', name: 'Crema Vientre', hex: '#EFE5D1' },
      { id: 'pastizal', name: 'Verde Pastizal', hex: '#6A9454' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304769049-39d29ee9.webp',
    easterEgg: {
      emoji: '🌾',
      label: 'Bandera Blanca',
      fact: 'Al correr levanta su colita mostrando el envés blanco brillante para avisar a toda la manada.'
    }
  },
  {
    level: 11,
    numberLabel: '11',
    id: 'tapir',
    name: 'Tapir (Anta)',
    scientificName: 'Tapirus terrestris',
    biome: 'Selva Misionera y Yungas',
    region: 'Misiones · Salta · Jujuy',
    conservationStatus: 'Vulnerable',
    funFactBadge: 'Dispersa semillas gigantes · Mamífero más grande',
    nextClueBadge: 'Pista 12: Voz poderosa que resuena en lo alto del dosel',
    storageKey: 'tgp_lab_tapir_v1',
    accentColor: '#69625C',
    palette: [
      { id: 'selva', name: 'Pardo Selva', hex: '#69625C' },
      { id: 'piedra', name: 'Gris Piedra', hex: '#948F8A' },
      { id: 'verde', name: 'Verde Profundo', hex: '#3E6B48' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304770263-3506b3fa.webp',
    easterEgg: {
      emoji: '🌱',
      label: 'Jardinero de la Selva',
      fact: 'Sus crías nacen con rayas y manchas blancas que las camuflan como rayos de sol en el sotobosque.'
    }
  },
  {
    level: 12,
    numberLabel: '12',
    id: 'mono-aullador',
    name: 'Mono Aullador (Carayá)',
    scientificName: 'Alouatta caraya',
    biome: 'Selva Paranaense',
    region: 'Corrientes · Chaco · Misiones',
    conservationStatus: 'Casi amenazado',
    funFactBadge: 'Su aullido se escucha a más de 3 kilómetros',
    nextClueBadge: '¡Última lámina del álbum Fauna Argentina!',
    storageKey: 'tgp_lab_mono_aullador_v1',
    accentColor: '#486B46',
    palette: [
      { id: 'caraya', name: 'Negro Carayá', hex: '#2F2C2A' },
      { id: 'dorado', name: 'Dorado Hembra', hex: '#D2A65A' },
      { id: 'dosel', name: 'Verde Dosel', hex: '#486B46' }
    ],
    ready: true,
    plannedPhase: 'Disponible',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304771314-1f45fb05.webp',
    easterEgg: {
      emoji: '📣',
      label: 'Caja de Resonancia',
      fact: 'Posee un hueso hioides hueco en la garganta que amplifica su coro matinal como un megáfono natural.'
    }
  }
];

export const FAUNA_BY_ID: Record<DigitableAnimalId, FaunaSpecies> = FAUNA_ARGENTINA.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DigitableAnimalId, FaunaSpecies>
);

export const READY_SPECIES_COUNT = FAUNA_ARGENTINA.filter((s) => s.ready).length;
