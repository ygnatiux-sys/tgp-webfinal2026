-- =============================================================================
-- MIGRATION: 0005_bento_geo_topics_v3.sql
-- Base de Datos: tgp-bento-graph (D1: aa01ee43-5c7a-4039-9c44-aa131e240b78)
-- Propósito: TGP Graph Engine v3 — Geo-Grafo Híbrido Granular 1:1 (city_name, lat, lng)
--            + Filtros Multi-Tema Dinámicos (topics_json) + Universos Medievales
--            (Escuela de Traductores de Toledo de Alfonso X & Corte de Federico II en Palermo)
-- =============================================================================

-- 1. Nuevas columnas aditivas en bento_nodes para geolocalización 1:1 y temas múltiples
ALTER TABLE bento_nodes ADD COLUMN topics_json TEXT DEFAULT '[]';
ALTER TABLE bento_nodes ADD COLUMN city_name TEXT;
ALTER TABLE bento_nodes ADD COLUMN lat REAL;
ALTER TABLE bento_nodes ADD COLUMN lng REAL;

-- 2. Índices de rendimiento
CREATE INDEX IF NOT EXISTS idx_bento_nodes_city ON bento_nodes(city_name);

-- 3. Enriquecimiento de los nodos de los siglos XVI-XVII con coordenadas 1:1 y temas
UPDATE bento_nodes
SET city_name = 'Roma',
    lat = 41.8986,
    lng = 12.4768,
    year_start = 1602,
    year_end = 1680,
    decade = '1640s',
    region = 'Roma / Italia',
    topics_json = '["Hermetismo","Óptica","Egiptología","Matemática"]'
WHERE id = 'node-athanasius-kircher';

UPDATE bento_nodes
SET city_name = 'Cambridge',
    lat = 52.2053,
    lng = 0.1218,
    year_start = 1643,
    year_end = 1727,
    decade = '1680s',
    region = 'Cambridge / Inglaterra',
    topics_json = '["Alquimia","Matemática","Óptica","Filosofía Natural"]'
WHERE id = 'node-isaac-newton';

UPDATE bento_nodes
SET city_name = 'Nápoles',
    lat = 40.8518,
    lng = 14.2681,
    topics_json = '["Hermetismo","Astrología","Escolástica","Utopía"]'
WHERE id = 'node-tommaso-campanella';

UPDATE bento_nodes
SET city_name = 'Hannover',
    lat = 52.3759,
    lng = 9.7320,
    topics_json = '["Matemática","Escolástica","Filosofía Natural","Combinatoria"]'
WHERE id = 'node-gottfried-leibniz';

UPDATE bento_nodes
SET city_name = 'Roma',
    lat = 41.8955,
    lng = 12.4723,
    topics_json = '["Hermetismo","Astrología","Filosofía Natural"]'
WHERE id = 'node-giordano-bruno';

UPDATE bento_nodes
SET city_name = 'Londres',
    lat = 51.5074,
    lng = -0.1278,
    topics_json = '["Alquimia","Filosofía Natural","Óptica"]'
WHERE id = 'node-robert-boyle';

-- 4. Nuevos Hubs Históricos del Siglo XIII para aislar épocas y probar el Geo-Grafo 1:1
INSERT OR IGNORE INTO bento_hubs (id, title, era, description, cover_image_url, parent_hub_id) VALUES
('hub-toledo-alfonso-x', 'Escuela de Traductores de Toledo (Alfonso X)', 'Siglo XIII (1220 - 1284)', 'Scriptorium real en Toledo donde sabios judíos, árabes y cristianos tradujeron tratados astronómicos, ópticos y herméticos al castellano y latín.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Alfonso_X_el_Sabio_-_Cantigas_de_Santa_Maria.jpg?width=800', NULL),
('hub-palermo-federico-ii', 'Corte de Federico II Hohenstaufen (Palermo)', 'Siglo XIII (1212 - 1250)', 'La Magna Curia siciliana del Stupor Mundi en Palermo: cruce de filosofía árabe (Averroes), escolástica, matemática pisana y astrología cortesana.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800', NULL);

