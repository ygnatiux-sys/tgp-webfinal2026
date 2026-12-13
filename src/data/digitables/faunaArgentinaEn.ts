import type { DigitableAnimalId, FaunaSpecies, PaletteSwatch } from './faunaArgentina';

/**
 * Kids & Family · Montessori Geography & Wildlife Edition (English)
 * Keeps authentic Argentine local animal names paired with child-friendly
 * Montessori geographic subtitles, real biome names, and curiosity notes.
 */

export const FREE_STUDIO_PALETTE_EN: PaletteSwatch[] = [
  { id: 'f-marron', name: 'Iberá Chestnut', hex: '#C68B59' },
  { id: 'f-verde', name: 'Wetland Green', hex: '#68A357' },
  { id: 'f-celeste', name: 'Lagoon Sky', hex: '#62A8D1' },
  { id: 'f-rojo', name: 'Aguará Red', hex: '#D96B3B' },
  { id: 'f-ocre', name: 'Pampas Ochre', hex: '#E3A84F' },
  { id: 'f-rosa', name: 'Tero Rose', hex: '#D46A7E' },
  { id: 'f-puna', name: 'Puna Blue', hex: '#5487B5' },
  { id: 'f-crema', name: 'Andean Wool', hex: '#EAE0CE' },
  { id: 'f-carbon', name: 'Mane Charcoal', hex: '#33302E' }
];

export const ZONE_LABELS_EN: Record<string, string> = {
  'Ala Moteada': 'Spotted Wing',
  'Ala y Dorso': 'Wing & Back',
  Altiplano: 'High Plateau (Altiplano)',
  Brazos: 'Arms',
  'Cabeza y Barba': 'Head & Beard',
  'Cabeza y Cuello': 'Head & Neck',
  'Cabeza y Hocico': 'Head & Snout',
  'Cabeza y Trompa': 'Head & Trunk',
  Cabeza: 'Head',
  Campo: 'Open Meadow',
  'Cerros de la Puna': 'Puna Mountains',
  'Cielo Andino': 'Andean Sky',
  'Cielo Cordillerano': 'Mountain Sky',
  'Cielo Crepuscular': 'Twilight Sky',
  'Cielo de Galería': 'River Forest Sky',
  'Cielo Misionero': 'Rainforest Sky',
  'Cielo Pampeano': 'Pampas Sky',
  'Cielo Paranaense': 'Paranaense Sky',
  Cielo: 'Sky',
  'Cola Anillada': 'Ringed Tail',
  'Cola Esponjosa': 'Fluffy Tail',
  'Cola Larga': 'Long Tail',
  'Cola Prensil': 'Gripping Tail',
  Cola: 'Tail',
  Copete: 'Crest',
  Cordillera: 'Andes Peaks',
  'Crin Oscura': 'Dark Mane',
  Cuello: 'Neck',
  'Cuerpo y Patas': 'Body & Legs',
  Cuerpo: 'Body',
  'Dosel de Selva': 'Rainforest Canopy',
  'Follaje Ribereño': 'Riverbank Leaves',
  'Hojas de Selva': 'Jungle Leaves',
  Horizonte: 'Horizon',
  Juncos: 'Reeds',
  Laguna: 'Lagoon',
  'Lomo Lanudo': 'Woolly Back',
  'Lomo Manchado': 'Spotted Back',
  'Lomo Overo': 'Striped Back',
  'Lomo y Cuello': 'Back & Neck',
  Lomo: 'Back',
  Luna: 'Moon',
  'Nido de Barro': 'Clay Oven Nest',
  Nube: 'Cloud',
  'Orejas Grandes': 'Tall Ears',
  Orejas: 'Ears',
  'Orilla y Pasto': 'Shore & Grass',
  'Panza y Garganta': 'Belly & Throat',
  Panza: 'Belly',
  'Pastizal Nativo': 'Native Grasslands',
  Pastizal: 'Tall Grasslands',
  'Patas Esbeltas': 'Slender Legs',
  'Patas Largas': 'Long Legs',
  'Patas Robustas': 'Sturdy Legs',
  Patas: 'Legs',
  Pecho: 'Chest',
  'Rama Alta': 'High Branch',
  'Rama de Árbol': 'Tree Branch',
  Rama: 'Branch',
  Ribera: 'Riverbank',
  'Roca Andina': 'Andean Rock',
  'Roca Soleada': 'Sunlit Rock',
  'Sendero de Tierra': 'Earth Trail',
  'Sol de la Tarde': 'Afternoon Sun',
  'Suelo del Monte': 'Scrubland Ground',
  'Vientre Claro': 'Cream Belly',
  Vientre: 'Belly'
};

