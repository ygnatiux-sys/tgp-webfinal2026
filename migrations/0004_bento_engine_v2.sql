-- =============================================================================
-- MIGRATION: 0004_bento_engine_v2.sql
-- Base de Datos: tgp-bento-graph (D1: aa01ee43-5c7a-4039-9c44-aa131e240b78)
-- Propósito: Evolución a TGP Graph Engine v2 (Taxonomía Historiográfica de 15
--            conectores canónicos, 5 categorías semánticas, pesos 1-10 y metadatos)
-- =============================================================================

-- 1. Nuevas columnas semánticas y ponderadas en bento_edges
ALTER TABLE bento_edges ADD COLUMN category TEXT DEFAULT 'FILIACION';
ALTER TABLE bento_edges ADD COLUMN weight INTEGER DEFAULT 5;
ALTER TABLE bento_edges ADD COLUMN evidence_book TEXT;
ALTER TABLE bento_edges ADD COLUMN metadata_json TEXT DEFAULT '{}';

-- 2. Índices de rendimiento para consultas de subgrafos y análisis de Zeitgeist
CREATE INDEX IF NOT EXISTS idx_bento_edges_category ON bento_edges(category);
CREATE INDEX IF NOT EXISTS idx_bento_edges_relation_type ON bento_edges(relation_type);
CREATE INDEX IF NOT EXISTS idx_bento_edges_weight ON bento_edges(weight);

-- 3. Normalización de aristas semilla existentes a la taxonomía canónica v2
UPDATE bento_edges
SET category = 'FILIACION',
    relation_type = 'Influyó en',
    weight = 9,
    evidence_book = book_or_source_title,
    metadata_json = '{"years":"1652-1687","place":"Roma -> Cambridge","certainty":"alta"}'
WHERE id = 'edge-kircher-newton';

UPDATE bento_edges
SET category = 'FILIACION',
    relation_type = 'Sistematizó a',
    weight = 8,
    evidence_book = book_or_source_title,
    metadata_json = '{"years":"1623-1650","place":"Nápoles -> Roma","certainty":"alta"}'
WHERE id = 'edge-campanella-kircher';

-- 4. Expansión prosopográfica semilla para evidenciar las 5 categorías y comunidades de Louvain
INSERT OR IGNORE INTO bento_nodes (id, label, type, google_kg_id, wikidata_qid, primary_image_url, images_array_json, summary, epoch, year_start, year_end, decade, region, status) VALUES
('node-gottfried-leibniz', 'Gottfried Wilhelm Leibniz', 'autor', 'kg:/m/0397r', 'Q9047', 'https://commons.wikimedia.org/wiki/Special:FilePath/Christoph_Bernhard_Francke_-_Bildnis_des_Philosophen_Leibniz_(ca._1695).jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Christoph_Bernhard_Francke_-_Bildnis_des_Philosophen_Leibniz_(ca._1695).jpg?width=800"]', 'Polímata y filósofo alemán, creador de la Characteristica Universalis y el cálculo infinitesimal. Mantuvo correspondencia directa con Athanasius Kircher sobre combinatoria y lengua universal.', '1646 - 1716', 1646, 1716, '1640s', 'Alemania', 'grounded'),
('node-giordano-bruno', 'Giordano Bruno', 'autor', 'kg:/m/03871', 'Q36303', 'https://commons.wikimedia.org/wiki/Special:FilePath/Giordano_Bruno.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Giordano_Bruno.jpg?width=800"]', 'Filósofo, astrónomo y mnemonista italiano. Defendió la infinitud del cosmos y el arte hermético de la memoria (De umbris idearum).', '1548 - 1600', 1548, 1600, '1540s', 'Nápoles / Roma', 'grounded'),
('node-robert-boyle', 'Robert Boyle', 'autor', 'kg:/m/06j92', 'Q43393', 'https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800"]', 'Filósofo natural anglo-irlandés, pionero de la química experimental moderna y cofundador de la Royal Society en Londres.', '1627 - 1691', 1627, 1691, '1620s', 'Inglaterra / Londres', 'grounded');

