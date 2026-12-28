/**
 * src/lib/bentoGraphDb.ts
 * Capa de acceso a datos aislada exclusivamente para `DB_BENTO_GRAPH` (tgp-bento-graph).
 * Cumple con la Regla de Oro: JAMÁS toca `tgp-panlingua` ni `tgp-vault-db`.
 * Incluye fallback en memoria / archivo local para `astro dev` sin Cloudflare local binding.
 * TGP Graph Engine v3: Incluye geolocalización granular 1:1 (city_name, lat, lng) y multi-temas (topics_json).
 */

export interface RagBookPreviewItem {
  titulo: string;
  autor?: string;
  tipo: 'obra_propia' | 'mencion';
}

export interface EcosystemLink {
  tipo: 'web' | 'alternative' | 'ediciones' | 'hemeroteca' | 'atlas' | string;
  titulo: string;
  url: string;
}

export interface BentoSala {
  id: string;
  slug: string;
  titulo: string;
  subtitulo?: string;
  descripcion_breve?: string;
  destino_editorial_principal?: string;
  acceso?: 'publica' | 'miembros' | string;
  orden?: number;
  ecosystem_links?: EcosystemLink[];
}

export interface BentoHub {
  id: string;
  title: string;
  era?: string;
  description?: string;
  cover_image_url?: string;
  parent_hub_id?: string | null;
  sala_slug?: string;
  acceso?: 'publica' | 'miembros' | string;
  ecosystem_links?: EcosystemLink[];
  created_at?: string;
}

export interface BentoNode {
  id: string;
  label: string;
  type: 'autor' | 'obra' | 'concepto' | 'acontecimiento';
  google_kg_id?: string;
  wikidata_qid?: string;
  primary_image_url?: string;
  images_array_json: string; // JSON stringified string[]
  summary?: string;
  epoch?: string;
  year_start?: number | null;
  year_end?: number | null;
  decade?: string | null;
  region?: string | null;
  city_name?: string | null;
  lat?: number | null;
  lng?: number | null;
  topics_json?: string; // JSON stringified string[]
  status: 'grounded' | 'auto_soma_pending';
  estatuto_grafo?: 'canonico' | 'semilla_chat' | string;
  is_vivero_anchor?: boolean;
  metadata_json?: string;
  external_sync_id?: string | null;
  created_at?: string;
  hub_ids?: string[];
  hub_id?: string;
  generation?: number;
  ecosystem_links?: EcosystemLink[];
  rag_books_count?: number;
  rag_books_preview_json?: string | null;
  rag_books_preview?: RagBookPreviewItem[];
}

export interface BentoEdge {
  id: string;
  source_id: string;
  target_id: string;
  layer?: 'analitica' | 'analogica' | string;
  category?: 'ANALITICA' | 'ANALOGICA' | 'FILIACION' | 'TENSION' | 'RED_SOCIAL' | 'PRODUCCION' | 'ESTRUCTURAL' | string;
  relation_label: string;
  relation_type?: string;
  legacy_relation_type?: string | null;
  weight?: number;
  evidence_count?: number;
  evidence_refs_json?: string;
  last_reinforced_at?: string | null;
  external_sync_id?: string | null;
  book_or_source_title?: string;
  evidence_book?: string;
  edge_image_url?: string;
  edge_images_array_json?: string;
  evidence_note?: string;
  estatuto_grafo?: 'canonico' | 'semilla_chat' | string;
  metadata_json?: string;
  created_at?: string;
}

export interface BentoReport {
  id: string;
  hub_id?: string | null;
  prompt: string;
  title?: string;
  report_markdown: string;
  new_nodes_added_json?: string;
  created_at?: string;
}

/**
 * Extrae las etiquetas temáticas (topics) de un nodo de forma segura.
 */
export function parseNodeTopics(node: BentoNode): string[] {
  if (node.topics_json) {
    try {
      const parsed = JSON.parse(node.topics_json);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((t) => String(t).trim()).filter(Boolean);
      }
    } catch {}
  }
  if (node.metadata_json) {
    try {
      const meta = JSON.parse(node.metadata_json);
      if (Array.isArray(meta.topics) && meta.topics.length > 0) {
        return meta.topics.map((t: any) => String(t).trim()).filter(Boolean);
      }
      if (typeof meta.discipline === 'string' && meta.discipline.trim()) {
        return meta.discipline
          .split(/[\/,;]+/)
          .map((s: string) => s.trim())
          .filter(Boolean);
      }
    } catch {}
  }
  return [];
}