export const FAUNA_ARGENTINA_EN: FaunaSpecies[] = [
  {
    level: 1,
    numberLabel: '01',
    id: 'carpincho',
    name: 'Carpincho',
    subtitle: 'The Giant Capybara of the Iberá Wetlands',
    scientificName: 'Hydrochoerus hydrochaeris',
    biome: 'Iberá Wetlands',
    region: 'Corrientes · Northeast Argentina',
    conservationStatus: 'Least Concern',
    funFactBadge: 'World’s largest rodent · Peaceful champion swimmer',
    nextClueBadge: 'Clue 02: A tall, rusty-red fox walking silently through sunset grass',
    storageKey: 'tgp_lab_carpincho_v1',
    accentColor: '#68A357',
    palette: [
      { id: 'marron', name: 'Carpincho Brown', hex: '#C68B59' },
      { id: 'verde', name: 'Wetland Green', hex: '#68A357' },
      { id: 'celeste', name: 'Lagoon Sky', hex: '#62A8D1' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304759352-5f865c71.webp',
    easterEgg: {
      emoji: '🪷',
      label: 'Water-Lily Nap',
      fact: 'A Carpincho can hold its breath underwater for up to 5 minutes and even snooze with just its eyes and nose peeking above the lagoon!'
    }
  },
  {
    level: 2,
    numberLabel: '02',
    id: 'aguara',
    name: 'Aguará Guazú',
    subtitle: 'The Long-Legged Maned Wolf of the Grasslands',
    scientificName: 'Chrysocyon brachyurus',
    biome: 'Iberá Grasslands',
    region: 'Litoral · Humid Chaco',
    conservationStatus: 'Near Threatened',
    funFactBadge: 'Walks on stilt-like legs · Twilight meadow guardian',
    nextClueBadge: 'Clue 03: A black-and-cream reptile sunbathing on warm rocks',
    storageKey: 'tgp_lab_aguara_v1',
    accentColor: '#D96B3B',
    palette: [
      { id: 'rojo', name: 'Aguará Red', hex: '#D96B3B' },
      { id: 'crin', name: 'Dark Mane', hex: '#3B3532' },
      { id: 'ocre', name: 'Twilight Ochre', hex: '#E3A84F' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304760615-633be97a.webp',
    easterEgg: {
      emoji: '🌙',
      label: 'Silent Twilight Step',
      fact: 'It moves both legs on the same side at once—a special pacing walk that helps it glide quietly through tall grass without rustling.'
    }
  },
  {
    level: 3,
    numberLabel: '03',
    id: 'lagarto-overo',
    name: 'Lagarto Overo',
    subtitle: 'The Spotted Argentine Tegu of the Sunlit Scrublands',
    scientificName: 'Salvator merianae',
    biome: 'Scrublands & Wetlands',
    region: 'Central & Northern Argentina',
    conservationStatus: 'Least Concern',
    funFactBadge: 'Curious forked tongue · Sleeps deeply through winter',
    nextClueBadge: 'Clue 04: A clever little architect bird that sculpts a clay oven',
    storageKey: 'tgp_lab_lagarto_overo_v1',
    accentColor: '#A67C52',
    palette: [
      { id: 'carbon', name: 'Charcoal Black', hex: '#33302E' },
      { id: 'marfil', name: 'Overo Ivory', hex: '#E8DEC8' },
      { id: 'tierra', name: 'Warm Earth', hex: '#B57B4C' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304761800-d1800f09.webp',
    easterEgg: {
      emoji: '☀️',
      label: 'Living Warmth',
      fact: 'During nesting season, the Lagarto Overo can warm up its own body from the inside—a rare superpower among reptiles!'
    }
  },
  {
    level: 4,
    numberLabel: '04',
    id: 'hornero',
    name: 'Hornero',
    subtitle: 'The Clay-Oven Builder · Argentina’s National Bird',
    scientificName: 'Furnarius rufus',
    biome: 'Pampas Plains',
    region: 'National Bird of Argentina',
    conservationStatus: 'Least Concern',
    funFactBadge: 'Builds mud-and-straw oven nests together as a pair',
    nextClueBadge: 'Clue 05: A bold meadow lookout bird with pink legs and a sharp crest',
    storageKey: 'tgp_lab_hornero_v1',
    accentColor: '#B85D3B',
    palette: [
      { id: 'barro', name: 'Clay Terracotta', hex: '#B85D3B' },
      { id: 'pardo', name: 'Feather Brown', hex: '#8F6248' },
      { id: 'cielo', name: 'Open Sky Blue', hex: '#6DA4CE' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304762668-9887359b.webp',
    easterEgg: {
      emoji: '🏡',
      label: 'Tiny Mud Architect',
      fact: 'Its little clay dome can weigh up to 11 pounds (5 kg) and has a curved inner hallway that blocks wind and rain from the eggs!'
    }
  },
  {
    level: 5,
    numberLabel: '05',
    id: 'tero',
    name: 'Tero',
    subtitle: 'The Clever Meadow Guardian (Southern Lapwing)',
    scientificName: 'Vanellus chilensis',
    biome: 'Meadows & Lagoons',
    region: 'Found Across All of Argentina',
    conservationStatus: 'Least Concern',
    funFactBadge: 'Pretends to have a sore wing to protect its nest',
    nextClueBadge: 'Clue 06: A camouflaged walking bird that whistles softly at sunset',
    storageKey: 'tgp_lab_tero_v1',
    accentColor: '#D46A7E',
    palette: [
      { id: 'gris', name: 'Pearl Gray', hex: '#9AA3AB' },
      { id: 'negro', name: 'Midnight Chest', hex: '#2F3136' },
      { id: 'rosa', name: 'Tero Rose', hex: '#D46A7E' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304763766-a790f04e.webp',
    easterEgg: {
      emoji: '🎭',
      label: 'The Clever Decoy',
      fact: 'The Tero always calls loudly far away from its real nest to lead curious visitors in the opposite direction—inspiring a famous Argentine saying!'
    }
  },
  {
    level: 6,
    numberLabel: '06',
    id: 'perdiz',
    name: 'Perdiz Pampeana',
    subtitle: 'The Golden Whistler of the Pampas Grasslands',
    scientificName: 'Nothura maculosa',
    biome: 'Pampas Grasslands',
    region: 'Humid Pampas & Espinal',
    conservationStatus: 'Least Concern',
    funFactBadge: 'Clear evening whistle · Master of grass camouflage',
    nextClueBadge: 'Clue 07: A spotted wild cat climbing silently among river branches',
    storageKey: 'tgp_lab_perdiz_v1',
    accentColor: '#C59B5F',
    palette: [
      { id: 'arena', name: 'Golden Sand', hex: '#D8B77A' },
      { id: 'pardo', name: 'Striped Earth', hex: '#7C5D41' },
      { id: 'pampa', name: 'Pampas Green', hex: '#769A58' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304764873-656fba39.webp',
    easterEgg: {
      emoji: '🥚',
      label: 'Glossy Porcelain Eggs',
      fact: 'Its eggs shine like smooth chocolate-brown porcelain—and it is the father bird who sits patiently on the nest to keep them warm!'
    }
  },
  {
    level: 7,
    numberLabel: '07',
    id: 'gato-montes',
    name: 'Gato Montés',
    subtitle: 'The Nimble Wild Cat of the River Gallery Forests',
    scientificName: 'Leopardus geoffroyi',
    biome: 'Gallery Forest',
    region: 'Paraná Delta · Espinal · Monte',
    conservationStatus: 'Least Concern',
    funFactBadge: 'Agile tree climber · Surprisingly great night swimmer',
    nextClueBadge: 'Clue 08: A gentle woolly traveler walking high among Andean clouds',
    storageKey: 'tgp_lab_gato_montes_v1',
    accentColor: '#B58443',
    palette: [
      { id: 'ocre', name: 'Wildcat Ochre', hex: '#C69653' },
      { id: 'manchas', name: 'Spotted Umber', hex: '#4B3A2E' },
      { id: 'galeria', name: 'Gallery Green', hex: '#4D7C52' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304766196-4f97bbe9.webp',
    easterEgg: {
      emoji: '🐾',
      label: 'Tiptoe Lookout',
      fact: 'To peek over tall wetland reeds, the Gato Montés stands straight up on its back legs and uses its tail like a cozy kickstand!'
    }
  },
  {
    level: 8,
    numberLabel: '08',
    id: 'llama',
    name: 'Llama',
    subtitle: 'The Gentle Cloud-Trail Traveler of the High Andes',
    scientificName: 'Lama glama',
    biome: 'Andean Altiplano / Puna',
    region: 'Jujuy · Salta · Catamarca',
    conservationStatus: 'Andean Domestic Heritage',
    funFactBadge: 'Ancient mountain companion at 13,000+ feet high',
    nextClueBadge: 'Clue 09: A quiet golden mountain lion leaping across rocky ridges',
    storageKey: 'tgp_lab_llama_v1',
    accentColor: '#C76D4F',
    palette: [
      { id: 'lana', name: 'Cream Wool', hex: '#EAE0CE' },
      { id: 'andina', name: 'Andean Terracotta', hex: '#C76D4F' },
      { id: 'puna', name: 'Puna Sky Blue', hex: '#5487B5' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304767083-a1bb81d0.webp',
    easterEgg: {
      emoji: '🏔️',
      label: 'High-Altitude Superpower',
      fact: 'A Llama’s oval red blood cells carry extra oxygen, letting it hike calmly across sunny Andean passes above 14,500 feet (4,500 m)!'
    }
  },
  {
    level: 9,
    numberLabel: '09',
    id: 'puma',
    name: 'Puma',
    subtitle: 'The Quiet Mountain Lion of the Andes & Patagonia',
    scientificName: 'Puma concolor',
    biome: 'Andes & Patagonian Steppe',
    region: 'Andes · Patagonia · Monte',
    conservationStatus: 'Least Concern',
    funFactBadge: 'Can leap over 16 feet (5 m) in a single graceful bound',
    nextClueBadge: 'Clue 10: A swift native deer flashing a white tail across the plains',
    storageKey: 'tgp_lab_puma_v1',
    accentColor: '#C48F5A',
    palette: [
      { id: 'leonado', name: 'Puma Tawny', hex: '#C48F5A' },
      { id: 'roca', name: 'Mountain Stone', hex: '#7D8287' },
      { id: 'cordillera', name: 'Cordillera Blue', hex: '#4A6E8C' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304768232-664666bb.webp',
    easterEgg: {
      emoji: '🦁',
      label: 'The Big Cat That Purrs',
      fact: 'Unlike lions or jaguars, a Puma cannot roar—instead, it purrs like a giant housecat and makes high bird-like whistles!'
    }
  },
  {
    level: 10,
    numberLabel: '10',
    id: 'venado',
    name: 'Venado de las Pampas',
    subtitle: 'The Swift Native Deer of the Open Grasslands',
    scientificName: 'Ozotoceros bezoarticus',
    biome: 'Native Grasslands & Espinal',
    region: 'San Luis · Corrientes · Buenos Aires',
    conservationStatus: 'Endangered',
    funFactBadge: 'Natural Monument · Living emblem of wild grasslands',
    nextClueBadge: 'Clue 11: A gentle rainforest giant with a wiggly trunk planting seeds',
    storageKey: 'tgp_lab_venado_v1',
    accentColor: '#B98354',
    palette: [
      { id: 'canela', name: 'Cinnamon Coat', hex: '#B98354' },
      { id: 'crema', name: 'Soft Cream', hex: '#EFE5D1' },
      { id: 'pastizal', name: 'Grassland Green', hex: '#6A9454' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304769049-39d29ee9.webp',
    easterEgg: {
      emoji: '🌾',
      label: 'The White Signal Flag',
      fact: 'When the Venado de las Pampas bounds away, it lifts its little tail to flash the bright white underside like a signal flag to its herd!'
    }
  },
  {
    level: 11,
    numberLabel: '11',
    id: 'tapir',
    name: 'Tapir (Anta)',
    subtitle: 'The Rainforest Gardener of Misiones & the Yungas',
    scientificName: 'Tapirus terrestris',
    biome: 'Misiones Rainforest & Yungas',
    region: 'Misiones · Salta · Jujuy',
    conservationStatus: 'Vulnerable',
    funFactBadge: 'Spreads giant tree seeds · South America’s largest land mammal',
    nextClueBadge: 'Clue 12: A booming morning chorus echoing across the treetops',
    storageKey: 'tgp_lab_tapir_v1',
    accentColor: '#69625C',
    palette: [
      { id: 'selva', name: 'Rainforest Umber', hex: '#69625C' },
      { id: 'piedra', name: 'River Stone', hex: '#948F8A' },
      { id: 'verde', name: 'Deep Canopy', hex: '#3E6B48' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304770263-3506b3fa.webp',
    easterEgg: {
      emoji: '🌱',
      label: 'Watermelon-Striped Babies',
      fact: 'Baby Tapirs are born covered in pale spots and stripes that blend in like dappled sunlight on the forest floor!'
    }
  },
  {
    level: 12,
    numberLabel: '12',
    id: 'mono-aullador',
    name: 'Mono Aullador (Carayá)',
    subtitle: 'The Howler Monkey of the Paranaense Treetops',
    scientificName: 'Alouatta caraya',
    biome: 'Paranaense Rainforest',
    region: 'Corrientes · Chaco · Misiones',
    conservationStatus: 'Near Threatened',
    funFactBadge: 'Its morning chorus travels nearly 2 miles (3 km)',
    nextClueBadge: 'Final card in the How Much Do You Know About Argentina? album!',
    storageKey: 'tgp_lab_mono_aullador_v1',
    accentColor: '#486B46',
    palette: [
      { id: 'caraya', name: 'Carayá Black', hex: '#2F2C2A' },
      { id: 'dorado', name: 'Golden Coat', hex: '#D2A65A' },
      { id: 'dosel', name: 'Treetop Green', hex: '#486B46' }
    ],
    ready: true,
    plannedPhase: 'Available',
    realImagePath: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304771314-1f45fb05.webp',
    easterEgg: {
      emoji: '📣',
      label: 'Built-In Megaphone',
      fact: 'The Carayá has a special hollow bone in its throat that works like a natural drum, turning its sunrise song into the loudest voice in the forest!'
    }
  }
];

export const FAUNA_EN_BY_ID: Record<DigitableAnimalId, FaunaSpecies> = FAUNA_ARGENTINA_EN.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DigitableAnimalId, FaunaSpecies>
);
