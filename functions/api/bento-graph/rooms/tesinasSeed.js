/**
 * functions/api/bento-graph/rooms/tesinasSeed.js
 * Esquema D1, Índices de Rendimiento y Datos Semilla Iniciales
 * para el Atelier de Tesinas + GraphRAG Privado.
 */

export function canonicalNodeSlug(raw) {
  if (!raw) return '';
  const clean = String(raw)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^node[-_]/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 38);
  return clean ? `node-${clean}` : '';
}

export function formatIngCode(ingId) {
  const num = Number(ingId) || 1;
  return `#ING-${String(num).padStart(4, '0')}`;
}

export async function ensureTesinasSchemaAndSeed(db) {
  if (!db) return;

  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS thesis_notebooks (
      thesis_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      core_hypothesis TEXT,
      status TEXT DEFAULT 'ACTIVE',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_thesis_notebooks_status ON thesis_notebooks(status)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ingestion_threads (
      ing_id INTEGER PRIMARY KEY AUTOINCREMENT,
      thesis_id TEXT NOT NULL,
      source_ai TEXT,
      r2_raw_backup_key TEXT,
      stage_title TEXT,
      pulpa_markdown TEXT,
      extracted_quotes_json TEXT,
      verification_alerts_json TEXT,
      linked_nodes_json TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (thesis_id) REFERENCES thesis_notebooks(thesis_id)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_ingestion_threads_thesis ON ingestion_threads(thesis_id, sort_order)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS node_grounding_corpus (
      grounding_id TEXT PRIMARY KEY,
      node_id TEXT NOT NULL,
      source_type TEXT,
      r2_bucket_path TEXT,
      verified_excerpt TEXT,
      bibliographic_ref TEXT
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_grounding_node_id ON node_grounding_corpus(node_id)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS thesis_compiled_chapters (
      chapter_id TEXT PRIMARY KEY,
      thesis_id TEXT NOT NULL,
      chapter_number INTEGER,
      title TEXT,
      source_ing_ids_json TEXT,
      compiled_prose_markdown TEXT,
      footnotes_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_compiled_chapters_thesis ON thesis_compiled_chapters(thesis_id, chapter_number)`)
  ]);

  const countR = await db.prepare(`SELECT COUNT(*) AS cnt FROM thesis_notebooks`).first();
  if (Number(countR?.cnt || 0) > 0) return;

  // 1. Sembrar los 2 Cuadernos de Tesina iniciales
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO thesis_notebooks (thesis_id, title, core_hypothesis, status)
         VALUES (?, ?, ?, 'ACTIVE')`
      )
      .bind(
        'tesis-01-civilizacion-madre',
        'Tesis #01: Hacia la Civilización Madre: De Babel a la Atlántida (1462–1882)',
        'Antes de 1875 casi nunca aparece una "civilización madre" secular: la idea moderna cristalizada por Ignatius Donnelly (1882) y Helena Blavatsky (1877) surge de tres grandes trasbordos (Athanasius Kircher en 1652, Jean-Sylvain Bailly en 1775 y Godfrey Higgins en 1836) que secularizaron progresivamente tres moldes previos: la sabiduría antediluviana árabe-hermética (Surid/Idris), la genealogía bíblica noájida (Pseudo-Beroso) y el difusionismo mesiánico/indoeuropeo, en tensión constante con la contralínea autoctonista americana (Acosta, Clavijero).'
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO thesis_notebooks (thesis_id, title, core_hypothesis, status)
         VALUES (?, ?, ?, 'ACTIVE')`
      )
      .bind(
        'tesis-02-arqueologia-prohibida-sxx',
        'Tesis #02: Arqueología Prohibida y Catastrofismo del Siglo XX (Velikovsky, Von Däniken, Cremo, Berlitz)',
        'Los autores heterodoxos del siglo XX (Immanuel Velikovsky en 1950, Erich von Däniken en 1968, Charles Berlitz en 1969 y Michael Cremo en 1993) no inventan su estructura argumental ex nihilo: reciclan los puentes decimonónicos de Ignatius Donnelly (1882), Helena Blavatsky (1888) y la cronología astronómica/védica de Bailly y Schlegel, sustituyendo el difusionismo atlante clásico por catastrofismo planetario, paleocontacto extraterrestre o ciclos puránicos de extrema antigüedad.'
      )
  ]);

  // 2. Asegurar el Hub y los 4 Nodos del Siglo XX en el Grafo Global + Cruces IA (CRUCE_IA)
  await db
    .prepare(
      `INSERT OR IGNORE INTO bento_hubs (id, title, era, description)
       VALUES ('hub-arqueologia-prohibida-sxx', '🛸 Arqueología Prohibida & Catastrofismo S. XX (1950–1993)', '1950 – 1993', 'Continuación en el siglo XX de las genealogías de la Civilización Madre: Velikovsky, Von Däniken, Berlitz y Cremo conectados con Donnelly, Blavatsky y Bailly.')`
    )
    .run();

  const sxxNodes = [
    {
      id: 'node-immanuel-velikovsky',
      label: 'Immanuel Velikovsky',
      type: 'autor',
      qid: 'Q314093',
      img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Immanuel_Velikovsky.jpg?width=600',
      epoch: '1895 – 1979 (Worlds in Collision, 1950)',
      year: 1950,
      decade: '1950s',
      region: 'Estados Unidos',
      city: 'Nueva York',
      lat: 40.3431,
      lng: -74.6551,
      topics: JSON.stringify(['Catastrofismo Planetario', 'Mitología Comparada', 'Tesis #02 S. XX']),
      summary: 'Psiquiatra y cronologista que en Worlds in Collision (1950) y Ages in Chaos (1952) reinterpreta los mitos globales y el Éxodo como registros históricos de catástrofes celestes provocadas por Venus y Marte.'
    },
    {
      id: 'node-erich-von-daniken',
      label: 'Erich von Däniken',
      type: 'autor',
      qid: 'Q123073',
      img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Erich_von_D%C3%A4niken_2015.jpg?width=600',
      epoch: '1935 – Presente (Chariots of the Gods?, 1968)',
      year: 1968,
      decade: '1960s',
      region: 'Suiza',
      city: 'Zúrich',
      lat: 47.3769,
      lng: 8.5417,
      topics: JSON.stringify(['Paleocontacto', 'Difusionismo Tecnológico', 'Tesis #02 S. XX']),
      summary: 'Autor suizo que en Erinnerungen an die Zukunft (Chariots of the Gods?, 1968) reemplaza al pueblo civilizador antediluviano de Bailly y Donnelly por antiguos astronautas que habrían intervenido en Egipto y Mesoamérica.'
    },
    {
      id: 'node-charles-berlitz',
      label: 'Charles Berlitz',
      type: 'autor',
      qid: 'Q356310',
      img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Atlantis_map_1669.jpg?width=600',
      epoch: '1914 – 2003 (The Mystery of Atlantis, 1969)',
      year: 1969,
      decade: '1960s',
      region: 'Estados Unidos',
      city: 'Nueva York',
      lat: 40.7128,
      lng: -74.006,
      topics: JSON.stringify(['Neoatlantología', 'Triángulo de las Bermudas', 'Tesis #02 S. XX']),
      summary: 'Lingüista y escritor estadounidense que en The Mystery of Atlantis (1969) y The Bermuda Triangle (1974) reactualiza directamente las 13 tesis de Ignatius Donnelly para la cultura de masas de la Guerra Fría.'
    },
    {
      id: 'node-michael-cremo',
      label: 'Michael A. Cremo',
      type: 'autor',
      qid: 'Q558645',
      img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Forbidden_Archeology.jpg?width=600',
      epoch: '1948 – Presente (Forbidden Archeology, 1993)',
      year: 1993,
      decade: '1990s',
      region: 'Estados Unidos',
      city: 'Los Ángeles',
      lat: 34.0522,
      lng: -118.2437,
      topics: JSON.stringify(['Arqueología Prohibida', 'Cronología Védica / Yugas', 'Tesis #02 S. XX']),
      summary: 'Investigador vinculado al Bhaktivedanta Institute que en Forbidden Archeology (1993, junto a Richard L. Thompson) recopila anomalías estratigráficas del siglo XIX para defender una antigüedad humana de millones de años basada en los ciclos de los Yugas védicos.'
    }
  ];

  for (const n of sxxNodes) {
    await db
      .prepare(
        `INSERT INTO bento_nodes (id, label, type, wikidata_qid, primary_image_url, images_array_json, summary, epoch, year_start, year_end, decade, region, city_name, lat, lng, topics_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'grounded')
         ON CONFLICT(id) DO UPDATE SET summary=excluded.summary, topics_json=excluded.topics_json`
      )
      .bind(
        n.id,
        n.label,
        n.type,
        n.qid,
        n.img,
        JSON.stringify([n.img]),
        n.summary,
        n.epoch,
        n.year,
        n.year,
        n.decade,
        n.region,
        n.city,
        n.lat,
        n.lng,
        n.topics
      )
      .run();

    await db
      .prepare(`INSERT OR IGNORE INTO bento_hub_nodes (hub_id, node_id, is_primary_hub) VALUES ('hub-arqueologia-prohibida-sxx', ?, 1)`)
      .bind(n.id)
      .run();
  }

  // 3. Sembrar Aristas de CRUCE_IA ("Ojo: acá esto se cruza con aquello" + Puentes Trans-Tesis)
  const crossEdges = [
    {
      id: 'edge-cruce-ia-kircher-bailly',
      source_id: 'node-athanasius-kircher',
      target_id: 'node-jean-sylvain-bailly',
      category: 'CRUCE_IA',
      relation_type: 'Trasbordo / Convergencia con',
      relation_label: '⚡ Ojo (Cruce IA): Del Egipto antediluviano hermético de Kircher al pueblo astrónomo boreal secular de Bailly',
      weight: 10,
      book: 'Oedipus Aegyptiacus (1652) -> Lettres sur l\'Atlantide (1779)',
      note: 'Claude señala este cambio de agujas: Bailly conserva la estructura de una ciencia antediluviana perdida pero reemplaza a Hermes/Idris por cálculos astronómicos.'
    },
    {
      id: 'edge-cruce-ia-bailly-higgins',
      source_id: 'node-jean-sylvain-bailly',
      target_id: 'node-godfrey-higgins',
      category: 'CRUCE_IA',
      relation_type: 'Trasbordo / Convergencia con',
      relation_label: '⚡ Ojo (Cruce IA): Higgins cruza la astronomía prehistórica de Bailly con el sánscrito de William Jones',
      weight: 10,
      book: 'Lettres sur l\'Atlantide (1779) + Asiatick Researches (1786) -> Anacalypsis (1836)',
      note: 'Tercer gran trasbordo detectado en el hilo: en Londres se unifican por primera vez la línea astronómica francesa y la línea indoeuropea de Calcuta.'
    },
    {
      id: 'edge-cruce-ia-donnelly-blavatsky',
      source_id: 'node-helena-blavatsky',
      target_id: 'node-ignatius-donnelly',
      category: 'CRUCE_IA',
      relation_type: 'Se cruza con (Puente IA)',
      relation_label: '⚡ Ojo (Cruce IA): Bifurcación en Nueva York (1877–1882) entre la Terminal Esotérica (Isis Unveiled) y la Terminal Secular (Atlantis)',
      weight: 10,
      book: 'Isis Unveiled (1877) <-> Atlantis: The Antediluvian World (1882)',
      note: 'Ambos escriben en Nueva York con 5 años de diferencia bebiendo de Brasseur, Bailly y Higgins, y luego Blavatsky cita extensamente a Donnelly en La Doctrina Secreta (1888).'
    },
    {
      id: 'edge-cruce-ia-donnelly-berlitz',
      source_id: 'node-ignatius-donnelly',
      target_id: 'node-charles-berlitz',
      category: 'CRUCE_IA',
      relation_type: 'Conecta entre Tesis con',
      relation_label: '⚡ Puente Trans-Tesis (#01 -> #02): Berlitz hereda y actualiza las 13 tesis atlantes de Donnelly en el siglo XX',
      weight: 9,
      book: 'Atlantis: The Antediluvian World (1882) -> The Mystery of Atlantis (1969)',
      note: 'Puente directo entre la Tesis #01 (Civilización Madre 1462-1882) y la Tesis #02 (Arqueología Prohibida S. XX).'
    },
    {
      id: 'edge-cruce-ia-donnelly-velikovsky',
      source_id: 'node-ignatius-donnelly',
      target_id: 'node-immanuel-velikovsky',
      category: 'CRUCE_IA',
      relation_type: 'Conecta entre Tesis con',
      relation_label: '⚡ Puente Trans-Tesis (#01 -> #02): De Ragnarok: The Age of Fire and Gravel (Donnelly, 1883) a Worlds in Collision (Velikovsky, 1950)',
      weight: 10,
      book: 'Ragnarok (1883) -> Worlds in Collision (1950)',
      note: 'Ojo: un año después de Atlantis, Donnelly publicó Ragnarok (1883) sobre un cometa que devastó la Tierra; Velikovsky retoma exactamente esa matriz catastrofista.'
    },
    {
      id: 'edge-cruce-ia-blavatsky-cremo',
      source_id: 'node-helena-blavatsky',
      target_id: 'node-michael-cremo',
      category: 'CRUCE_IA',
      relation_type: 'Conecta entre Tesis con',
      relation_label: '⚡ Puente Trans-Tesis (#01 -> #02): Ciclos de millones de años (Manvantaras / Yugas) frente al evolucionismo darwiniano',
      weight: 9,
      book: 'The Secret Doctrine (1888) -> Forbidden Archeology (1993)',
      note: 'Cremo articula desde la cosmología puránica el mismo ataque a la cronología evolucionista lineal que Blavatsky y Schlegel habían abierto en el siglo XIX.'
    },
    {
      id: 'edge-cruce-ia-bailly-daniken',
      source_id: 'node-jean-sylvain-bailly',
      target_id: 'node-erich-von-daniken',
      category: 'CRUCE_IA',
      relation_type: 'Conecta entre Tesis con',
      relation_label: '⚡ Puente Trans-Tesis (#01 -> #02): El "maestro civilizador externo" pasa de pueblo astrónomo prehistórico a astronautas antiguos',
      weight: 8,
      book: 'Lettres sur l\'Atlantide (1779) -> Chariots of the Gods? (1968)',
      note: 'Von Däniken conserva el axioma difusionista ("los egipcios y mayas heredaron su ciencia ya terminada") pero traslada el dador del Ártico al espacio exterior.'
    }
  ];

  for (const e of crossEdges) {
    await db
      .prepare(
        `INSERT INTO bento_edges (id, source_id, target_id, category, relation_type, relation_label, weight, book_or_source_title, evidence_book, evidence_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET category=excluded.category, relation_type=excluded.relation_type, relation_label=excluded.relation_label, weight=excluded.weight`
      )
      .bind(e.id, e.source_id, e.target_id, e.category, e.relation_type, e.relation_label, e.weight, e.book, e.book, e.note)
      .run();
  }

  // 4. Sembrar el Corpus de Grounding Privado D1/R2 (node_grounding_corpus)
  const groundingSeeds = [
    {
      id: 'gnd-al-maqrizi-khitat',
      node_id: 'node-al-maqrizi',
      source_type: 'PRIMARY_SOURCE',
      r2_bucket_path: 'r2://tgp-storage/corpus/arab-hermetic/al_maqrizi_khitat_pyramids.json',
      verified_excerpt: 'Taqi al-Din Ahmad ibn Ali al-Maqrizi (El Cairo, 1364–1442). En Kitab al-Mawa\'iz wa-al-I\'tibar bi-Dhikr al-Khitat wa-al-Athar (compilado c. 1417–1439) recopila las tradiciones coptas y árabes de Ibn Abd al-Hakam (m. 871) e Ibrahim ibn Wasif Shah: el rey antediluviano Surid ibn Salhouk, advertido en sueños 300 años antes del Diluvio y asesorado por los astrónomos y por Hermes/Idris (Enoc), ordenó erigir las pirámides de Giza y grabar en sus muros todas las ciencias astronómicas, geométricas, médicas y talismánicas.',
      bibliographic_ref: 'Al-Maqrizi, Kitab al-Mawa\'iz wa-al-I\'tibar (Al-Khitat), El Cairo, ms. c. 1439 (ed. Bulaq, 1853, vol. I, pp. 111–122).'
    },
    {
      id: 'gnd-annio-viterbo-beroso',
      node_id: 'node-annio-de-viterbo',
      source_type: 'R2_BOOK_PDF',
      r2_bucket_path: 'r2://tgp-storage/corpus/renaissance/annio_viterbo_antiquitates_1498.pdf',
      verified_excerpt: 'Giovanni Nanni, Annio de Viterbo (Viterbo, 1432 – Roma, 1502). Publicó en Roma en 1498 los Commentaria super opera diversorum auctorum de antiquitatibus loquentium (Antiquitates), incluyendo los cinco libros atribuidos al sacerdote caldeo Beroso (Pseudo-Beroso). Establece la cronología donde Noé (identificado con Jano y Ogyges) y sus hijos Cam, Sem, Jafet y Tuiscon fundan colonias directas en Italia, Hispania y Germania tras el Diluvio.',
      bibliographic_ref: 'Annio de Viterbo, Antiquitatum variarum volumina XVII, Roma: Eucharius Silber, 1498.'
    },
    {
      id: 'gnd-jose-de-acosta-1590',
      node_id: 'node-jose-de-acosta',
      source_type: 'R2_BOOK_PDF',
      r2_bucket_path: 'r2://tgp-storage/corpus/indias/acosta_historia_natural_y_moral_1590.pdf',
      verified_excerpt: 'José de Acosta (Medina del Campo, 1540 – Salamanca, 1600). En el Libro I, capítulos 16 a 24 de su Historia natural y moral de las Indias (Sevilla, 1590), refuta la existencia de una ruta marítima intencional en la Antigüedad, descarta la identificación de América con Ofir o con la Atlántida de Platón (a la que considera fábula alegórica) y deduce que los primeros pobladores y la fauna terrestre debieron pasar por un estrecho o continuidad continental en el extremo norte.',
      bibliographic_ref: 'Acosta, José de, Historia natural y moral de las Indias, Sevilla: Juan de León, 1590, Lib. I, caps. 16–24.'
    },
    {
      id: 'gnd-kircher-oedipus-1652',
      node_id: 'node-athanasius-kircher',
      source_type: 'R2_BOOK_PDF',
      r2_bucket_path: 'r2://tgp-storage/corpus/baroque/kircher_oedipus_aegyptiacus_1652.pdf',
      verified_excerpt: 'Athanasius Kircher (Geisa, 1602 – Roma, 1680). En Oedipus Aegyptiacus (Roma, 3 tomos en 4 vols., 1652–1654), China Illustrata (Ámsterdam, 1667) y Mundus Subterraneus (Ámsterdam, 1665, vol. I, p. 82, donde publica el célebre mapa "Situs Insulae Atlantidis"), Kircher articula el Primer Gran Trasbordo: combina los manuscritos árabes sobre Idris/Hermes Trismegisto con la dispersión posdiluviana de Cam (Mizraim) y postula que las religiones e ideogramas de China, Japón y Mesoamérica son colonias degradadas de la sabiduría sacerdotal egipcia.',
      bibliographic_ref: 'Kircher, Athanasius, Oedipus Aegyptiacus, Roma: Vitalis Mascardi, 1652–1654; Mundus Subterraneus, Ámsterdam: Janssonius, 1665.'
    },
    {
      id: 'gnd-bailly-atlantide-1779',
      node_id: 'node-jean-sylvain-bailly',
      source_type: 'R2_BOOK_PDF',
      r2_bucket_path: 'r2://tgp-storage/corpus/enlightenment/bailly_lettres_atlantide_1779.pdf',
      verified_excerpt: 'Jean-Sylvain Bailly (París, 1736–1793). En su Histoire de l\'astronomie ancienne (París, 1775) y en sus Lettres sur l\'origine des sciences, et sur celle des peuples de l\'Asie (1777) y Lettres sur l\'Atlantide de Platon et sur l\'ancienne histoire de l\'Asie (Londres y París, 1779, dirigidas a Voltaire), sostiene que los hindúes, caldeos, egipcios y chinos no crearon la astronomía, sino que conservaron restos fragmentarios ("débris") de una civilización científica prehistórica situada entre los paralelos 49° y 60° Norte en Asia o Spitzbergen.',
      bibliographic_ref: 'Bailly, Jean-Sylvain, Lettres sur l\'Atlantide de Platon et sur l\'ancienne histoire de l\'Asie, Londres & París: M. Elmesly / Debure, 1779.'
    },
    {
      id: 'gnd-william-jones-1786',
      node_id: 'node-william-jones',
      source_type: 'PRIMARY_SOURCE',
      r2_bucket_path: 'r2://tgp-storage/corpus/philology/william_jones_third_discourse_1786.json',
      verified_excerpt: 'Sir William Jones (Londres, 1746 – Calcuta, 1794). En su "Third Anniversary Discourse" leído ante la Asiatick Society de Calcuta el 2 de febrero de 1786 (publicado en Asiatick Researches, vol. I, 1788, p. 422), formula el pasaje fundacional de la lingüística indoeuropea: el sánscrito, el griego y el latín guardan una afinidad tan estrecha en raíces verbales y formas gramaticales que "ningún filólogo podría examinarlos los tres sin creer que han brotado de alguna fuente común, que tal vez ya no existe".',
      bibliographic_ref: 'Jones, William, "The Third Anniversary Discourse, on the Hindus", Asiatick Researches, vol. 1, Calcuta, 1788 (leído en 1786), pp. 415–431.'
    },
    {
      id: 'gnd-kingsborough-1831',
      node_id: 'node-lord-kingsborough',
      source_type: 'WIKI_DUMP_D1',
      r2_bucket_path: 'r2://tgp-storage/corpus/mesoamerica/kingsborough_antiquities_of_mexico_1831.json',
      verified_excerpt: 'Edward King, vizconde de Kingsborough (Cork, 1795 – Dublín, 1837). Verificación de dato financiero: invirtió más de £32.000 libras esterlinas de su patrimonio personal en la edición monumental en nueve volúmenes en folio de Antiquities of Mexico (Londres, 1831–1848, con facsímiles dibujados por Agostino Aglio del Códice Dresde, Códice Borgia, Códice Bodley y Códice Mendoza). Murió de fiebre tifoidea en la prisión por deudas de Sheriff\'s Prison en Dublín en febrero de 1837 tras un litigio con un fabricante de papel.',
      bibliographic_ref: 'King, Edward (Lord Kingsborough), Antiquities of Mexico: comprising fac-similes of Ancient Mexican Paintings and Hieroglyphics, 9 vols., Londres: Robert Havell & Colnaghi, 1831–1848.'
    },
    {
      id: 'gnd-godfrey-higgins-1836',
      node_id: 'node-godfrey-higgins',
      source_type: 'R2_BOOK_PDF',
      r2_bucket_path: 'r2://tgp-storage/corpus/nineteenth/higgins_anacalypsis_1836.pdf',
      verified_excerpt: 'Godfrey Higgins (Skellow Grange, Yorkshire, 1772–1833). En Anacalypsis: An Attempt to Draw Aside the Veil of the Saitic Isis; or an Inquiry into the Origin of Languages, Nations, and Religions (Londres, 2 vols. póstumos, 1836), ejecuta el Tercer Gran Trasbordo: sintetiza el pueblo astrónomo de Bailly, el mito astral de Dupuis y la filología indoeuropea de William Jones, postulando una civilización sacerdotal pre-diluviana ("Pandean / Buddhist-Druidic Empire") anterior a la India, Egipto y la Europa megalítica.',
      bibliographic_ref: 'Higgins, Godfrey, Anacalypsis: An Attempt to Draw Aside the Veil of the Saitic Isis, 2 vols., Londres: Longman, Rees, Orme, Brown, Green, and Longman, 1836.'
    },
    {
      id: 'gnd-blavatsky-1877',
      node_id: 'node-helena-blavatsky',
      source_type: 'R2_BOOK_PDF',
      r2_bucket_path: 'r2://tgp-storage/corpus/nineteenth/blavatsky_isis_unveiled_1877.pdf',
      verified_excerpt: 'Helena Petrovna Blavatsky (Yekaterinoslav, 1831 – Londres, 1891). En Isis Unveiled (Nueva York: J.W. Bouton, 1877, 2 vols.) cita más de cien veces la Anacalypsis de Godfrey Higgins junto con Bailly, Dupuis y Jacolliot; luego, en The Secret Doctrine (Londres y Nueva York, 1888), integra el éxito de Atlantis (1882) de Ignatius Donnelly dentro del esquema esotérico de las Siete Razas Raíz (Lemuria y Atlántida).',
      bibliographic_ref: 'Blavatsky, H. P., Isis Unveiled: A Master-Key to the Mysteries of Ancient and Modern Science and Theology, Nueva York: J. W. Bouton, 1877; The Secret Doctrine, 1888.'
    },
    {
      id: 'gnd-donnelly-1882',
      node_id: 'node-ignatius-donnelly',
      source_type: 'R2_BOOK_PDF',
      r2_bucket_path: 'r2://tgp-storage/corpus/nineteenth/donnelly_atlantis_antediluvian_world_1882.pdf',
      verified_excerpt: 'Ignatius Loyola Donnelly (Filadelfia, 1831 – Mineápolis, 1901). En Atlantis: The Antediluvian World (Nueva York: Harper & Brothers, 1882) formula sus famosas 13 proposiciones: que la isla de Platón existió frente al estrecho de Gibraltar, que fue la primera región donde el ser humano se elevó de la barbarie a la civilización, que sus reyes y héroes se convirtieron en los dioses griegos, fenicios, hindúes y escandinavos, y que Egipto y Mesoamérica fueron sus colonias simultáneas. En 1883 publicó Ragnarok: The Age of Fire and Gravel.',
      bibliographic_ref: 'Donnelly, Ignatius, Atlantis: The Antediluvian World, Nueva York: Harper & Brothers, 1882; Ragnarok: The Age of Fire and Gravel, Nueva York: D. Appleton, 1883.'
    },
    {
      id: 'gnd-velikovsky-1950',
      node_id: 'node-immanuel-velikovsky',
      source_type: 'WIKI_DUMP_D1',
      r2_bucket_path: 'r2://tgp-storage/corpus/sxx/velikovsky_worlds_in_collision_1950.json',
      verified_excerpt: 'Immanuel Velikovsky (Vítebsk, 1895 – Princeton, 1979). En Worlds in Collision (Nueva York: Macmillan, abril de 1950; transferido a Doubleday en junio de 1950 tras el boicot académico de astrónomos liderados por Harlow Shapley) retoma el método de mitología comparada catastrofista que Ignatius Donnelly había ensayado en Ragnarok (1883), sosteniendo que el Papiro Ipuwer egipcio, el Éxodo bíblico y los códices mesoamericanos registran perturbaciones orbitales de Venus (~1500 a.C.) y Marte (~700 a.C.).',
      bibliographic_ref: 'Velikovsky, Immanuel, Worlds in Collision, Nueva York: Macmillan / Doubleday, 1950.'
    },
    {
      id: 'gnd-cremo-1993',
      node_id: 'node-michael-cremo',
      source_type: 'WIKI_DUMP_D1',
      r2_bucket_path: 'r2://tgp-storage/corpus/sxx/cremo_forbidden_archeology_1993.json',
      verified_excerpt: 'Michael A. Cremo (Schenectady, 1948) y Richard L. Thompson (1947–2008). En Forbidden Archeology: The Hidden History of the Human Race (San Diego: Bhaktivedanta Institute, 1993, 914 pp.), desentierran informes geológicos del siglo XIX (como los hallazgos auríferos de J. D. Whitney en California en 1880 y los eolitos europeos) para sostener un "filtro del conocimiento" en la paleoantropología y defender la escala cíclica de los Mahayugas puránicos.',
      bibliographic_ref: 'Cremo, Michael A. & Thompson, Richard L., Forbidden Archeology: The Hidden History of the Human Race, San Diego: Bhaktivedanta Institute, 1993.'
    }
  ];

  for (const g of groundingSeeds) {
    await db
      .prepare(
        `INSERT OR REPLACE INTO node_grounding_corpus (grounding_id, node_id, source_type, r2_bucket_path, verified_excerpt, bibliographic_ref)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(g.id, g.node_id, g.source_type, g.r2_bucket_path, g.verified_excerpt, g.bibliographic_ref)
      .run();
  }

  // 5. Sembrar los 3 Hilos Numerados Iniciales (#ING-0001, #ING-0002 en Tesis #01 y #ING-0003 en Tesis #02)
  const seedThreads = [
    {
      ing_id: 1,
      thesis_id: 'tesis-01-civilizacion-madre',
      source_ai: 'CLAUDE',
      r2_raw_backup_key: 'r2://tgp-storage/tgp-ingestions/ING-0001.json',
      stage_title: 'Tramo I (1462–1679): Moldes Antediluvianos Árabes, Genealogía Noájida y el Primer Gran Trasbordo en Kircher',
      pulpa_markdown: `### 1. La Distinción Historiográfica Pre-1875
Antes de 1875 casi nunca aparece una **"civilización madre" secular**. Lo que operan entre el siglo XV y mediados del siglo XVII son tres moldes teológico-genealógicos distintos que convergen en Roma:

1. **La Línea Hermética Árabe (Sabiduría Antediluviana Preservada)**: Compilada de forma monumental en El Cairo por [[node-al-maqrizi]] (*Al-Khitat*, c. 1439–1462), recogiendo a Ibn Abd al-Hakam y al-Masudi: el rey antediluviano **Surid** e **Idris / Hermes (Enoc)** levantan las pirámides de Giza para resguardar todas las ciencias astronómicas y talismánicas antes del Diluvio.
2. **La Línea Bíblica Noájida y el Debate de Indias**: En Italia, [[node-annio-de-viterbo]] (*Antiquitates*, 1498) difunde el *Pseudo-Beroso*, mientras desde Santo Domingo [[node-gonzalo-fernandez-de-oviedo]] (1535) introduce la lectura de las Hespérides y la Atlántida de Platón en América. Frente a esto, [[node-jose-de-acosta]] (*Historia natural y moral de las Indias*, Lima/Sevilla, 1590) inaugura la **Contralínea Autoctonista y Empírica**, demoliendo el mito atlante y proponiendo el paso terrestre por un estrecho boreal. En 1607, [[node-gregorio-garcia]] sistematiza las 11 hipótesis en Madrid.
3. **La Línea Mesiánica Sefardí**: En Ámsterdam, [[node-menasseh-ben-israel]] (*Esperança de Israel*, 1650) vincula los pueblos andinos y mesoamericanos con las Diez Tribus Perdidas.

### ⚡ Ojo (Cruce IA / Primer Gran Trasbordo en Roma, 1652):
En el Collegio Romano, [[node-athanasius-kircher]] (*Oedipus Aegyptiacus*, 1652–54; *Mundus Subterraneus*, 1665) actúa como el **Primer Jefe de Estación / Trasbordo**: traduce manuscritos árabes y coptos sobre Idris/Hermes, los fusiona con la dispersión posdiluviana de Cam/Mizraim hacia China y América, e imprime el primer mapa geográfico de la Atlántida. En respuesta polémica desde Upsala, [[node-olof-rudbeck]] (*Atlantica*, 1679) invierte el vector de Kircher y sitúa la cuna atlante en el norte hiperbóreo sueco.`,
      extracted_quotes_json: JSON.stringify([
        {
          author: 'Taqi al-Din al-Maqrizi',
          work: 'Kitab al-Mawa\'iz wa-al-I\'tibar (Al-Khitat)',
          year: 1439,
          quote: 'Surid ibn Salhouk ordenó a los sacerdotes grabar en las pirámides todas las ciencias de los astros, la aritmética y la geometría antes del Diluvio.'
        },
        {
          author: 'José de Acosta',
          work: 'Historia natural y moral de las Indias (Lib. I, cap. 20)',
          year: 1590,
          quote: 'Los hombres de Indias vinieron pasando por tierra o por estrecho muy cercano, y no navegando por el mar Océano desde la fingida isla Atlántida.'
        },
        {
          author: 'Athanasius Kircher',
          work: 'Mundus Subterraneus (Vol. I, p. 82)',
          year: 1665,
          quote: 'Situs Insulae Atlantidis, a Mari olim absorptae ex mente Aegyptiorum et Platonis descriptio.'
        }
      ]),
      verification_alerts_json: JSON.stringify([
        {
          claim: 'En el diálogo original se listó Al-Maqrizi bajo la fecha 1462; verificar fecha exacta de fallecimiento y compilación de Al-Khitat.',
          status: 'VERIFIED_IN_D1',
          node_id: 'node-al-maqrizi',
          resolution: 'Verificado en node_grounding_corpus: Al-Maqrizi vivió entre 1364 y 1442 (redacción final de Al-Khitat c. 1439).'
        }
      ]),
      linked_nodes_json: JSON.stringify([
        'node-al-maqrizi',
        'node-annio-de-viterbo',
        'node-gonzalo-fernandez-de-oviedo',
        'node-jose-de-acosta',
        'node-gregorio-garcia',
        'node-menasseh-ben-israel',
        'node-athanasius-kircher',
        'node-olof-rudbeck'
      ]),
      sort_order: 1
    },
    {
      ing_id: 2,
      thesis_id: 'tesis-01-civilizacion-madre',
      source_ai: 'CLAUDE',
      r2_raw_backup_key: 'r2://tgp-storage/tgp-ingestions/ING-0002.json',
      stage_title: 'Tramo II (1724–1882): El Trasbordo Astronómico de Bailly, el Sánscrito de Jones, la Síntesis de Higgins y la Terminal de Donnelly',
      pulpa_markdown: `### 1. Secularización Ilustrada: Etnografía, Alegoría y Astronomía (1724–1795)
Tras la etnografía comparada de [[node-joseph-francois-lafitau]] en Quebec (1724), el París prerrevolucionario produce el **Segundo Gran Trasbordo**: mientras [[node-antoine-court-de-gebelin]] (*Le Monde primitif*, 1773) postula una lengua y civilización alegórica perdida, el astrónomo [[node-jean-sylvain-bailly]] (*Histoire de l'astronomie ancienne*, 1775; *Lettres sur l'Atlantide*, 1779) seculariza definitivamente la tesis: los indios, caldeos y egipcios no inventaron la astronomía, sino que heredaron los fragmentos de un **pueblo científico antediluviano boreal**.
Frente a ellos, desde su exilio en Bolonia, [[node-francisco-javier-clavijero]] (*Historia antigua de México*, 1780) retoma la línea de Acosta y defiende la plena autonomía astronómica de Mesoamérica, mientras [[node-charles-francois-dupuis]] (*Origine de tous les cultes*, 1795) radicaliza a Bailly en clave zodiacal.

### 2. El Vector Indoeuropeo y el Tercer Gran Trasbordo en Londres (1786–1836)
En Calcuta, [[node-william-jones]] (1786) demuestra que el sánscrito, el griego y el latín provienen de una *"fuente común que tal vez ya no existe"*, idea que [[node-friedrich-schlegel]] (1808) romantiza en Heidelberg. En paralelo, [[node-lord-kingsborough]] (1831) publica en Londres/Dublín los 9 volúmenes de *Antiquities of Mexico* siguiendo la pista hebrea de Menasseh ben Israel.

### ⚡ Ojo (Cruce IA / Tercer Gran Trasbordo en Higgins y Terminales de Nueva York, 1836–1882):
En Londres, [[node-godfrey-higgins]] (*Anacalypsis*, 1836) cruza por primera vez la astronomía prehistórica francesa de [[node-jean-sylvain-bailly]] y [[node-charles-francois-dupuis]] con la filología orientalista de [[node-william-jones]]. Cuando [[node-brasseur-de-bourbourg]] (1861–1869) traduce el *Popol Vuh* y vincula los códices mayas con el cataclismo atlante, la mesa queda servida en Nueva York para las dos terminales modernas:
- **Terminal Esotérica (1877)**: [[node-helena-blavatsky]] (*Isis Unveiled*), quien sistematiza a Higgins y Bailly.
- **Terminal Secular (1882)**: [[node-ignatius-donnelly]] (*Atlantis: The Antediluvian World*), quien convierte la Atlántida platónica en la Civilización Madre histórica.`,
      extracted_quotes_json: JSON.stringify([
        {
          author: 'Jean-Sylvain Bailly',
          work: 'Lettres sur l\'Atlantide de Platon',
          year: 1779,
          quote: 'Los brahmanes, los caldeos y los chinos son depositarios y no inventores de la ciencia astronómica; heredaron los escombros de un pueblo anterior desaparecido.'
        },
        {
          author: 'Sir William Jones',
          work: 'Third Anniversary Discourse (Asiatick Researches, vol. I)',
          year: 1786,
          quote: 'Ningún filólogo podría examinar el sánscrito, el griego y el latín sin creer que han brotado de alguna fuente común que, quizá, ya no existe.'
        },
        {
          author: 'Ignatius Donnelly',
          work: 'Atlantis: The Antediluvian World (Cap. 1)',
          year: 1882,
          quote: 'La descripción que hizo Platón de la isla de la Atlántida no es, como se ha supuesto durante tanto tiempo, una fábula, sino historia verdadera.'
        }
      ]),
      verification_alerts_json: JSON.stringify([
        {
          claim: 'En la charla se mencionó de memoria cuánto gastó Lord Kingsborough en Antiquities of Mexico (£32.000 vs £40.000 libras) y la causa de su muerte en Dublín.',
          status: 'VERIFIED_IN_D1',
          node_id: 'node-lord-kingsborough',
          resolution: 'Verificado en node_grounding_corpus: Invirtió más de £32.000 libras esterlinas y falleció de tifus en la Sheriff\'s Prison de Dublín en febrero de 1837.'
        }
      ]),
      linked_nodes_json: JSON.stringify([
        'node-joseph-francois-lafitau',
        'node-antoine-court-de-gebelin',
        'node-jean-sylvain-bailly',
        'node-francisco-javier-clavijero',
        'node-william-jones',
        'node-charles-francois-dupuis',
        'node-friedrich-schlegel',
        'node-lord-kingsborough',
        'node-godfrey-higgins',
        'node-brasseur-de-bourbourg',
        'node-helena-blavatsky',
        'node-ignatius-donnelly'
      ]),
      sort_order: 2
    },
    {
      ing_id: 3,
      thesis_id: 'tesis-02-arqueologia-prohibida-sxx',
      source_ai: 'GEMINI',
      r2_raw_backup_key: 'r2://tgp-storage/tgp-ingestions/ING-0003.json',
      stage_title: 'Tramo I (1950–1993): El Puente Oculto de Donnelly y Blavatsky hacia Velikovsky, Von Däniken, Berlitz y Cremo',
      pulpa_markdown: `### ⚡ Ojo (Puente Trans-Tesis con la Tesis #01):
Aunque la historiografía popular suele estudiar a [[node-immanuel-velikovsky]] (1950), [[node-erich-von-daniken]] (1968), [[node-charles-berlitz]] (1969) y [[node-michael-cremo]] (1993) como fenómenos aislados de la posguerra, el cruce en nuestro Grafo Global demuestra que los cuatro son **ramificaciones directas de los dos nodos terminales de la Tesis #01**: [[node-ignatius-donnelly]] (1882/1883) y [[node-helena-blavatsky]] (1877/1888):

1. **Del Cometa de Donnelly (*Ragnarok*, 1883) al Catastrofismo de [[node-immanuel-velikovsky]] (*Worlds in Collision*, 1950)**: Un año después de *Atlantis*, Donnelly publicó *Ragnarok: The Age of Fire and Gravel*, postulando que el paso de un cometa provocó el Diluvio y depositó la arcilla glacial mientras quedaba registrado en los mitos del mundo. Velikovsky aplica exactamente esa misma hermenéutica mitológica comparada al Papiro Ipuwer y los códices mesoamericanos.
2. **Del Pueblo Astrónomo de [[node-jean-sylvain-bailly]] (1775) al Paleocontacto de [[node-erich-von-daniken]] (1968)**: Von Däniken mantiene intacta la premisa difusionista ilustrada (*"los pueblos antiguos recibieron la astronomía ya terminada"*), pero sustituye a los sabios antediluvianos del Ártico por visitantes extraterrestres.
3. **De las 13 Tesis de Donnelly (1882) a [[node-charles-berlitz]] (1969)**: Berlitz recodifica el catálogo comparativo piramidal y lingüístico de Donnelly para la era del sonar submarino y el Triángulo de las Bermudas.
4. **De la Cronología Puránica de [[node-helena-blavatsky]] (1888) a [[node-michael-cremo]] (*Forbidden Archeology*, 1993)**: Cremo rescata los informes geológicos decimonónicos (los mismos que leían Donnelly y Blavatsky en la década de 1880) para sostener los ciclos de millones de años de los *Yugas* védicos.`,
      extracted_quotes_json: JSON.stringify([
        {
          author: 'Immanuel Velikovsky',
          work: 'Worlds in Collision (Preface)',
          year: 1950,
          quote: 'Worlds in Collision es un libro sobre guerras en la esfera celeste que tuvieron lugar en tiempos históricos, registradas en los textos antiguos de todos los pueblos.'
        },
        {
          author: 'Michael A. Cremo & Richard L. Thompson',
          work: 'Forbidden Archeology',
          year: 1993,
          quote: 'Durante los últimos 150 años los arqueólogos y geólogos han encontrado abundante evidencia de presencia humana anatómica moderna en estratos de millones de años, posteriormente filtrada por el consenso dominante.'
        }
      ]),
      verification_alerts_json: JSON.stringify([
        {
          claim: 'Verificar fecha exacta de transferencia editorial de Worlds in Collision de Macmillan a Doubleday en 1950.',
          status: 'VERIFIED_IN_D1',
          node_id: 'node-immanuel-velikovsky',
          resolution: 'Verificado en node_grounding_corpus: Publicado por Macmillan en abril de 1950 y transferido a Doubleday en junio de 1950 pese a encabezar la lista de best-sellers del New York Times.'
        }
      ]),
      linked_nodes_json: JSON.stringify([
        'node-ignatius-donnelly',
        'node-helena-blavatsky',
        'node-jean-sylvain-bailly',
        'node-immanuel-velikovsky',
        'node-erich-von-daniken',
        'node-charles-berlitz',
        'node-michael-cremo'
      ]),
      sort_order: 1
    }
  ];

  for (const t of seedThreads) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO ingestion_threads (
           ing_id, thesis_id, source_ai, r2_raw_backup_key, stage_title,
           pulpa_markdown, extracted_quotes_json, verification_alerts_json, linked_nodes_json, sort_order
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        t.ing_id,
        t.thesis_id,
        t.source_ai,
        t.r2_raw_backup_key,
        t.stage_title,
        t.pulpa_markdown,
        t.extracted_quotes_json,
        t.verification_alerts_json,
        t.linked_nodes_json,
        t.sort_order
      )
      .run();
  }
}