// Estado inicial semilla de demostración para cuando la base está recién creada o en dev local
export const SEED_HUBS: BentoHub[] = [
  {
    id: 'hub-toledo-alfonso-x',
    title: 'Escuela de Traductores de Toledo (Alfonso X)',
    era: 'Siglo XIII (1220 - 1284)',
    description: 'Scriptorium real en Toledo donde sabios judíos, árabes y cristianos tradujeron tratados astronómicos, ópticos y herméticos al castellano y latín.',
    cover_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Alfonso_X_el_Sabio_-_Cantigas_de_Santa_Maria.jpg?width=800',
    parent_hub_id: null,
    created_at: new Date().toISOString()
  },
  {
    id: 'hub-palermo-federico-ii',
    title: 'Corte de Federico II Hohenstaufen (Palermo)',
    era: 'Siglo XIII (1212 - 1250)',
    description: 'La Magna Curia siciliana del Stupor Mundi en Palermo: cruce de filosofía árabe (Averroes), escolástica, matemática pisana y astrología cortesana.',
    cover_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800',
    parent_hub_id: null,
    created_at: new Date().toISOString()
  },
  {
    id: 'hub-hermetismo-renacentista',
    title: 'Hermetismo y Polimatía Barroca',
    era: 'Siglos XVI - XVII',
    description: 'Red de eruditos, tratados cifrados, egiptología temprana y cosmología hermética europea.',
    cover_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Athanasius_Kircher_Portrait.jpg?width=800',
    parent_hub_id: null,
    created_at: new Date().toISOString()
  },
  {
    id: 'hub-revolucion-cientifica',
    title: 'Revolución Científica y Alquimia',
    era: 'Siglos XVII - XVIII',
    description: 'Intersección entre filosofía natural, óptica, matemática y manuscritos alquímicos.',
    cover_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Sir_Isaac_Newton_(1643-1727).jpg?width=800',
    parent_hub_id: null,
    created_at: new Date().toISOString()
  },
  {
    id: 'hub-utopias-edad-moderna',
    title: 'Utopías de la Edad Moderna',
    era: 'Siglos XVI - XVII',
    description: 'Proyectos de ciudades ideales, repúblicas filosóficas y reformas del saber.',
    cover_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Utopia_More_1516.jpg?width=800',
    parent_hub_id: null,
    created_at: new Date().toISOString()
  }
];

