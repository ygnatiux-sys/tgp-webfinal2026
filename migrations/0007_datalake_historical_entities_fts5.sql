-- migrations/0007_datalake_historical_entities_fts5.sql
-- TGP Data Lake V5: Indexación Granular en Cloudflare D1 (SQLite Relacional + FTS5)
-- Preserva 100% de la riqueza toponímica, etimológica, cronológica y taxonómica nativa.

CREATE TABLE IF NOT EXISTS historical_entities (
  id TEXT PRIMARY KEY,
  canonical_name TEXT NOT NULL,
  native_and_attested_names TEXT DEFAULT '[]',
  entity_type TEXT DEFAULT 'settlement',
  native_tags TEXT DEFAULT '[]',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  coord_precision TEXT DEFAULT 'exact',
  min_year INTEGER,
  max_year INTEGER,
  time_periods TEXT DEFAULT '[]',
  external_uris TEXT DEFAULT '{}',
  summary_clean TEXT DEFAULT '',
  source_dataset TEXT DEFAULT 'mayagis',
  has_deep_payload INTEGER DEFAULT 0,
  r2_payload_key TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_hist_entities_coords ON historical_entities (lat, lng);
CREATE INDEX IF NOT EXISTS idx_hist_entities_years ON historical_entities (min_year, max_year);
CREATE INDEX IF NOT EXISTS idx_hist_entities_type ON historical_entities (entity_type);
CREATE INDEX IF NOT EXISTS idx_hist_entities_source ON historical_entities (source_dataset);

-- Tabla Virtual SQLite FTS5 (Full-Text Search en milisegundos sobre topónimos nativos, tags y descripciones)
CREATE VIRTUAL TABLE IF NOT EXISTS entities_fts USING fts5(
  entity_id UNINDEXED,
  canonical_name,
  native_and_attested_names,
  native_tags,
  summary_clean
);

-- Triggers para mantener FTS5 100% sincronizado en cada INSERT / UPDATE / DELETE
CREATE TRIGGER IF NOT EXISTS trg_hist_entities_ai AFTER INSERT ON historical_entities BEGIN
  DELETE FROM entities_fts WHERE entity_id = new.id;
  INSERT INTO entities_fts (entity_id, canonical_name, native_and_attested_names, native_tags, summary_clean)
  VALUES (new.id, new.canonical_name, new.native_and_attested_names, new.native_tags, new.summary_clean);
END;

CREATE TRIGGER IF NOT EXISTS trg_hist_entities_ad AFTER DELETE ON historical_entities BEGIN
  DELETE FROM entities_fts WHERE entity_id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_hist_entities_au AFTER UPDATE ON historical_entities BEGIN
  DELETE FROM entities_fts WHERE entity_id = old.id;
  INSERT INTO entities_fts (entity_id, canonical_name, native_and_attested_names, native_tags, summary_clean)
  VALUES (new.id, new.canonical_name, new.native_and_attested_names, new.native_tags, new.summary_clean);
END;

-- ============================================================================
-- LOTE SEMILLA CON RIQUEZA TOPONÍMICA, EPIGRÁFICA Y ETIMOLÓGICA NATIVA (100%)
-- 1. MESOAMÉRICA MAYA (MayaGIS / Corpus of Maya Hieroglyphic Inscriptions)
-- ============================================================================

INSERT OR REPLACE INTO historical_entities (
  id, canonical_name, native_and_attested_names, entity_type, native_tags,
  lat, lng, coord_precision, min_year, max_year, time_periods, external_uris,
  summary_clean, source_dataset, has_deep_payload, r2_payload_key
) VALUES
(
  'mayagis:mayapan',
  'Mayapán',
  '["Mayapán","Ichpaa (`Dentro del recinto amurallado` en maya yukateko)","Mayab (`Estandarte de los Mayas`)","Saklakal"]',
  'walled-capital',
  '["settlement","walled-city","astronomical-alignment","postclassic-capital","cocom-dynasty","tutul-xiu","kukulkan-cult","round-temple"]',
  20.6294, -89.4606, 'exact', 1050, 1441,
  '["Posclásico Temprano","Posclásico Tardío (1200-1441 d.C.)"]',
  '{"wikidata":"Q905688","mayagis_id":"MG-YUC-001","primary_sources":["Diego de Landa · Relación de las cosas de Yucatán (1566)","Chilam Balam de Chumayel","Chilam Balam de Maní"]}',
  'Última gran capital amurallada del Posclásico en el norte de Yucatán (Ichpaa). Sede hegemónica de la confederación o Liga de Mayapán junto con Chichén Itzá y Uxmal. Dominada por el linaje Cocom y sus aliados mercenarios canules hasta la sublevación de Ah Xupan Xiú (linaje Tutul Xiú de Uxmal/Maní) en 1441 d.C. Alberga el Templo de Kukulkán y el observatorio circular Q-152 alineado con los solsticios y ciclos de Venus.',
  'mayagis', 1, 'entities/mayagis/mayapan.json'
),
(
  'mayagis:chichen-itza',
  'Chichén Itzá',
  '["Chich''en Itza'' (`En laorilla del pozo de los brujos del agua` en maya yukateko)","Uuc Yabnal (`Siete Grandes Casas` — nombre epigráfico del Clásico Terminal)","Chichen Itza"]',
  'sacred-metropolis',
  '["settlement","sanctuary","astronomical-observatory","cenote-ritual","sacbe-hub","kukulkan-cult","venus-alignment","ballcourt"]',
  20.6843, -88.5678, 'exact', 750, 1250,
  '["Clásico Terminal (800-1050 d.C.)","Posclásico Temprano (1050-1250 d.C.)"]',
  '{"wikidata":"Q42354","mayagis_id":"MG-YUC-002","primary_sources":["Chilam Balam de Chumayel","Dinteles del Templo de las Monjas y Akab Dzib","Relación de las cosas de Yucatán"]}',
  'Metrópoli sagrada, astronómica y mercantil del norte de Yucatán, registrada en las inscripciones jeroglíficas tempranas como Uuc Yabnal (Siete Grandes Casas). Articulada en torno al Cenote Sagrado (Chen Ku), el observatorio astronómico El Caracol (ventanas de observación del extremo norte y sur de Venus) y el Templo de Kukulkán (equinoccio solar). Miembro fundacional de la Liga de Mayapán.',
  'mayagis', 1, 'entities/mayagis/chichen-itza.json'
),
(
  'mayagis:uxmal',
  'Uxmal',
  '["Uxmal","Oxmal (`Tres veces edificada` o `Cosecha abundante` en maya yukateko)","Ta'' (`Glifo emblema regional Puuc`)"]',
  'regional-capital',
  '["settlement","puuc-architecture","astronomical-alignment","venus-alignment","tutul-xiu","chac-cult","royal-palace"]',
  20.3594, -89.7714, 'exact', 600, 1150,
  '["Clásico Tardío","Clásico Terminal (850-1000 d.C.)","Posclásico Temprano"]',
  '{"wikidata":"Q189402","mayagis_id":"MG-YUC-003","primary_sources":["Estela 14 de Uxmal (Gobernante Chan Chak K''ak''nal Ajaw)","Chilam Balam de Maní","Stephens & Catherwood (1841)"]}',
  'Capital de la región serrana del Puuc edificada bajo el reinado de Chan Chak K''ak''nal Ajaw y asociada en las crónicas coloniales al linaje Tutul Xiú. Integrante de la Liga de Mayapán. Su Palacio del Gobernador posee una orientación acimutal de 118° dirigida exactamente hacia el extremo máximo meridional de Venus cada 8 años, decorado con cientos de glifos de Venus y mascarones de Chaac.',
  'mayagis', 1, 'entities/mayagis/uxmal.json'
),
(
  'mayagis:tulum',
  'Tulum (Zamá)',
  '["Zamá (`Amanecer` o `Mañana` en maya yukateko)","Tulum (`Muralla` o `Palizada`)"]',
  'walled-port',
  '["settlement","port","walled-city","maritime-trade","postclassic-shrine","venus-frescoes","diving-god"]',
  20.2149, -87.4289, 'exact', 1200, 1520,
  '["Posclásico Tardío (1200-1520 d.C.)"]',
  '{"wikidata":"Q202700","mayagis_id":"MG-QROO-001","primary_sources":["Crónica de la expedición de Juan de Grijalva (1518)","Murales del Templo de los Frescos (estilo Mixteca-Puebla / Códice de Madrid)"]}',
  'Puerto marítimo amurallado del Posclásico Tardío cuyo nombre original en maya yukateko fue Zamá (Amanecer) por su emplazamiento sobre los acantilados orientales del Caribe. Nodo clave de la ruta de cabotaje que conectaba la Liga de Mayapán con Cozumel, Chetumal y el golfo de Honduras para el intercambio de obsidiana de Ixtepeque, jade del Motagua, plumas de quetzal, cobre y cacao.',
  'mayagis', 1, 'entities/mayagis/tulum.json'
),
(
  'mayagis:izamal',
  'Izamal',
  '["Itzmal (`Rocío que desciende del cielo` en maya yukateko)","Uxulabil (`Ciudad de los cerros sagrados`)"]',
  'solar-sanctuary',
  '["settlement","sanctuary","solar-cult","sacbe-hub","pyramidal-acropolis","itzamna-cult","kinich-kakmo"]',
  20.9333, -89.0167, 'exact', -300, 1440,
  '["Preclásico Tardío","Clásico","Posclásico"]',
  '{"wikidata":"Q844679","mayagis_id":"MG-YUC-004","primary_sources":["Diego de Landa · Relación de las cosas de Yucatán","Bernardo de Lizana · Historia de Yucatán y Devocionario de Nuestra Señora de Izmal (1633)"]}',
  'Centro supremo de peregrinación solar y oracular en el norte de Yucatán consagrado a Itzamná (Rocío Celeste) y a Kinich Kakmó (Guacamaya de Fuego de Rostro Solar), cuya plataforma megalítica supera los 700.000 metros cúbicos. Conectado mediante una red radial de calzadas blancas (sacbeob) con Aké, Kantunil y el circuito de Mayapán.',
  'mayagis', 1, 'entities/mayagis/izamal.json'
),
(
  'mayagis:coba',
  'Cobá',
  '["Kob''a (`Agua picada` o `Agua agitada por el viento` en maya yukateko)","K''inchil Kob''a"]',
  'sacbe-metropolis',
  '["settlement","sacbe-network","stelae-cult","classic-metropolis","female-rulers","lady-kawiil-ajaw"]',
  20.4947, -87.7361, 'exact', 400, 1200,
  '["Clásico Tardío (600-900 d.C.)","Clásico Terminal / Posclásico (900-1200 d.C.)"]',
  '{"wikidata":"Q735681","mayagis_id":"MG-QROO-002","primary_sources":["Estela 1 de Cobá (ciclos de creación del 13 Bak''tun)","Estelas de Ix K''awiil Ajaw (Señora K''awiil Ajaw, 640-682 d.C.)"]}',
  'Metrópoli lacustre del oriente de la península que articuló la mayor red vial del mundo maya: más de 45 calzadas blancas (sacbeob), incluyendo el Sacbé 1 de 100 km en línea recta hasta Yaxuná. Gobernada en su apogeo del siglo VII por la reina guerrera Ix K''awiil Ajaw, sostuvo una prolongada pugna geopolítica frente al ascenso de Chichén Itzá.',
  'mayagis', 1, 'entities/mayagis/coba.json'
),
(
  'mayagis:dzibilchaltun',
  'Dzibilchaltún',
  '["Ts''íibil Cháaltun (`Lugar donde hay escritura sobre las piedras planas` en maya yukateko)","Ichkaantijoo (región norte)"]',
  'astronomical-city',
  '["settlement","astronomical-observatory","equinox-hierophany","sacbe","seven-dolls-temple","cenote-xla-pak"]',
  21.0911, -89.5969, 'exact', -500, 1500,
  '["Preclásico","Clásico","Posclásico"]',
  '{"wikidata":"Q1269475","mayagis_id":"MG-YUC-005","primary_sources":["Estela 19 de Dzibilchaltún (Kalomte'' Uk''uw Chan Chaak)","Arqueoastronomía del Templo de las Siete Muñecas"]}',
  'Ciudad longeva del litoral norte de Yucatán célebre por el Templo de las Siete Muñecas (Estructura 1-sub), unido por un sacbé axial de 400 metros cuya orientación permite que el disco solar se encuadre exactamente dentro de los vanos centrales durante los equinoccios de primavera y otoño.',
  'mayagis', 1, 'entities/mayagis/dzibilchaltun.json'
),
(
  'mayagis:tikal',
  'Tikal (Mutul)',
  '["Yax Mutal (`Primer Haz de Cabello Anudado` — glifo emblema clásico)","Mutul","Tikal (`En el pozo de agua` o `Lugar de las voces`)"]',
  'classic-superpower',
  '["settlement","classic-superpower","twin-pyramid-complex","star-war","teotihuacan-entrada-378","dynastic-necropolis"]',
  17.2220, -89.6237, 'exact', -400, 900,
  '["Preclásico Tardío","Clásico Temprano (250-562 d.C.)","Clásico Tardío (682-869 d.C.)"]',
  '{"wikidata":"Q172639","mayagis_id":"MG-PET-001","primary_sources":["Estela 31 de Tikal (Siyaj K''ak'' y la Entrada de 378 d.C.)","Dinteles de madera de chicozapote de los Templos I y IV (Jasaw Chan K''awiil I)"]}',
  'Superpotencia del período Clásico en la cuenca del Petén cuyo glifo emblema fue Yax Mutal. Tras la Entrada teotihuacana de Siyaj K''ak'' en el año 378 d.C., encabezó una vasta esfera hegemónica en guerra secular contra el Reino de la Serpiente (Kaanu''l / Calakmul). En el 695 d.C., el rey Jasaw Chan K''awiil I derrotó al soberano de Calakmul Yuknoom Yich''aak K''ak'', erigiendo los grandes Templos I y IV.',
  'mayagis', 1, 'entities/mayagis/tikal.json'
),
(
  'mayagis:calakmul',
  'Calakmul (Kaanu''l)',
  '["Uxte''tuun (`Tres Piedras` — topónimo ritual en maya epigráfico)","Chiik Nahb (`Plazas de Agua` — acrópolis central)","Kaanu''l (`Reino de la Cabeza de Serpiente`)","Calakmul (`Dos Montículos Adyacentes`)"]',
  'classic-superpower',
  '["settlement","classic-superpower","snake-kingdom","star-war","sacbe-network","diplomatic-hegemony","stelae-corpus"]',
  18.1053, -89.8108, 'exact', -300, 900,
  '["Preclásico Tardío","Clásico Tardío (635-850 d.C.)"]',
  '{"wikidata":"Q214834","mayagis_id":"MG-CAM-001","primary_sources":["Corpus de 120 Estelas de Calakmul","Vasos estilo Códice de la dinastía Kaanu''l","Inscripciones de Yuknoom Ch''een II el Grande"]}',
  'Sede imperial de la dinastía Kaanu''l (Reino de la Serpiente) a partir del siglo VII d.C., conocida en las inscripciones jeroglíficas como Uxte''tuun y Chiik Nahb. Bajo Yuknoom Ch''een II el Grande (636-686 d.C.), tejió una red diplomática, matrimonial y militar con Caracol, Dos Pilas, Piedras Negras, El Perú-Waka'' y Naranjo para cercar estratégicamente a Tikal.',
  'mayagis', 1, 'entities/mayagis/calakmul.json'
),
(
  'mayagis:palenque',
  'Palenque (Lakamha'')',
  '["Lakamha'' (`Grandes Aguas` — topónimo clásico en ch''olano)","B''aakal (`Reino del Hueso` — glifo emblema dinástico)","Palenque"]',
  'royal-capital',
  '["settlement","royal-court","hieroglyphic-tablets","subterranean-tomb","astronomical-hierophany","triadic-mythology","aqueducts"]',
  17.4838, -92.0460, 'exact', 226, 800,
  '["Clásico Temprano","Clásico Tardío (615-783 d.C.)"]',
  '{"wikidata":"Q184995","mayagis_id":"MG-CHP-001","primary_sources":["Tableros del Templo de las Inscripciones (K''inich Janaab'' Pakal)","Tableros del Grupo de las Cruces (K''inich Kan B''ahlam II)"]}',
  'Capital occidental del Reino de B''aakal (Hueso), emplazada en el paraje de las Grandes Aguas (Lakamha''). Bajo K''inich Janaab'' Pakal (603-683 d.C.) y su hijo K''inich Kan B''ahlam II alcanzó la cúspide de la arquitectura, la ingeniería hidráulica y la teología cosmogónica maya (Tríada de Palenque: GI, GII, GIII). Aliada de Tikal y blanco de incursiones de Calakmul en 599 y 611 d.C.',
  'mayagis', 1, 'entities/mayagis/palenque.json'
),
(
  'mayagis:yaxchilan',
  'Yaxchilán (Pa'' Chan)',
  '["Pa'' Chan (`Cielo Hendido` — glifo emblema principal)","Izancanac","Yaxchilán (`Piedras Verdes`)"]',
  'river-kingdom',
  '["settlement","river-fortress","carved-lintels","bloodletting-ritual","usumacinta-warfare","shield-jaguar"]',
  16.8997, -90.9639, 'exact', 350, 810,
  '["Clásico Temprano","Clásico Tardío (681-808 d.C.)"]',
  '{"wikidata":"Q272725","mayagis_id":"MG-CHP-002","primary_sources":["Dinteles 24, 25 y 26 del Edificio 23 (Ix K''ab''al Xook e Itzamnaaj B''ahlam III)","Escalinata Jeroglífica 2"]}',
  'Señorío ribereño en un meandro estratégico del río Usumacinta cuyo glifo emblema fue Pa'' Chan (Cielo Hendido). Célebre por sus dinteles calcáreos labrados bajo Itzamnaaj B''ahlam III (Escudo Jaguar) y Yaxun B''ahlam IV (Pájaro Jaguar IV), que documentan los rituales de visión de la reina Ix K''ab''al Xook y las guerras fluviales contra Piedras Negras.',
  'mayagis', 1, 'entities/mayagis/yaxchilan.json'
),
(
  'mayagis:piedras-negras',
  'Piedras Negras (Yo''ki''b)',
  '["Yo''ki''b (`La Entrada` o `El Gran Cenote/Sumidero` — topónimo clásico)","K''ina'' (`Aguas Calientes / Solares` — glifo emblema)"]',
  'river-kingdom',
  '["settlement","river-port","sweatbaths","dynastic-stelae","sculptural-thrones","calakmul-ally"]',
  17.1667, -91.2625, 'exact', 300, 810,
  '["Clásico Temprano","Clásico Tardío (603-808 d.C.)"]',
  '{"wikidata":"Q1539883","mayagis_id":"MG-PET-002","primary_sources":["Trono 1 de Piedras Negras","Estelas de nicho de ascenso dinástico (descifradas por Tatiana Proskouriakoff, 1960)"]}',
  'Metrópoli ribereña del Usumacinta cuyo nombre jeroglífico fue Yo''ki''b (La Entrada al Inframundo), sede de la dinastía K''ina''. Fue aquí donde Tatiana Proskouriakoff demostró en 1960 el carácter histórico-dinástico de la escritura maya. Aliada estratégica de Calakmul frente a Yaxchilán y Palenque.',
  'mayagis', 1, 'entities/mayagis/piedras-negras.json'
),
(
  'mayagis:caracol',
  'Caracol (Oxwitza'')',
  '["Oxwitza'' (`Agua de los Tres Cerros` — topónimo clásico)","K''anwitznal (`Lugar del Cerro Amarillo`)","Caracol"]',
  'mountain-empire',
  '["settlement","agricultural-terraces","sacbe-network","star-war-562","calakmul-ally","astronomy"]',
  16.7639, -89.1175, 'exact', -300, 900,
  '["Clásico Temprano","Clásico Tardío (550-859 d.C.)"]',
  '{"wikidata":"Q1035327","mayagis_id":"MG-BLZ-001","primary_sources":["Altar 21 de Caracol (Victoria de Guerra de las Estrellas sobre Tikal en 562 d.C.)","Estructura A6 (Caana — `Lugar del Cielo`)"]}',
  'Imperio serrano en las Montañas Mayas de Belice cuyo nombre antiguo fue Oxwitza'' (Agua de los Tres Cerros), presidido por el complejo palaciego Caana (Lugar del Cielo). En el año 562 d.C., el rey Yajaw Te'' K''inich II, en alianza con el Reino de la Serpiente (Kaanu''l), abatió a Wak Chan K''awiil de Tikal en una Guerra de las Estrellas que reconfiguró toda la geopolítica del Clásico.',
  'mayagis', 1, 'entities/mayagis/caracol.json'
),
(
  'mayagis:copan',
  'Copán (Oxwitik)',
  '["Oxwitik (`Los Tres Raíces / Tres Witik` — topónimo clásico)","Xukpi (`Rincón / Murciélago` — glifo emblema)","Copán"]',
  'scientific-metropolis',
  '["settlement","astronomical-congress","hieroglyphic-stairway","venus-lunar-tables","altar-q","tikal-sphere"]',
  14.8400, -89.1406, 'exact', 426, 820,
  '["Clásico Temprano (426-628 d.C.)","Clásico Tardío (628-820 d.C.)"]',
  '{"wikidata":"Q208167","mayagis_id":"MG-HND-001","primary_sources":["Altar Q de Copán (16 reyes desde K''inich Yax K''uk'' Mo'')","Escalinata Jeroglífica del Templo 26 (2.200 glifos)"]}',
  'Atenas científica y astronómica de la frontera sur maya (Oxwitik / Xukpi), fundada en el año 426 d.C. por K''inich Yax K''uk'' Mo'' bajo el auspicio de Tikal y Teotihuacán. Bajo el decimotercer soberano Waxaklajuun Ub''aah K''awiil (18 Conejo) y sus astrónomos se perfeccionaron las tablas de eclipses lunares y la Escalinata Jeroglífica más extensa de Mesoamérica.',
  'mayagis', 1, 'entities/mayagis/copan.json'
),

-- ============================================================================
-- 2. MEDITERRÁNEO ANTIGUO Y HELENÍSTICO (Pleiades / ToposText)
-- ============================================================================
(
  'pleiades:727070',
  'Museion y Biblioteca de Alejandría',
  '["Ἀλεξάνδρεια ἡ πρὸς Αἰγύπτῳ (`Alejandría junto a Egipto`)","Μουσεῖον (`Templo de las Musas`)","Rakote (`Ra-Kedet` en egipcio copto)"]',
  'library-academy',
  '["settlement","library","sanctuary","astronomical-observatory","neoplatonism","hermeticism","hellenistic-royal-court"]',
  31.2089, 29.9092, 'exact', -331, 642,
  '["Período Helenístico (-331 a -30)","Imperio Romano y Antigüedad Tardía (-30 a 642 d.C.)"]',
  '{"pleiades":"https://pleiades.stoa.org/places/727070","topostext":"https://topostext.org/place/312299PAle","wikidata":"Q435","primary_sources":["Estrabón · Geografía XVII.1.8","Carta de Aristeas","Suda · entradas sobre Eratóstenes, Hipatia y Teón"]}',
  'Fundada sobre el asentamiento egipcio de Ra-Kedet (Rakote), albergó el Museion (Μουσεῖον) y la Gran Biblioteca real de los Ptolomeos. Centro supremo de filología alejandrina, matemática (Euclides, Apolonio, Diofanto), astronomía esférica (Eratóstenes, Claudio Ptolomeo), medicina (Herófilo) y síntesis filosófico-hermética y neoplatónica (Filón, Plotino, Jámblico, Hipatia).',
  'pleiades', 1, 'entities/pleiades/727070.json'
),
(
  'pleiades:540726',
  'Santuario y Oráculo de Delfos',
  '["Δελφοί (`Delphoi` en griego antiguo)","Πυθώ (`Pythō` — nombre homérico primordial)","Ὀμφαλός (`Ombligo de la Tierra`)"]',
  'oracular-sanctuary',
  '["sanctuary","oracle","amphictyony","pythian-games","plutarch-priesthood","sacred-way","treasury"]',
  38.4824, 22.5010, 'exact', -1400, 393,
  '["Edad del Bronce Micénica","Época Arcaica y Clásica","Época Helenística y Romana"]',
  '{"pleiades":"https://pleiades.stoa.org/places/540726","topostext":"https://topostext.org/place/385225SDel","wikidata":"Q57861","primary_sources":["Pausanias · Descripción de Grecia X (Fócida)","Plutarco · Diálogos Píticos (Sobre la E de Delfos, Sobre los oráculos de la Pitia)","Himno Homérico a Apolo"]}',
  'Santuario panhelénico en las laderas del monte Parnaso conocido en Homero como Pythō (Πυθώ) y considerado el Omphalós (Ὀμφαλός) del mundo antiguo. Sede de la Pitia y de las máximas apolíneas (Conócete a ti mismo, Nada en demasía). En los siglos I-II d.C., el filósofo platónico Plutarco de Queronea ejerció durante décadas como sacerdote mayor de Apolo en Delfos.',
  'pleiades', 1, 'entities/pleiades/540726.json'
),
(
  'pleiades:579885',
  'Academia de Atenas',
  '["Ἀκαδήμεια (`Akadēmeia` / `Hekadēmeia` en griego ático)","Ἀθῆναι (`Athēnai`)"]',
  'philosophical-school',
  '["sanctuary","gymnasium","philosophical-school","platonism","neoplatonism","proclus-house","sacred-olive-grove"]',
  37.9922, 23.7081, 'exact', -387, 529,
  '["Período Clásico (-387)","Período Helenístico","Renacimiento Neoplatónico (410-529 d.C.)"]',
  '{"pleiades":"https://pleiades.stoa.org/places/579885","topostext":"https://topostext.org/place/380237SAca","wikidata":"Q193570","primary_sources":["Diógenes Laercio · Vidas de los filósofos ilustres III-IV","Marino de Neápolis · Vida de Proclo","Damascio · Vida de Isidoro"]}',
  'Bosque sagrado consagrado al héroe Academo (Ἑκάδημος) al noroeste de las murallas de Atenas donde Platón fundó su escuela matemática y dialéctica en el 387 a.C. Refundada en el siglo V d.C. como foco del neoplatonismo teúrgico por Plutarco de Atenas, Siriano, Proclo (quien integró los Oráculos Caldeos, el orfismo y los Elementos de Euclides) y Damascio hasta el edicto de Justiniano en 529 d.C.',
  'pleiades', 1, 'entities/pleiades/579885.json'
),
(
  'pleiades:550812',
  'Biblioteca y Acrópolis de Pérgamo',
  '["Πέργαμον (`Pergamon` en griego antiguo)","Πέργαμος"]',
  'library-sanctuary',
  '["settlement","library","asclepeion","parchment-production","stoic-philology","attalid-court"]',
  39.1322, 27.1842, 'exact', -281, 300,
  '["Período Helenístico (Dinastía Atálida)","Imperio Romano"]',
  '{"pleiades":"https://pleiades.stoa.org/places/550812","topostext":"https://topostext.org/place/391272UPer","wikidata":"Q128876","primary_sources":["Estrabón · Geografía XIII.4.2","Plinio el Viejo · Historia Natural XIII.21 (invención de la charta pergamena)","Galeno de Pérgamo"]}',
  'Capital de la dinastía Atálida en Misia cuya Gran Biblioteca de 200.000 volúmenes compitió directamente con el Museion de Alejandría, impulsando el perfeccionamiento del pergamino (charta pergamena). Sede de la escuela filológica y cosmográfica estoica de Crates de Malos (constructor del primer globo terráqueo con antípodas) y del célebre Asclepeion donde se formó Galeno.',
  'pleiades', 1, 'entities/pleiades/550812.json'
),
(
  'pleiades:668190',
  'Escuela Neoplatónica de Apamea',
  '["Ἀπάμεια ἡ ἐπὶ τοῦ Ὀρόντου (`Apameia del Orontes`)","Φαρνάκη (`Pharnakē`)","Πέλλα (`Pella de Siria`)"]',
  'philosophical-school',
  '["settlement","philosophical-school","neopythagoreanism","neoplatonism","chaldean-oracles","theurgy","numenius","iamblichus"]',
  35.4181, 36.3989, 'exact', -300, 400,
  '["Período Helenístico","Imperio Romano y Antigüedad Tardía (150-360 d.C.)"]',
  '{"pleiades":"https://pleiades.stoa.org/places/668190","topostext":"https://topostext.org/place/354364UApa","wikidata":"Q617533","primary_sources":["Numenio de Apamea · Sobre el Bien","Jámblico · Sobre los Misterios de Egipto (De Mysteriis)","Eunapio · Vidas de los filósofos y sofistas"]}',
  'Metrópoli siria a orillas del río Orontes que se convirtió entre los siglos II y IV d.C. en el gran laboratorio oriental del neopitagorismo y el neoplatonismo teúrgico. Patria de Posidonio y de Numenio de Apamea (quien articuló a Platón con Pitágoras, los brahmanes, los magos y Moisés), sede de Amelio (discípulo de Plotino) y de la escuela de Jámblico de Calcis.',
  'pleiades', 1, 'entities/pleiades/668190.json'
),
(
  'pleiades:716629',
  'Oráculo de Amón en Siwa',
  '["Ἀμμώνιον (`Ammōnion` en griego antiguo)","Sekhet-am (`Campo de las Palmeras` en egipcio antiguo)","Aghurmi / Umm Ubayda"]',
  'oracular-sanctuary',
  '["sanctuary","oracle","oasis","solar-cult","amun-zeus","alexander-pilgrimage"]',
  29.2053, 25.5439, 'exact', -600, 300,
  '["Dinastía XXVI Saíta","Período Helenístico y Romano"]',
  '{"pleiades":"https://pleiades.stoa.org/places/716629","topostext":"https://topostext.org/place/292255SAmm","wikidata":"Q685420","primary_sources":["Heródoto · Historias II.42, III.26","Arriano · Anábasis de Alejandro III.3-4","Plutarco · Vida de Alejandro 27"]}',
  'Santuario oracular del dios Amón-Ra (identificado por los griegos con Zeus-Amón) en la acrópolis rocosa de Aghurmi en el oasis de Siwa (Desierto Líbico). Equiparado por Heródoto con Dodona y Delfos; lugar donde Alejandro Magno peregrinó en el invierno del 332/331 a.C. para ser proclamado hijo de Amón.',
  'pleiades', 1, 'entities/pleiades/716629.json'
);

