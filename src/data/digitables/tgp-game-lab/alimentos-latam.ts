/**
 * @file alimentos-latam.ts
 * @description Catálogo de alimentos y cultivos autóctonos de Latinoamérica
 * para el sistema de drag & drop de Bichonautas Gastronómicos.
 *
 * Sprint 0 — Datos base. Las rutas de sprite se completarán en Sprint 1.
 */

export type DifficultyLevel = 'facil' | 'medio' | 'dificil';

export type FoodCategory =
  | 'cultivo_originario'
  | 'plato_tipico'
  | 'bebida'
  | 'fruta_nativa'
  | 'proteina_marina'
  | 'condimento';

export type Biome =
  | 'andes'
  | 'pampa'
  | 'patagonia'
  | 'amazonia'
  | 'misionera'
  | 'caribe'
  | 'oceano_atlantico_sur'
  | 'mesoamerica';

export interface AlimentoLatam {
  id: string;
  name: string;
  nameEs: string;          // nombre en español
  country: string[];       // ISO 3166-1 alpha-2
  biome: Biome;
  category: FoodCategory;
  bichonautaId?: string;   // Bichonauta asociado principal
  difficulty: DifficultyLevel;
  curiosity: string;       // Dato curioso para la ficha desbloqueada
  spritePath: string;      // public/game/foods/{id}.png (post-proceso)
  originYear?: string;     // Período histórico de domesticación/origen
}