export const SEED_NODES: BentoNode[] = [
  {
    id: 'node-athanasius-kircher',
    label: 'Athanasius Kircher',
    type: 'autor',
    google_kg_id: 'kg:/m/01587p',
    wikidata_qid: 'Q76738',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Athanasius_Kircher_Portrait.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Athanasius_Kircher_Portrait.jpg?width=800',
      'https://commons.wikimedia.org/wiki/Special:FilePath/Kircher_-_Oedipus_Aegyptiacus,_1652_-_4937007.tif?width=800'
    ]),
    summary: 'Polímata jesuita alemán en el Collegio Romano, autor de Oedipus Aegyptiacus y Mundus Subterraneus. Nexo clave entre la egiptología barroca, la óptica y la combinatoria.',
    epoch: '1602 - 1680',
    year_start: 1602,
    year_end: 1680,
    decade: '1640s',
    region: 'Roma / Italia',
    city_name: 'Roma',
    lat: 41.8986,
    lng: 12.4768,
    topics_json: JSON.stringify(['Hermetismo', 'Óptica', 'Egiptología', 'Matemática']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Egiptología / Polimatía' }),
    hub_ids: ['hub-hermetismo-renacentista', 'hub-revolucion-cientifica']
  },
  {
    id: 'node-isaac-newton',
    label: 'Isaac Newton',
    type: 'autor',
    google_kg_id: 'kg:/m/03s9v',
    wikidata_qid: 'Q935',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Sir_Isaac_Newton_(1643-1727).jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Sir_Isaac_Newton_(1643-1727).jpg?width=800',
      'https://commons.wikimedia.org/wiki/Special:FilePath/Prinicipia-title.png?width=800'
    ]),
    summary: 'Físico, matemático y estudioso de la cronología antigua y la alquimia en Cambridge y Londres. Sus manuscritos conectan la mecánica celeste con las proporciones del Templo de Salomón.',
    epoch: '1643 - 1727',
    year_start: 1643,
    year_end: 1727,
    decade: '1680s',
    region: 'Cambridge / Inglaterra',
    city_name: 'Cambridge',
    lat: 52.2053,
    lng: 0.1218,
    topics_json: JSON.stringify(['Alquimia', 'Matemática', 'Óptica', 'Filosofía Natural']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Física / Cronología / Alquimia' }),
    hub_ids: ['hub-revolucion-cientifica', 'hub-hermetismo-renacentista']
  },
  {
    id: 'node-tommaso-campanella',
    label: 'Tommaso Campanella',
    type: 'autor',
    google_kg_id: 'kg:/m/01w5f_',
    wikidata_qid: 'Q191850',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Tommaso_Campanella.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Tommaso_Campanella.jpg?width=800',
      'https://commons.wikimedia.org/wiki/Special:FilePath/Civitas_Solis_1623.jpg?width=800'
    ]),
    summary: 'Filósofo dominico italiano, autor de La Ciudad del Sol (Civitas Solis), donde diseña una teocracia astrológica y enciclopédica con muros pedagógicos.',
    epoch: '1568 - 1639',
    year_start: 1568,
    year_end: 1639,
    decade: '1600s',
    region: 'Nápoles / Italia',
    city_name: 'Nápoles',
    lat: 40.8518,
    lng: 14.2681,
    topics_json: JSON.stringify(['Hermetismo', 'Astrología', 'Escolástica', 'Utopía']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Filosofía Política / Hermetismo' }),
    hub_ids: ['hub-utopias-edad-moderna', 'hub-hermetismo-renacentista']
  },
  {
    id: 'node-gottfried-leibniz',
    label: 'Gottfried Wilhelm Leibniz',
    type: 'autor',
    google_kg_id: 'kg:/m/0397r',
    wikidata_qid: 'Q9047',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Christoph_Bernhard_Francke_-_Bildnis_des_Philosophen_Leibniz_(ca._1695).jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Christoph_Bernhard_Francke_-_Bildnis_des_Philosophen_Leibniz_(ca._1695).jpg?width=800'
    ]),
    summary: 'Polímata y filósofo alemán, creador de la Characteristica Universalis y el cálculo infinitesimal. Mantuvo correspondencia directa con Kircher.',
    epoch: '1646 - 1716',
    year_start: 1646,
    year_end: 1716,
    decade: '1680s',
    region: 'Hannover / Alemania',
    city_name: 'Hannover',
    lat: 52.3759,
    lng: 9.7320,
    topics_json: JSON.stringify(['Matemática', 'Escolástica', 'Filosofía Natural', 'Combinatoria']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Combinatoria / Matemática / Metafísica' }),
    hub_ids: ['hub-revolucion-cientifica', 'hub-hermetismo-renacentista']
  },
  {
    id: 'node-giordano-bruno',
    label: 'Giordano Bruno',
    type: 'autor',
    google_kg_id: 'kg:/m/03871',
    wikidata_qid: 'Q36303',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Giordano_Bruno.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Giordano_Bruno.jpg?width=800'
    ]),
    summary: 'Filósofo, astrónomo y mnemonista italiano. Defendió la infinitud del cosmos y el arte hermético de la memoria.',
    epoch: '1548 - 1600',
    year_start: 1548,
    year_end: 1600,
    decade: '1580s',
    region: 'Roma / Nápoles',
    city_name: 'Roma',
    lat: 41.8955,
    lng: 12.4723,
    topics_json: JSON.stringify(['Hermetismo', 'Astrología', 'Filosofía Natural']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Cosmología / Arte de la Memoria' }),
    hub_ids: ['hub-hermetismo-renacentista', 'hub-utopias-edad-moderna']
  },
  {
    id: 'node-robert-boyle',
    label: 'Robert Boyle',
    type: 'autor',
    google_kg_id: 'kg:/m/06j92',
    wikidata_qid: 'Q43393',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800'
    ]),
    summary: 'Filósofo natural anglo-irlandés, pionero de la química experimental moderna y cofundador de la Royal Society en Londres.',
    epoch: '1627 - 1691',
    year_start: 1627,
    year_end: 1691,
    decade: '1660s',
    region: 'Londres / Inglaterra',
    city_name: 'Londres',
    lat: 51.5074,
    lng: -0.1278,
    topics_json: JSON.stringify(['Alquimia', 'Filosofía Natural', 'Óptica']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Química Experimental / Filosofía Corpuscular' }),
    hub_ids: ['hub-revolucion-cientifica']
  },
  // ── UNIVERSO SIGLO XIII: ESCUELA DE TOLEDO (ALFONSO X) Y CORTE DE PALERMO (FEDERICO II) ──
  {
    id: 'node-alfonso-x',
    label: 'Alfonso X el Sabio',
    type: 'autor',
    google_kg_id: 'kg:/m/01828g',
    wikidata_qid: 'Q47595',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Alfonso_X_el_Sabio_-_Cantigas_de_Santa_Maria.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Alfonso_X_el_Sabio_-_Cantigas_de_Santa_Maria.jpg?width=800'
    ]),
    summary: 'Rey de Castilla y León, mecenas e impulsor de las Tablas Alfonsíes y del Lapidario en la Escuela de Traductores de Toledo.',
    epoch: '1221 - 1284',
    year_start: 1221,
    year_end: 1284,
    decade: '1250s',
    region: 'Toledo / Castilla',
    city_name: 'Toledo',
    lat: 39.8628,
    lng: -4.0273,
    topics_json: JSON.stringify(['Astrología', 'Filosofía Árabe', 'Filosofía Judía', 'Matemática']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Astronomía / Traducción / Mecenazgo' }),
    hub_ids: ['hub-toledo-alfonso-x']
  },
  {
    id: 'node-yehuda-ben-moshe',
    label: 'Yehuda ben Moshe ha-Kohen',
    type: 'autor',
    google_kg_id: 'kg:/m/0yehuda',
    wikidata_qid: 'Q3187904',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Lapidario_Alfonso_X.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Lapidario_Alfonso_X.jpg?width=800'
    ]),
    summary: 'Astrónomo, médico y traductor judío de la corte toledana de Alfonso X; coautor de las Tablas Alfonsíes y traductor del Lapidario.',
    epoch: '1200 - 1278',
    year_start: 1200,
    year_end: 1278,
    decade: '1250s',
    region: 'Toledo / Castilla',
    city_name: 'Toledo',
    lat: 39.8628,
    lng: -4.0273,
    topics_json: JSON.stringify(['Filosofía Judía', 'Astrología', 'Filosofía Árabe', 'Matemática']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Astronomía Judía / Traducción Árabe-Castellana' }),
    hub_ids: ['hub-toledo-alfonso-x']
  },
  {
    id: 'node-gerardo-cremona',
    label: 'Gerardo de Cremona',
    type: 'autor',
    google_kg_id: 'kg:/m/02r9_z',
    wikidata_qid: 'Q312736',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Gerardus_Cremonensis.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Gerardus_Cremonensis.jpg?width=800'
    ]),
    summary: 'Principal traductor latino de la Escuela de Toledo; vertió del árabe el Almagesto de Ptolomeo, el Canon de Avicena y tratados de óptica y álgebra.',
    epoch: '1114 - 1187',
    year_start: 1114,
    year_end: 1187,
    decade: '1170s',
    region: 'Toledo / Castilla',
    city_name: 'Toledo',
    lat: 39.8628,
    lng: -4.0273,
    topics_json: JSON.stringify(['Filosofía Árabe', 'Astrología', 'Matemática', 'Óptica']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Traducción Greco-Árabe / Astronomía' }),
    hub_ids: ['hub-toledo-alfonso-x']
  },
  {
    id: 'node-federico-ii',
    label: 'Federico II Hohenstaufen',
    type: 'autor',
    google_kg_id: 'kg:/m/02Y_0',
    wikidata_qid: 'Q130221',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800'
    ]),
    summary: 'Emperador del Sacro Imperio y Rey de Sicilia (Stupor Mundi). Convirtió su corte en Palermo en un laboratorio de diálogo con filósofos árabes y judíos.',
    epoch: '1194 - 1250',
    year_start: 1194,
    year_end: 1250,
    decade: '1230s',
    region: 'Palermo / Sicilia',
    city_name: 'Palermo',
    lat: 38.1157,
    lng: 13.3615,
    topics_json: JSON.stringify(['Escolástica', 'Filosofía Árabe', 'Filosofía Judía', 'Filosofía Natural']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Filosofía Natural / Cetrería / Cuestiones Sicilianas' }),
    hub_ids: ['hub-palermo-federico-ii']
  },
  {
    id: 'node-michael-scot',
    label: 'Michael Scot',
    type: 'autor',
    google_kg_id: 'kg:/m/01w9_s',
    wikidata_qid: 'Q356107',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Scot.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Scot.jpg?width=800'
    ]),
    summary: 'Polímata, astrólogo y traductor escocés. Formado en Toledo (donde tradujo a Alpetragio y Averroes) y luego astrólogo imperial en la corte de Federico II en Palermo.',
    epoch: '1175 - 1232',
    year_start: 1175,
    year_end: 1232,
    decade: '1220s',
    region: 'Palermo / Toledo',
    city_name: 'Palermo',
    lat: 38.1157,
    lng: 13.3615,
    topics_json: JSON.stringify(['Astrología', 'Alquimia', 'Filosofía Árabe', 'Escolástica']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Astrología / Averroísmo / Alquimia' }),
    hub_ids: ['hub-palermo-federico-ii', 'hub-toledo-alfonso-x']
  },
  {
    id: 'node-fibonacci',
    label: 'Leonardo de Pisa (Fibonacci)',
    type: 'autor',
    google_kg_id: 'kg:/m/02_9m',
    wikidata_qid: 'Q8763',
    primary_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800',
    images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800'
    ]),
    summary: 'Matemático pisano que introdujo la numeración indo-arábiga en Europa y dedicó su Liber Quadratorum al emperador Federico II tras debatir en su corte.',
    epoch: '1170 - 1240',
    year_start: 1170,
    year_end: 1240,
    decade: '1220s',
    region: 'Pisa / Sicilia',
    city_name: 'Pisa',
    lat: 43.7228,
    lng: 10.4017,
    topics_json: JSON.stringify(['Matemática', 'Filosofía Árabe']),
    status: 'grounded',
    metadata_json: JSON.stringify({ discipline: 'Matemática / Álgebra Árabe' }),
    hub_ids: ['hub-palermo-federico-ii']
  }
];

