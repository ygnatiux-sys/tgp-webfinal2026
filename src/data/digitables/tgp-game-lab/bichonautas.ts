/**
 * @file bichonautas.ts
 * @description Registro canónico de los personajes del juego "Bichonautas Gastronómicos".
 * Cada Bichonauta representa un animal autóctono de Latinoamérica con su bioma,
 * alimentos asociados, paleta de color y mapa de expresiones faciales.
 *
 * Sprint 0 — Datos base. Las rutas de sprite se completarán en Sprint 1
 * una vez procesadas las imágenes fuente con scripts/assets/process_sprites.py
 */

export type Expression =
  | 'alegria'
  | 'sorpresa'
  | 'duda'
  | 'risa'
  | 'susto'
  | 'enojo'
  | 'euforia'
  | 'entusiasmo'
  | 'bienvenida'
  | 'carinoso'
  | 'maniatico'
  | 'histerico'
  | 'paranoico'
  | 'impulsivo';

export type Biome =
  | 'andes'
  | 'pampa'
  | 'patagonia'
  | 'amazonia'
  | 'misionera'
  | 'oceano_atlantico_sur';

export interface ExpressionMap {
  alegria: string;
  sorpresa?: string;
  duda?: string;
  risa?: string;
  susto?: string;
  enojo?: string;
  // Expresiones únicas por personaje
  [key: string]: string | undefined;
}

export interface Bichonauta {
  id: string;
  name: string;
  fullName: string;
  biome: Biome;
  country: string[];
  foods: string[]; // IDs de alimentos en alimentos-latam.ts
  expressionKeys: Expression[];
  expressionLabels: Record<string, string>; // key -> etiqueta display
  palette: {
    primary: string;
    secondary: string;
    accent: string;
  };
  spriteFull: string;    // public/game/characters/{id}/{id}-full.png (post-proceso)
  spriteSheet: string;   // public/game/characters/{id}/{id}-expressions.png (post-proceso)
  spriteManifest: string; // public/game/characters/{id}/manifest.json (post-proceso)
  trait: string;         // Rasgo de personalidad para diálogos
}