export const ALIMENTOS_LATAM: AlimentoLatam[] = [
  // ── ANDES ────────────────────────────────────────────────────────────────
  {
    id: 'papa',
    name: 'Papa',
    nameEs: 'Papa (Patata)',
    country: ['PE', 'BO', 'AR', 'CL'],
    biome: 'andes',
    category: 'cultivo_originario',
    bichonautaId: 'llama',
    difficulty: 'facil',
    curiosity: 'Existen más de 4.000 variedades nativas de papa en los Andes. Los incas desarrollaron el chuño — papa deshidratada por congelación nocturna — hace 3.000 años.',
    spritePath: 'public/game/foods/papa.png',
    originYear: '8000 a.C.',
  },
  {
    id: 'quinoa',
    name: 'Quinoa',
    nameEs: 'Quinoa / Quinua',
    country: ['PE', 'BO', 'CL', 'AR'],
    biome: 'andes',
    category: 'cultivo_originario',
    bichonautaId: 'llama',
    difficulty: 'medio',
    curiosity: 'Los incas la llamaban "chisiya mama" (madre de todos los granos). La NASA la estudió como cultivo para misiones espaciales por su perfil nutricional completo.',
    spritePath: 'public/game/foods/quinoa.png',
    originYear: '5000 a.C.',
  },
  {
    id: 'chuño',
    name: 'Chuño',
    nameEs: 'Chuño',
    country: ['BO', 'PE'],
    biome: 'andes',
    category: 'cultivo_originario',
    bichonautaId: 'llama',
    difficulty: 'dificil',
    curiosity: 'Técnica de liofilización precolombina: las papas se exponen al frío nocturno del altiplano, se pisotean al amanecer para extraer agua, y se secan al sol durante días. Puede conservarse décadas.',
    spritePath: 'public/game/foods/chuño.png',
    originYear: '1000 a.C.',
  },
  {
    id: 'maiz_morado',
    name: 'Maíz Morado',
    nameEs: 'Maíz Morado',
    country: ['PE'],
    biome: 'andes',
    category: 'cultivo_originario',
    bichonautaId: 'llama',
    difficulty: 'medio',
    curiosity: 'Su color violeta intenso proviene de antocianinas — el mismo pigmento de los arándanos. Base de la chicha morada y la mazamorra morada. Cultivado en los Andes desde hace 2.500 años.',
    spritePath: 'public/game/foods/maiz_morado.png',
    originYear: '2500 a.C.',
  },
  {
    id: 'locro',
    name: 'Locro',
    nameEs: 'Locro',
    country: ['AR', 'BO', 'PY', 'PE', 'EC'],
    biome: 'andes',
    category: 'plato_tipico',
    bichonautaId: 'quirquincho',
    difficulty: 'medio',
    curiosity: 'Guiso de maíz, porotos y zapallo con origen precolombino. En Argentina es el plato nacional del 25 de Mayo. Cada región tiene su variante — andina, tucumana, boliviana.',
    spritePath: 'public/game/foods/locro.png',
    originYear: 'Prehispánico',
  },
  {
    id: 'humita',
    name: 'Humita',
    nameEs: 'Humita',
    country: ['AR', 'BO', 'CL', 'PE', 'EC'],
    biome: 'andes',
    category: 'plato_tipico',
    bichonautaId: 'quirquincho',
    difficulty: 'facil',
    curiosity: 'Pasta de maíz fresco cocida en su propia chala (hoja). Prima hermana del tamal mesoamericano. La versión argentina lleva queso y pimentón; la boliviana suele ser más dulce.',
    spritePath: 'public/game/foods/humita.png',
    originYear: 'Prehispánico',
  },
  {
    id: 'empanada_salteña',
    name: 'Empanada Salteña',
    nameEs: 'Empanada Salteña',
    country: ['AR'],
    biome: 'andes',
    category: 'plato_tipico',
    bichonautaId: 'quirquincho',
    difficulty: 'facil',
    curiosity: 'Repulgue de 13 pliegues en Salta, 14 en Tucumán. Se come con la mano sin que gotee — el caldo interior es parte del ritual. Horneada, nunca frita en el NOA.',
    spritePath: 'public/game/foods/empanada_salteña.png',
    originYear: 'S. XVIII',
  },
  {
    id: 'maiz',
    name: 'Maíz',
    nameEs: 'Maíz / Choclo',
    country: ['MX', 'PE', 'AR', 'BO', 'CO'],
    biome: 'andes',
    category: 'cultivo_originario',
    bichonautaId: 'quirquincho',
    difficulty: 'facil',
    curiosity: 'Domesticado del teocintle silvestre en Mesoamérica hace ~9.000 años. Llegó a los Andes por rutas de intercambio precolombino. Existen más de 300 variedades criollas en Latinoamérica.',
    spritePath: 'public/game/foods/maiz.png',
    originYear: '9000 a.C.',
  },

  // ── PAMPA ────────────────────────────────────────────────────────────────
  {
    id: 'mate',
    name: 'Mate',
    nameEs: 'Mate (Yerba Mate)',
    country: ['AR', 'UY', 'PY', 'BR'],
    biome: 'pampa',
    category: 'bebida',
    bichonautaId: 'carpincho',
    difficulty: 'facil',
    curiosity: 'Infusión ritual de los guaraníes. Argentina consume 6 kg de yerba per cápita por año. La UNESCO lo declaró Patrimonio Cultural Inmaterial en 2024. Se toma en ronda — solo se agradece cuando no querés más.',
    spritePath: 'public/game/foods/mate.png',
    originYear: 'Prehispánico (Guaraní)',
  },
  {
    id: 'asado',
    name: 'Asado',
    nameEs: 'Asado (Parrillada)',
    country: ['AR', 'UY'],
    biome: 'pampa',
    category: 'plato_tipico',
    bichonautaId: 'carpincho',
    difficulty: 'medio',
    curiosity: 'Los gauchos cocinaban carne sobre brasas de leña en la pampa abierta. El "asado con cuero" se hace enterrando el animal con su piel. Argentina produce ~12 millones de toneladas de carne vacuna anuales.',
    spritePath: 'public/game/foods/asado.png',
    originYear: 'S. XVII-XVIII (Gaucho)',
  },
  {
    id: 'chipa',
    name: 'Chipa',
    nameEs: 'Chipa',
    country: ['PY', 'AR'],
    biome: 'pampa',
    category: 'plato_tipico',
    bichonautaId: 'carpincho',
    difficulty: 'facil',
    curiosity: 'Pan de almidón de mandioca y queso con origen guaraní. En Paraguay se consume en Semana Santa — los trenes históricos del Gran Chaco iban acompañados por el grito "¡chipaaaa!".',
    spritePath: 'public/game/foods/chipa.png',
    originYear: 'Prehispánico (Guaraní)',
  },
  {
    id: 'dulce_de_leche',
    name: 'Dulce de Leche',
    nameEs: 'Dulce de Leche',
    country: ['AR', 'UY'],
    biome: 'pampa',
    category: 'plato_tipico',
    bichonautaId: 'carpincho',
    difficulty: 'facil',
    curiosity: 'Leche y azúcar reducidas hasta caramelizar. Argentina disputa su origen con Uruguay y hasta con Francia (confiture de lait). Consumo nacional: ~6 kg per cápita anuales. Base del alfajor cordobés.',
    spritePath: 'public/game/foods/dulce_de_leche.png',
    originYear: 'S. XIX',
  },

  // ── PATAGONIA ────────────────────────────────────────────────────────────
  {
    id: 'centolla',
    name: 'Centolla',
    nameEs: 'Centolla Patagónica',
    country: ['AR', 'CL'],
    biome: 'patagonia',
    category: 'proteina_marina',
    bichonautaId: 'pinguino',
    difficulty: 'dificil',
    curiosity: 'Paralithodes granulosa. Patas de hasta 1,2 m de envergadura. Capturada en las aguas del Canal Beagle y el Estrecho de Magallanes. Su temporada es de agosto a marzo para proteger la reproducción.',
    spritePath: 'public/game/foods/centolla.png',
    originYear: 'Pesca ancestral Yagán',
  },
  {
    id: 'merluza',
    name: 'Merluza',
    nameEs: 'Merluza Negra / Austral',
    country: ['AR', 'CL'],
    biome: 'patagonia',
    category: 'proteina_marina',
    bichonautaId: 'pinguino',
    difficulty: 'medio',
    curiosity: 'La merluza negra (Dissostichus eleginoides) vive hasta 50 años. Puede sumergirse a 3.500 m. Argentina es el segundo exportador mundial. Pesca controlada por cuotas desde 1997.',
    spritePath: 'public/game/foods/merluza.png',
  },

  // ── AMAZONÍA / MISIONERA ─────────────────────────────────────────────────
  {
    id: 'yerba_mate',
    name: 'Yerba Mate',
    nameEs: 'Yerba Mate (Ilex paraguariensis)',
    country: ['AR', 'BR', 'PY'],
    biome: 'misionera',
    category: 'cultivo_originario',
    bichonautaId: 'tucan',
    difficulty: 'facil',
    curiosity: 'Nativa de la Selva Misionera. Los guaraníes la llamaban "ca-a" (hierba sagrada). Contiene mateína — un alcaloide similar a la cafeína pero de liberación más lenta. Misiones produce el 90% de la yerba argentina.',
    spritePath: 'public/game/foods/yerba_mate.png',
    originYear: 'Prehispánico (Guaraní)',
  },
  {
    id: 'guarana',
    name: 'Guaraná',
    nameEs: 'Guaraná',
    country: ['BR'],
    biome: 'amazonia',
    category: 'fruta_nativa',
    bichonautaId: 'tucan',
    difficulty: 'dificil',
    curiosity: 'Paullinia cupana. Sus semillas tienen el doble de cafeína que el café. Los maués de Brasil la usan desde hace siglos. El fruto rojo con semilla negra parece un ojo abierto — de ahí su nombre guaraní ("ojo del pueblo").',
    spritePath: 'public/game/foods/guarana.png',
    originYear: 'Prehispánico (Maués)',
  },
  {
    id: 'acai',
    name: 'Açaí',
    nameEs: 'Açaí (Palmito Açaí)',
    country: ['BR'],
    biome: 'amazonia',
    category: 'fruta_nativa',
    bichonautaId: 'tucan',
    difficulty: 'medio',
    curiosity: 'Euterpe oleracea. Fruto de palmera amazónica con 10 veces más antioxidantes que el vino tinto. Las comunidades ribereñas del Pará lo consumen diariamente con tapioca. El "açaí na tigela" brasileño popularizó el fruto globalmente en los 2000.',
    spritePath: 'public/game/foods/acai.png',
  },

  // ── MESOAMÉRICA (alimentos de intercambio pan-latinoamericano) ───────────
  {
    id: 'cacao',
    name: 'Cacao',
    nameEs: 'Cacao (Theobroma cacao)',
    country: ['MX', 'VE', 'EC', 'PE', 'BR'],
    biome: 'mesoamerica',
    category: 'cultivo_originario',
    difficulty: 'dificil',
    curiosity: 'Theobroma: "alimento de los dioses". Los mayas lo usaban como moneda y en rituales funerarios. El chocolate llegó a Europa sin azúcar — los europeos lo endulzaron. Ecuador produce cacao fino "Nacional" considerado el mejor del mundo.',
    spritePath: 'public/game/foods/cacao.png',
    originYear: '3900 a.C. (Olmeca)',
  },
  {
    id: 'aji',
    name: 'Ají / Chile',
    nameEs: 'Ají (Capsicum)',
    country: ['MX', 'PE', 'BO', 'AR', 'CO'],
    biome: 'andes',
    category: 'condimento',
    difficulty: 'medio',
    curiosity: 'Domesticado en Ecuador y el suroeste amazónico hace ~8.000 años. Existen más de 50 especies silvestres. La capsaicina —el compuesto picante— es un irritante mamífero pero las aves son inmunes a él (así dispersan las semillas).',
    spritePath: 'public/game/foods/aji.png',
    originYear: '6000 a.C.',
  },
];

/** Mapa de acceso rápido por ID */
export const ALIMENTOS_BY_ID: Record<string, AlimentoLatam> = Object.fromEntries(
  ALIMENTOS_LATAM.map((a) => [a.id, a])
);

/** Filtra alimentos por bioma */
export function alimentosPorBioma(biome: Biome): AlimentoLatam[] {
  return ALIMENTOS_LATAM.filter((a) => a.biome === biome);
}

/** Filtra alimentos por Bichonauta */
export function alimentosPorBichonauta(bichonautaId: string): AlimentoLatam[] {
  return ALIMENTOS_LATAM.filter((a) => a.bichonautaId === bichonautaId);
}