export const SEED_EDGES: BentoEdge[] = [
  {
    id: 'edge-kircher-newton',
    source_id: 'node-athanasius-kircher',
    target_id: 'node-isaac-newton',
    category: 'FILIACION',
    relation_type: 'Influyó en',
    relation_label: 'Influyó en estudios de óptica y cronología mediante',
    weight: 9,
    book_or_source_title: 'Ars Magna Lucis et Umbrae (1646) & Oedipus Aegyptiacus (1652)',
    evidence_book: 'Ars Magna Lucis et Umbrae (1646) & Oedipus Aegyptiacus (1652)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Ars_magna_lucis_et_umbrae_frontispiece.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Ars_magna_lucis_et_umbrae_frontispiece.jpg?width=800'
    ]),
    evidence_note: 'Newton consultó las tablas cronológicas egipcias y los experimentos ópticos del tratado de Kircher para sus propios cuadernos sobre la antigüedad de los reinos.'
  },
  {
    id: 'edge-campanella-kircher',
    source_id: 'node-tommaso-campanella',
    target_id: 'node-athanasius-kircher',
    category: 'FILIACION',
    relation_type: 'Sistematizó a',
    relation_label: 'Inspiró el modelo de saber enciclopédico y solar en',
    weight: 8,
    book_or_source_title: 'Civitas Solis (La Ciudad del Sol, 1623)',
    evidence_book: 'Civitas Solis (La Ciudad del Sol, 1623)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Civitas_Solis_1623.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Civitas_Solis_1623.jpg?width=800'
    ]),
    evidence_note: 'La arquitectura visual del saber universal en los siete círculos de La Ciudad del Sol anticipa el teatro enciclopédico del Museo Kircheriano en Roma.'
  },
  {
    id: 'edge-kircher-leibniz',
    source_id: 'node-athanasius-kircher',
    target_id: 'node-gottfried-leibniz',
    category: 'RED_SOCIAL',
    relation_type: 'Mantuvo correspondencia con',
    relation_label: 'Mantuvo correspondencia sobre combinatoria y lengua universal con',
    weight: 9,
    book_or_source_title: 'Ars Magna Sciendi (1669) & De Arte Combinatoria (1666)',
    evidence_book: 'Ars Magna Sciendi (1669) & De Arte Combinatoria (1666)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Ars_magna_lucis_et_umbrae_frontispiece.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Ars_magna_lucis_et_umbrae_frontispiece.jpg?width=800'
    ]),
    evidence_note: 'Leibniz intercambió cartas con Kircher en 1670 celebrando su Polygraphia Nova y la búsqueda de un alfabeto de los pensamientos humanos.'
  },
  {
    id: 'edge-newton-leibniz-polemica',
    source_id: 'node-isaac-newton',
    target_id: 'node-gottfried-leibniz',
    category: 'TENSION',
    relation_type: 'Polemizó con',
    relation_label: 'Polemizó por la prioridad del cálculo y el espacio absoluto con',
    weight: 10,
    book_or_source_title: 'Commercium Epistolicum (1712) & Correspondencia Leibniz-Clarke (1715)',
    evidence_book: 'Commercium Epistolicum (1712) & Correspondencia Leibniz-Clarke (1715)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Prinicipia-title.png?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Prinicipia-title.png?width=800'
    ]),
    evidence_note: 'Disputa filosófica y matemática central de la Ilustración temprana entre la mecánica newtoniana y la monadología relacional de Leibniz.'
  },
  {
    id: 'edge-bruno-campanella',
    source_id: 'node-giordano-bruno',
    target_id: 'node-tommaso-campanella',
    category: 'FILIACION',
    relation_type: 'Influyó en',
    relation_label: 'Influyó en la cosmología heliocéntrica y reforma hermética de',
    weight: 8,
    book_or_source_title: 'La Cena de le Ceneri (1584) & Apologia pro Galileo (1622)',
    evidence_book: 'La Cena de le Ceneri (1584) & Apologia pro Galileo (1622)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Giordano_Bruno.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Giordano_Bruno.jpg?width=800'
    ]),
    evidence_note: 'Ambos dominicos napolitanos compartieron la matriz filosófica de Telesio y la visión de una reforma cosmológica solar.'
  },
  {
    id: 'edge-boyle-newton',
    source_id: 'node-robert-boyle',
    target_id: 'node-isaac-newton',
    category: 'RED_SOCIAL',
    relation_type: 'Colaboró con',
    relation_label: 'Intercambió recetas alquímicas y ensayos corpusculares con',
    weight: 8,
    book_or_source_title: 'The Sceptical Chymist (1661) & De Natura Acidorum',
    evidence_book: 'The Sceptical Chymist (1661) & De Natura Acidorum',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800'
    ]),
    evidence_note: 'Boyle y Newton mantuvieron un intenso intercambio experimental sobre la transmutación metálica y la filosofía corpuscular en la Royal Society.'
  },
  {
    id: 'edge-boyle-kircher-refutacion',
    source_id: 'node-robert-boyle',
    target_id: 'node-athanasius-kircher',
    category: 'TENSION',
    relation_type: 'Refutó / Se opuso a',
    relation_label: 'Refutó experimentalmente las hipótesis barométricas e hidrostáticas de',
    weight: 6,
    book_or_source_title: 'New Experiments Physico-Mechanical (1660)',
    evidence_book: 'New Experiments Physico-Mechanical (1660)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800'
    ]),
    evidence_note: 'Boyle contrastó con su bomba de vacío la doctrina aristotélico-jesuita del horror vacui defendida en el círculo romano.'
  },
  // ── ARISTAS SIGLO XIII: TOLEDO Y PALERMO ──
  {
    id: 'edge-alfonso-yehuda-mecenazgo',
    source_id: 'node-alfonso-x',
    target_id: 'node-yehuda-ben-moshe',
    category: 'RED_SOCIAL',
    relation_type: 'Mecenó / Financió a',
    relation_label: 'Mecenó y dirigió la traducción astronómica y astrológica de',
    weight: 10,
    book_or_source_title: 'Tablas Alfonsíes (1252) & Lapidario (1250)',
    evidence_book: 'Tablas Alfonsíes (1252) & Lapidario (1250)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Lapidario_Alfonso_X.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Lapidario_Alfonso_X.jpg?width=800'
    ]),
    evidence_note: 'Alfonso X encomendó a Yehuda ben Moshe la traducción del Lapidario caldeo-árabe y el cálculo de las Tablas Alfonsíes en Toledo.'
  },
  {
    id: 'edge-gerardo-scot-filiacion',
    source_id: 'node-gerardo-cremona',
    target_id: 'node-michael-scot',
    category: 'FILIACION',
    relation_type: 'Influyó en',
    relation_label: 'Legó el corpus de traducciones arabo-latinas en Toledo a',
    weight: 8,
    book_or_source_title: 'Liber Astronomiae (Alpetragio, 1217)',
    evidence_book: 'Liber Astronomiae (Alpetragio, 1217)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Gerardus_Cremonensis.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Gerardus_Cremonensis.jpg?width=800'
    ]),
    evidence_note: 'Michael Scot continuó en la catedral de Toledo la línea de traducciones científicas iniciada por Gerardo de Cremona antes de partir hacia Sicilia.'
  },
  {
    id: 'edge-scot-alfonso-influyo',
    source_id: 'node-michael-scot',
    target_id: 'node-alfonso-x',
    category: 'FILIACION',
    relation_type: 'Influyó en',
    relation_label: 'Precedió y articuló la transmisión astrológica y averroísta para',
    weight: 7,
    book_or_source_title: 'Liber Introductorius & Comentarios a Averroes',
    evidence_book: 'Liber Introductorius & Comentarios a Averroes',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Scot.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Scot.jpg?width=800'
    ]),
    evidence_note: 'Las traducciones toledanas de Michael Scot conectaron directamente el scriptorium castellano con la corte imperial siciliana.'
  },
  {
    id: 'edge-federico-scot-mecenazgo',
    source_id: 'node-federico-ii',
    target_id: 'node-michael-scot',
    category: 'RED_SOCIAL',
    relation_type: 'Mecenó / Financió a',
    relation_label: 'Nombró astrólogo de cámara y filósofo imperial en Palermo a',
    weight: 10,
    book_or_source_title: 'Liber Introductorius (c. 1228) & De Arte Venandi cum Avibus',
    evidence_book: 'Liber Introductorius (c. 1228) & De Arte Venandi cum Avibus',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800'
    ]),
    evidence_note: 'Federico II y Michael Scot mantuvieron intensos diálogos sobre cosmología, alquimia e historia natural en la Magna Curia de Palermo.'
  },
  {
    id: 'edge-federico-fibonacci-mecenazgo',
    source_id: 'node-federico-ii',
    target_id: 'node-fibonacci',
    category: 'RED_SOCIAL',
    relation_type: 'Mecenó / Financió a',
    relation_label: 'Patrocinó los torneos matemáticos de Pisa y el Liber Quadratorum de',
    weight: 9,
    book_or_source_title: 'Liber Quadratorum (1225) & Liber Abaci (1202)',
    evidence_book: 'Liber Quadratorum (1225) & Liber Abaci (1202)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800'
    ]),
    evidence_note: 'Tras resolver los desafíos algebraicos propuestos por Juan de Palermo, Fibonacci dedicó su Liber Quadratorum al emperador Federico II.'
  },
  {
    id: 'edge-scot-fibonacci-colaboro',
    source_id: 'node-michael-scot',
    target_id: 'node-fibonacci',
    category: 'RED_SOCIAL',
    relation_type: 'Colaboró con',
    relation_label: 'Promovió la revisión segunda del Liber Abaci (1228) junto a',
    weight: 8,
    book_or_source_title: 'Liber Abaci (Segunda Edición dedicada a Michael Scot, 1228)',
    evidence_book: 'Liber Abaci (Segunda Edición dedicada a Michael Scot, 1228)',
    edge_image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800',
    edge_images_array_json: JSON.stringify([
      'https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800'
    ]),
    evidence_note: 'Fibonacci dedicó explícitamente la edición revisada de 1228 de su Liber Abaci a Michael Scot, filósofo de la corte de Palermo.'
  }
];