export const BICHONAUTAS: Bichonauta[] = [
  {
    id: 'llama',
    name: 'Llama',
    fullName: 'Llama Andina',
    biome: 'andes',
    country: ['PE', 'BO', 'AR', 'CL'],
    foods: ['papa', 'quinoa', 'chuño', 'maiz_morado'],
    expressionKeys: ['alegria', 'sorpresa', 'duda', 'risa', 'susto', 'enojo'],
    expressionLabels: {
      alegria:  'Alegría',
      sorpresa: 'Sorpresa',
      duda:     'Duda',
      risa:     'Risa',
      susto:    'Susto',
      enojo:    'Enojo',
    },
    palette: {
      primary:   '#E8D5B0', // beige lana
      secondary: '#C0392B', // rojo poncho
      accent:    '#1ABC9C', // turquesa tejido
    },
    spriteFull:      'public/game/characters/llama/llama-full.png',
    spriteSheet:     'public/game/characters/llama/llama-expressions.png',
    spriteManifest:  'public/game/characters/llama/manifest.json',
    trait: 'Elegante y filosófica. Habla en máximas cortas. Odia que la apuren.',
  },
  {
    id: 'carpincho',
    name: 'Carpincho',
    fullName: 'Carpincho Viajero',
    biome: 'pampa',
    country: ['AR', 'UY', 'BR', 'PY', 'VE'],
    foods: ['mate', 'asado', 'chipa', 'dulce_de_leche'],
    expressionKeys: ['alegria', 'sorpresa', 'duda', 'risa', 'susto', 'enojo'],
    expressionLabels: {
      alegria:  'Alegría',
      sorpresa: 'Sorpresa',
      duda:     'Duda',
      risa:     'Risa',
      susto:    'Susto',
      enojo:    'Enojo',
    },
    palette: {
      primary:   '#8B6914', // marrón carpincho
      secondary: '#D4A853', // cuero mochila
      accent:    '#F5F5DC', // beige panza
    },
    spriteFull:      'public/game/characters/carpincho/carpincho-full.png',
    spriteSheet:     'public/game/characters/carpincho/carpincho-expressions.png',
    spriteManifest:  'public/game/characters/carpincho/manifest.json',
    trait: 'Relajado y bonachón. El más zen del grupo. Tiene mochila porque siempre está "de paso".',
  },
  {
    id: 'quirquincho',
    name: 'Quirquincho',
    fullName: 'Quirquincho Serrano',
    biome: 'andes',
    country: ['AR', 'BO', 'PY', 'CL', 'PE'],
    foods: ['locro', 'humita', 'empanada_salteña', 'maiz'],
    expressionKeys: ['alegria', 'sorpresa', 'duda', 'risa', 'susto', 'enojo'],
    expressionLabels: {
      alegria:  'Alegría',
      sorpresa: 'Sorpresa',
      duda:     'Duda',
      risa:     'Risa',
      susto:    'Susto',
      enojo:    'Enojo',
    },
    palette: {
      primary:   '#B0A090', // gris acorazado
      secondary: '#D4A853', // dorado bufanda
      accent:    '#FF8C61', // nariz rosada
    },
    spriteFull:      'public/game/characters/quirquincho/quirquincho-full.png',
    spriteSheet:     'public/game/characters/quirquincho/quirquincho-expressions.png',
    spriteManifest:  'public/game/characters/quirquincho/manifest.json',
    trait: 'Intelectual con anteojos. Cita autores sin que nadie se lo pida. En realidad es muy tímido.',
  },
  {
    id: 'ballena',
    name: 'Ballena',
    fullName: 'Ballena Franca Austral',
    biome: 'oceano_atlantico_sur',
    country: ['AR'],
    foods: ['centolla', 'krill', 'mariscos_patagonicos', 'algas'],
    // La Ballena tiene un set de expresiones propio — todas positivas/juguetona
    expressionKeys: ['alegria', 'euforia', 'entusiasmo', 'risa', 'bienvenida', 'carinoso'],
    expressionLabels: {
      alegria:     'Alegría Radiante',
      euforia:     'Euforia Saltarina',
      entusiasmo:  'Entusiasmo Curioso',
      risa:        'Risa Contagiosa',
      bienvenida:  'Bienvenida Calurosa',
      carinoso:    'Cariñoso (Abrazo)',
    },
    palette: {
      primary:   '#1A1A2E', // negro azulado
      secondary: '#E8E8E8', // blanco panza
      accent:    '#FF69B4', // rosa flores collar
    },
    spriteFull:      'public/game/characters/ballena/ballena-full.png',
    spriteSheet:     'public/game/characters/ballena/ballena-expressions.png',
    spriteManifest:  'public/game/characters/ballena/manifest.json',
    trait: 'Exuberante y contagiosamente feliz. Campeona de la empatía. Nunca ha tenido un mal día.',
  },
  {
    id: 'pinguino',
    name: 'Pingüino',
    fullName: 'Pingüino Patagónico',
    biome: 'patagonia',
    country: ['AR', 'CL'],
    foods: ['merluza', 'centolla', 'frutos_del_mar', 'manzana_fuji'],
    expressionKeys: ['alegria', 'sorpresa', 'duda', 'risa', 'susto', 'enojo'],
    expressionLabels: {
      alegria:  'Alegría (Nerviosa)',
      sorpresa: 'Sorpresa (Inesperada)',
      duda:     'Duda (Preocupada)',
      risa:     'Risa Frenética',
      susto:    'Susto (Pánico)',
      enojo:    'Enojo (Frustrado)',
    },
    palette: {
      primary:   '#1C1C1C', // negro penacho
      secondary: '#F5F5F5', // blanco panza
      accent:    '#5BC8D4', // celeste gorro/bufanda
    },
    spriteFull:      'public/game/characters/pinguino/pinguino-full.png',
    spriteSheet:     'public/game/characters/pinguino/pinguino-expressions.png',
    spriteManifest:  'public/game/characters/pinguino/manifest.json',
    trait: 'Ansiosa y dramaticón. Todo le parece catastrófico. Pero cuando ríe, es incontenible.',
  },
  {
    id: 'tucan',
    name: 'Tucán',
    fullName: 'Tucán Misionero',
    biome: 'misionera',
    country: ['AR', 'BR', 'PY'],
    foods: ['yerba_mate', 'frutas_tropicales', 'guarana', 'acai'],
    // El Tucán tiene su propio set de expresiones — más intensas y teatrales
    expressionKeys: ['alegria', 'euforia', 'duda', 'risa', 'susto', 'enojo'],
    expressionLabels: {
      alegria:  'Alegría Maniaca',
      euforia:  'Euforia Histérica',
      duda:     'Duda Inquieta',
      risa:     'Risa Compulsiva',
      susto:    'Susto Paranoico',
      enojo:    'Enojo Impulsivo',
    },
    palette: {
      primary:   '#1A1A1A', // negro plumas
      secondary: '#FF6B00', // naranja pico
      accent:    '#FFD700', // dorado birrete
    },
    spriteFull:      'public/game/characters/tucan/tucan-full.png',
    spriteSheet:     'public/game/characters/tucan/tucan-expressions.png',
    spriteManifest:  'public/game/characters/tucan/manifest.json',
    trait: 'Profesor autodeclarado. Sabe todo y lo recuerda con teatro. Su birrete cae en los momentos de pánico.',
  },
];

/** Mapa de acceso rápido por ID */
export const BICHONAUTAS_BY_ID: Record<string, Bichonauta> = Object.fromEntries(
  BICHONAUTAS.map((b) => [b.id, b])
);