-- 5. Nodos Granulares del Siglo XIII (Toledo, Palermo y Pisa)
INSERT OR IGNORE INTO bento_nodes (
  id, label, type, google_kg_id, wikidata_qid, primary_image_url, images_array_json,
  summary, epoch, year_start, year_end, decade, region, city_name, lat, lng, topics_json, status
) VALUES
(
  'node-alfonso-x',
  'Alfonso X el Sabio',
  'autor',
  'kg:/m/01828g',
  'Q47595',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Alfonso_X_el_Sabio_-_Cantigas_de_Santa_Maria.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Alfonso_X_el_Sabio_-_Cantigas_de_Santa_Maria.jpg?width=800"]',
  'Rey de Castilla y León, mecenas e impulsor de las Tablas Alfonsíes y del Lapidario en la Escuela de Traductores de Toledo.',
  '1221 - 1284',
  1221,
  1284,
  '1250s',
  'Toledo / Castilla',
  'Toledo',
  39.8628,
  -4.0273,
  '["Astrología","Filosofía Árabe","Filosofía Judía","Matemática"]',
  'grounded'
),
(
  'node-yehuda-ben-moshe',
  'Yehuda ben Moshe ha-Kohen',
  'autor',
  'kg:/m/0yehuda',
  'Q3187904',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Lapidario_Alfonso_X.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Lapidario_Alfonso_X.jpg?width=800"]',
  'Astrónomo, médico y traductor judío de la corte toledana de Alfonso X; coautor de las Tablas Alfonsíes y traductor del Libro conplido en los iudizios de las estrellas.',
  '1200 - 1278',
  1200,
  1278,
  '1250s',
  'Toledo / Castilla',
  'Toledo',
  39.8628,
  -4.0273,
  '["Filosofía Judía","Astrología","Filosofía Árabe","Matemática"]',
  'grounded'
),
(
  'node-gerardo-cremona',
  'Gerardo de Cremona',
  'autor',
  'kg:/m/02r9_z',
  'Q312736',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Gerardus_Cremonensis.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Gerardus_Cremonensis.jpg?width=800"]',
  'Principal traductor latino de la Escuela de Toledo; vertió del árabe el Almagesto de Ptolomeo, el Canon de Avicena y tratados de óptica y álgebra.',
  '1114 - 1187',
  1114,
  1187,
  '1170s',
  'Toledo / Italia',
  'Toledo',
  39.8628,
  -4.0273,
  '["Filosofía Árabe","Astrología","Matemática","Óptica"]',
  'grounded'
),
(
  'node-federico-ii',
  'Federico II Hohenstaufen',
  'autor',
  'kg:/m/02Y_0',
  'Q130221',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800"]',
  'Emperador del Sacro Imperio y Rey de Sicilia (Stupor Mundi). Convirtió su corte en Palermo en un laboratorio de diálogo con filósofos árabes y judíos y autor de De Arte Venandi cum Avibus.',
  '1194 - 1250',
  1194,
  1250,
  '1230s',
  'Palermo / Sicilia',
  'Palermo',
  38.1157,
  13.3615,
  '["Escolástica","Filosofía Árabe","Filosofía Judía","Filosofía Natural"]',
  'grounded'
),
(
  'node-michael-scot',
  'Michael Scot',
  'autor',
  'kg:/m/01w9_s',
  'Q356107',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Scot.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Scot.jpg?width=800"]',
  'Polímata, astrólogo y traductor escocés. Formado en Toledo (donde tradujo a Alpetragio y Averroes) y luego astrólogo imperial en la corte de Federico II en Palermo.',
  '1175 - 1232',
  1175,
  1232,
  '1220s',
  'Palermo / Toledo',
  'Palermo',
  38.1157,
  13.3615,
  '["Astrología","Alquimia","Filosofía Árabe","Escolástica"]',
  'grounded'
),
(
  'node-fibonacci',
  'Leonardo de Pisa (Fibonacci)',
  'autor',
  'kg:/m/02_9m',
  'Q8763',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800"]',
  'Matemático pisano que introdujo la numeración indo-arábiga en Europa y dedicó su Liber Quadratorum al emperador Federico II tras debatir en su corte.',
  '1170 - 1240',
  1170,
  1240,
  '1220s',
  'Pisa / Sicilia',
  'Pisa',
  43.7228,
  10.4017,
  '["Matemática","Filosofía Árabe"]',
  'grounded'
);

-- 6. Relaciones M:N en bento_hub_nodes (con Michael Scot como Pensador Puente entre Toledo y Palermo)
INSERT OR IGNORE INTO bento_hub_nodes (hub_id, node_id, is_primary_hub, generation) VALUES
('hub-toledo-alfonso-x', 'node-alfonso-x', 1, 2),
('hub-toledo-alfonso-x', 'node-yehuda-ben-moshe', 1, 2),
('hub-toledo-alfonso-x', 'node-gerardo-cremona', 1, 1),
('hub-toledo-alfonso-x', 'node-michael-scot', 0, 1),
('hub-palermo-federico-ii', 'node-federico-ii', 1, 2),
('hub-palermo-federico-ii', 'node-michael-scot', 1, 2),
('hub-palermo-federico-ii', 'node-fibonacci', 1, 2);

