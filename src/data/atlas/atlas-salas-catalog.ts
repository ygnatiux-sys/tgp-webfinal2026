/**
 * src/data/atlas/atlas-salas-catalog.ts
 * Catálogo liviano de salas temáticas del Atlas TGP.
 * IMPORTANTE: No importa React Flow ni los grafos internos de nodos/aristas.
 * Imágenes cacheadas en Cloudflare R2 (origen Wikimedia Commons / dominio público).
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
  | 'Edad Moderna'
  | 'Siglos XIX–XX'
  | 'Transversal';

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
  href: string;
  esExterna?: boolean;
  estado: 'interactiva' | 'hub';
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
  'Edad Moderna',
  'Siglos XIX–XX',
  'Transversal',
];

export const ATLAS_SALAS_CATALOG: AtlasSalaItem[] = [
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
    href: 'https://grafo.thegreatpuzzleproject.com/?hub=tango',
    esExterna: true,
    estado: 'hub',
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
    href: 'https://grafo.thegreatpuzzleproject.com/?hub=arqueosemiotica-material',
    esExterna: true,
    estado: 'hub',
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
    href: 'https://grafo.thegreatpuzzleproject.com/?hub=historia-argentina-1880-1910',
    esExterna: true,
    estado: 'hub',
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
    href: 'https://grafo.thegreatpuzzleproject.com/?hub=gnosticismo',
    esExterna: true,
    estado: 'hub',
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
    href: 'https://grafo.thegreatpuzzleproject.com/?hub=pie-linguistica-global',
    esExterna: true,
    estado: 'hub',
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
    href: 'https://grafo.thegreatpuzzleproject.com/?hub=erotica-oriente-occidente',
    esExterna: true,
    estado: 'hub',
  },
];

export function getAtlasSalaBySlug(slug: string): AtlasSalaItem | undefined {
  return ATLAS_SALAS_CATALOG.find((s) => s.slug === slug);
}