// Memoria de respaldo cuando se ejecuta en dev sin D1 activo
const memoryStore = {
  hubs: [...SEED_HUBS],
  nodes: [...SEED_NODES],
  edges: [...SEED_EDGES],
  reports: [] as BentoReport[]
};

/**
 * Extrae el binding `DB_BENTO_GRAPH` desde `locals.runtime.env` de Astro/Cloudflare.
 */
export function getBentoD1(locals: any): any | null {
  return locals?.runtime?.env?.DB_BENTO_GRAPH || null;
}

export function getBentoR2(locals: any): any | null {
  return locals?.runtime?.env?.R2_BENTO_MEDIA || null;
}

/**
 * Asegura que las 5 tablas existan en `DB_BENTO_GRAPH`.
 */
export async function ensureBentoSchema(db: any) {
  if (!db) return;
  try {
    await db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS bento_hubs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        era TEXT,
        description TEXT,
        cover_image_url TEXT,
        parent_hub_id TEXT REFERENCES bento_hubs(id) ON DELETE SET NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS bento_nodes (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('autor', 'obra', 'concepto', 'acontecimiento')),
        google_kg_id TEXT,
        wikidata_qid TEXT,
        primary_image_url TEXT,
        images_array_json TEXT DEFAULT '[]',
        summary TEXT,
        epoch TEXT,
        year_start INTEGER,
        year_end INTEGER,
        decade TEXT,
        region TEXT,
        city_name TEXT,
        lat REAL,
        lng REAL,
        topics_json TEXT DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'grounded' CHECK (status IN ('grounded', 'auto_soma_pending')),
        metadata_json TEXT DEFAULT '{}',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS bento_hub_nodes (
        hub_id TEXT NOT NULL REFERENCES bento_hubs(id) ON DELETE CASCADE,
        node_id TEXT NOT NULL REFERENCES bento_nodes(id) ON DELETE CASCADE,
        is_primary_hub INTEGER DEFAULT 1,
        generation INTEGER DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (hub_id, node_id)
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS bento_edges (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL REFERENCES bento_nodes(id) ON DELETE CASCADE,
        target_id TEXT NOT NULL REFERENCES bento_nodes(id) ON DELETE CASCADE,
        category TEXT DEFAULT 'FILIACION',
        relation_type TEXT DEFAULT 'Influyó en',
        relation_label TEXT NOT NULL,
        weight INTEGER DEFAULT 5,
        book_or_source_title TEXT,
        evidence_book TEXT,
        edge_image_url TEXT,
        edge_images_array_json TEXT DEFAULT '[]',
        evidence_note TEXT,
        metadata_json TEXT DEFAULT '{}',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS bento_reports (
        id TEXT PRIMARY KEY,
        hub_id TEXT REFERENCES bento_hubs(id) ON DELETE SET NULL,
        prompt TEXT NOT NULL,
        title TEXT,
        report_markdown TEXT NOT NULL,
        new_nodes_added_json TEXT DEFAULT '[]',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`)
    ]);
  } catch (err) {
    console.warn('[bentoGraphDb] Aviso verificando esquema:', err);
  }
}

export async function fetchFullBentoGraph(locals: any, hubFilter?: string) {
  const db = getBentoD1(locals);
  if (!db) {
    const nodes = hubFilter
      ? memoryStore.nodes.filter((n) => n.hub_ids?.includes(hubFilter))
      : memoryStore.nodes;
    return {
      hubs: memoryStore.hubs,
      nodes,
      edges: memoryStore.edges,
      reports: memoryStore.reports,
      storageMode: 'memory-seed'
    };
  }

  await ensureBentoSchema(db);

  const hubsRes = await db.prepare('SELECT * FROM bento_hubs ORDER BY created_at ASC').all();
  const nodesRes = await db
    .prepare("SELECT * FROM bento_nodes WHERE COALESCE(estatuto_grafo, 'canonico') = 'canonico' ORDER BY created_at DESC")
    .all();
  const hubNodesRes = await db.prepare('SELECT * FROM bento_hub_nodes').all();
  const edgesRes = await db
    .prepare("SELECT * FROM bento_edges WHERE COALESCE(estatuto_grafo, 'canonico') = 'canonico' ORDER BY created_at DESC")
    .all();
  const reportsRes = await db.prepare('SELECT * FROM bento_reports ORDER BY created_at DESC LIMIT 50').all();

  const hubs: BentoHub[] = hubsRes.results || [];
  const rawNodes: any[] = nodesRes.results || [];
  const links: any[] = hubNodesRes.results || [];
  const edges: BentoEdge[] = edgesRes.results || [];
  const reports: BentoReport[] = reportsRes.results || [];

  // Si la D1 está recién creada y vacía, devolver semilla inicial y poblarla
  if (hubs.length === 0 && rawNodes.length === 0) {
    return {
      hubs: memoryStore.hubs,
      nodes: memoryStore.nodes,
      edges: memoryStore.edges,
      reports: memoryStore.reports,
      storageMode: 'd1-empty-seeded'
    };
  }

  const hubMap = new Map<string, string[]>();
  for (const l of links) {
    const list = hubMap.get(l.node_id) || [];
    list.push(l.hub_id);
    hubMap.set(l.node_id, list);
  }

  let nodes: BentoNode[] = rawNodes.map((n) => ({
    ...n,
    hub_ids: hubMap.get(n.id) || []
  }));

  if (hubFilter) {
    nodes = nodes.filter((n) => n.hub_ids?.includes(hubFilter));
  }

  return {
    hubs,
    nodes,
    edges,
    reports,
    storageMode: 'd1-live'
  };
}

export async function upsertBentoHub(locals: any, hub: BentoHub) {
  const db = getBentoD1(locals);
  if (!db) {
    const idx = memoryStore.hubs.findIndex((h) => h.id === hub.id);
    if (idx >= 0) memoryStore.hubs[idx] = { ...memoryStore.hubs[idx], ...hub };
    else memoryStore.hubs.push(hub);
    return hub;
  }

  await ensureBentoSchema(db);
  await db
    .prepare(
      `INSERT INTO bento_hubs (id, title, era, description, cover_image_url, parent_hub_id)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         era = excluded.era,
         description = excluded.description,
         cover_image_url = excluded.cover_image_url,
         parent_hub_id = excluded.parent_hub_id`
    )
    .bind(
      hub.id,
      hub.title,
      hub.era || '',
      hub.description || '',
      hub.cover_image_url || '',
      hub.parent_hub_id || null
    )
    .run();

  return hub;
}

export async function upsertBentoNode(locals: any, node: BentoNode, hubIds: string[]) {
  const db = getBentoD1(locals);
  const cleanHubIds = Array.from(new Set(hubIds.filter(Boolean)));

  if (!db) {
    const withHubs = { ...node, hub_ids: cleanHubIds };
    const idx = memoryStore.nodes.findIndex((n) => n.id === node.id);
    if (idx >= 0) memoryStore.nodes[idx] = withHubs;
    else memoryStore.nodes.unshift(withHubs);
    return withHubs;
  }

  await ensureBentoSchema(db);
  await db
    .prepare(
      `INSERT INTO bento_nodes (
        id, label, type, google_kg_id, wikidata_qid, primary_image_url,
        images_array_json, summary, epoch, year_start, year_end, decade, region,
        city_name, lat, lng, topics_json, status, metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        label = excluded.label,
        type = excluded.type,
        google_kg_id = excluded.google_kg_id,
        wikidata_qid = excluded.wikidata_qid,
        primary_image_url = excluded.primary_image_url,
        images_array_json = excluded.images_array_json,
        summary = excluded.summary,
        epoch = excluded.epoch,
        year_start = COALESCE(excluded.year_start, bento_nodes.year_start),
        year_end = COALESCE(excluded.year_end, bento_nodes.year_end),
        decade = COALESCE(excluded.decade, bento_nodes.decade),
        region = COALESCE(excluded.region, bento_nodes.region),
        city_name = COALESCE(excluded.city_name, bento_nodes.city_name),
        lat = COALESCE(excluded.lat, bento_nodes.lat),
        lng = COALESCE(excluded.lng, bento_nodes.lng),
        topics_json = CASE WHEN excluded.topics_json IS NOT NULL AND excluded.topics_json != '[]' THEN excluded.topics_json ELSE bento_nodes.topics_json END,
        status = excluded.status,
        metadata_json = excluded.metadata_json`
    )
    .bind(
      node.id,
      node.label,
      node.type,
      node.google_kg_id || '',
      node.wikidata_qid || '',
      node.primary_image_url || '',
      node.images_array_json || '[]',
      node.summary || '',
      node.epoch || '',
      node.year_start || null,
      node.year_end || null,
      node.decade || null,
      node.region || null,
      node.city_name || null,
      node.lat ?? null,
      node.lng ?? null,
      node.topics_json || '[]',
      node.status || 'grounded',
      node.metadata_json || '{}'
    )
    .run();

  // Sincronizar relación M:N en bento_hub_nodes (permite que el autor esté en varios Hubs)
  for (let i = 0; i < cleanHubIds.length; i++) {
    const hubId = cleanHubIds[i];
    const isPrimary = i === 0 ? 1 : 0;
    await db
      .prepare(
        `INSERT INTO bento_hub_nodes (hub_id, node_id, is_primary_hub)
         VALUES (?, ?, ?)
         ON CONFLICT(hub_id, node_id) DO UPDATE SET is_primary_hub = excluded.is_primary_hub`
      )
      .bind(hubId, node.id, isPrimary)
      .run();
  }

  return { ...node, hub_ids: cleanHubIds };
}

export async function upsertBentoEdge(locals: any, edge: BentoEdge) {
  const db = getBentoD1(locals);
  if (!db) {
    const idx = memoryStore.edges.findIndex((e) => e.id === edge.id);
    if (idx >= 0) memoryStore.edges[idx] = edge;
    else memoryStore.edges.unshift(edge);
    return edge;
  }

  await ensureBentoSchema(db);
  const bookTitle = edge.book_or_source_title || edge.evidence_book || '';
  await db
    .prepare(
      `INSERT INTO bento_edges (
        id, source_id, target_id, category, relation_type, relation_label, weight,
        book_or_source_title, evidence_book, edge_image_url, edge_images_array_json, evidence_note, metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        source_id = excluded.source_id,
        target_id = excluded.target_id,
        category = excluded.category,
        relation_type = excluded.relation_type,
        relation_label = excluded.relation_label,
        weight = excluded.weight,
        book_or_source_title = excluded.book_or_source_title,
        evidence_book = excluded.evidence_book,
        edge_image_url = excluded.edge_image_url,
        edge_images_array_json = excluded.edge_images_array_json,
        evidence_note = excluded.evidence_note,
        metadata_json = excluded.metadata_json`
    )
    .bind(
      edge.id,
      edge.source_id,
      edge.target_id,
      edge.category || 'FILIACION',
      edge.relation_type || 'Influyó en',
      edge.relation_label,
      Number(edge.weight) || 5,
      bookTitle,
      bookTitle,
      edge.edge_image_url || '',
      edge.edge_images_array_json || '[]',
      edge.evidence_note || '',
      edge.metadata_json || '{}'
    )
    .run();

  return edge;
}

export async function insertBentoReport(locals: any, report: BentoReport) {
  const db = getBentoD1(locals);
  if (!db) {
    memoryStore.reports.unshift(report);
    return report;
  }

  await ensureBentoSchema(db);
  await db
    .prepare(
      `INSERT INTO bento_reports (
        id, hub_id, prompt, title, report_markdown, new_nodes_added_json
      ) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(
      report.id,
      report.hub_id || null,
      report.prompt,
      report.title || report.prompt.slice(0, 80),
      report.report_markdown,
      report.new_nodes_added_json || '[]'
    )
    .run();

  return report;
}