INSERT OR IGNORE INTO bento_hub_nodes (hub_id, node_id, is_primary_hub, generation) VALUES
('hub-revolucion-cientifica', 'node-gottfried-leibniz', 1, 2),
('hub-hermetismo-renacentista', 'node-gottfried-leibniz', 0, 2),
('hub-hermetismo-renacentista', 'node-giordano-bruno', 1, 1),
('hub-utopias-edad-moderna', 'node-giordano-bruno', 0, 1),
('hub-revolucion-cientifica', 'node-robert-boyle', 1, 2);

INSERT OR IGNORE INTO bento_edges (id, source_id, target_id, category, relation_type, relation_label, weight, book_or_source_title, evidence_book, edge_image_url, edge_images_array_json, evidence_note, metadata_json) VALUES
('edge-kircher-leibniz', 'node-athanasius-kircher', 'node-gottfried-leibniz', 'RED_SOCIAL', 'Mantuvo correspondencia con', 'Mantuvo correspondencia sobre combinatoria y escritura universal con', 9, 'Ars Magna Sciendi (1669) & De Arte Combinatoria (1666)', 'Ars Magna Sciendi (1669) & De Arte Combinatoria (1666)', 'https://commons.wikimedia.org/wiki/Special:FilePath/Ars_magna_lucis_et_umbrae_frontispiece.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Ars_magna_lucis_et_umbrae_frontispiece.jpg?width=800"]', 'Leibniz intercambió cartas con Kircher en 1670 celebrando su Polygraphia Nova y la búsqueda de un alfabeto de los pensamientos humanos.', '{"years":"1666-1676","place":"Mainz -> Roma"}'),
('edge-newton-leibniz-polemica', 'node-isaac-newton', 'node-gottfried-leibniz', 'TENSION', 'Polemizó con', 'Polemizó por la prioridad del cálculo y el espacio absoluto con', 10, 'Commercium Epistolicum (1712) & Correspondencia Leibniz-Clarke (1715)', 'Commercium Epistolicum (1712) & Correspondencia Leibniz-Clarke (1715)', 'https://commons.wikimedia.org/wiki/Special:FilePath/Prinicipia-title.png?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Prinicipia-title.png?width=800"]', 'Disputa filosófica y matemática central de la Ilustración temprana entre la mecánica newtoniana y la monadología relacional de Leibniz.', '{"years":"1699-1716","place":"Londres <-> Hannover"}'),
('edge-bruno-campanella', 'node-giordano-bruno', 'node-tommaso-campanella', 'FILIACION', 'Influyó en', 'Influyó en la cosmología heliocéntrica y reforma hermética de', 8, 'La Cena de le Ceneri (1584) & Apologia pro Galileo (1622)', 'La Cena de le Ceneri (1584) & Apologia pro Galileo (1622)', 'https://commons.wikimedia.org/wiki/Special:FilePath/Giordano_Bruno.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Giordano_Bruno.jpg?width=800"]', 'Ambos dominicos napolitanos compartieron la matriz filosófica de Telesio y la visión de una reforma cosmológica solar.', '{"years":"1584-1623","place":"Nápoles / Roma"}'),
('edge-boyle-newton', 'node-robert-boyle', 'node-isaac-newton', 'RED_SOCIAL', 'Colaboró con', 'Intercambió recetas alquímicas y ensayos corpusculares con', 8, 'The Sceptical Chymist (1661) & De Natura Acidorum', 'The Sceptical Chymist (1661) & De Natura Acidorum', 'https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800"]', 'Boyle y Newton mantuvieron un intenso intercambio experimental sobre la transmutación metálica y la filosofía corpuscular en la Royal Society.', '{"years":"1676-1691","place":"Londres / Cambridge"}'),
('edge-boyle-kircher-refutacion', 'node-robert-boyle', 'node-athanasius-kircher', 'TENSION', 'Refutó / Se opuso a', 'Refutó experimentalmente las hipótesis barométricas e hidrostáticas de', 6, 'New Experiments Physico-Mechanical (1660)', 'New Experiments Physico-Mechanical (1660)', 'https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Boyle_0001.jpg?width=800"]', 'Boyle contrastó con su bomba de vacío la doctrina aristotélico-jesuita del horror vacui defendida en el círculo romano.', '{"years":"1660-1671","place":"Oxford <-> Roma"}');