-- 7. Aristas Historiográficas Ponderadas (Siglo XIII: Toledo <-> Palermo)
INSERT OR IGNORE INTO bento_edges (
  id, source_id, target_id, category, relation_type, relation_label, weight,
  book_or_source_title, evidence_book, edge_image_url, edge_images_array_json, evidence_note, metadata_json
) VALUES
(
  'edge-alfonso-yehuda-mecenazgo',
  'node-alfonso-x',
  'node-yehuda-ben-moshe',
  'RED_SOCIAL',
  'Mecenó / Financió a',
  'Mecenó y dirigió la traducción astronómica y astrológica de',
  10,
  'Tablas Alfonsíes (1252) & Lapidario (1250)',
  'Tablas Alfonsíes (1252) & Lapidario (1250)',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Lapidario_Alfonso_X.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Lapidario_Alfonso_X.jpg?width=800"]',
  'Alfonso X encomendó a Yehuda ben Moshe la traducción del Lapidario caldeo-árabe y el cálculo de las Tablas Alfonsíes en Toledo.',
  '{"years":"1250-1272","place":"Toledo"}'
),
(
  'edge-gerardo-scot-filiacion',
  'node-gerardo-cremona',
  'node-michael-scot',
  'FILIACION',
  'Influyó en',
  'Legó el corpus de traducciones arabo-latinas en Toledo a',
  8,
  'Liber Astronomiae (Alpetragio, 1217)',
  'Liber Astronomiae (Alpetragio, 1217)',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Gerardus_Cremonensis.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Gerardus_Cremonensis.jpg?width=800"]',
  'Michael Scot continuó en la catedral de Toledo la línea de traducciones científicas iniciada por Gerardo de Cremona antes de partir hacia Sicilia.',
  '{"years":"1210-1220","place":"Toledo"}'
),
(
  'edge-scot-alfonso-influyo',
  'node-michael-scot',
  'node-alfonso-x',
  'FILIACION',
  'Influyó en',
  'Precedió y articuló la transmisión astrológica y averroísta para',
  7,
  'Liber Introductorius & Comentarios a Averroes',
  'Liber Introductorius & Comentarios a Averroes',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Scot.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Scot.jpg?width=800"]',
  'Las traducciones toledanas de Michael Scot conectaron directamente el scriptorium castellano con la corte imperial siciliana.',
  '{"years":"1217-1252","place":"Toledo -> Palermo"}'
),
(
  'edge-federico-scot-mecenazgo',
  'node-federico-ii',
  'node-michael-scot',
  'RED_SOCIAL',
  'Mecenó / Financió a',
  'Nombró astrólogo de cámara y filósofo imperial en Palermo a',
  10,
  'Liber Introductorius (c. 1228) & De Arte Venandi cum Avibus',
  'Liber Introductorius (c. 1228) & De Arte Venandi cum Avibus',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Frederick_II_and_eagle.jpg?width=800"]',
  'Federico II y Michael Scot mantuvieron intensos diálogos sobre cosmología, alquimia e historia natural en la Magna Curia de Palermo.',
  '{"years":"1227-1232","place":"Palermo"}'
),
(
  'edge-federico-fibonacci-mecenazgo',
  'node-federico-ii',
  'node-fibonacci',
  'RED_SOCIAL',
  'Mecenó / Financió a',
  'Patrocinó los torneos matemáticos de Pisa y el Liber Quadratorum de',
  9,
  'Liber Quadratorum (1225) & Liber Abaci (1202)',
  'Liber Quadratorum (1225) & Liber Abaci (1202)',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800"]',
  'Tras resolver los desafíos algebraicos propuestos por Juan de Palermo, Fibonacci dedicó su Liber Quadratorum al emperador Federico II.',
  '{"years":"1225-1240","place":"Pisa <-> Palermo"}'
),
(
  'edge-scot-fibonacci-colaboro',
  'node-michael-scot',
  'node-fibonacci',
  'RED_SOCIAL',
  'Colaboró con',
  'Promovió la revisión segunda del Liber Abaci (1228) junto a',
  8,
  'Liber Abaci (Segunda Edición dedicada a Michael Scot, 1228)',
  'Liber Abaci (Segunda Edición dedicada a Michael Scot, 1228)',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800',
  '["https://commons.wikimedia.org/wiki/Special:FilePath/Fibonacci2.jpg?width=800"]',
  'Fibonacci dedicó explícitamente la edición revisada de 1228 de su Liber Abaci a Michael Scot, filósofo de la corte de Palermo.',
  '{"years":"1225-1228","place":"Pisa -> Palermo"}'
);

