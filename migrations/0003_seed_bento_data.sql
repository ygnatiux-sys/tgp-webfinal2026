-- =============================================================================
-- MIGRATION: 0003_seed_bento_data.sql
-- Base de Datos: tgp-bento-graph (D1: aa01ee43-5c7a-4039-9c44-aa131e240b78)
-- Propósito: Inserción de nodos y aristas semilla para inicializar el grafo
-- =============================================================================

-- 1. HUBS
INSERT OR IGNORE INTO bento_hubs (id, title, era, description, cover_image_url) VALUES 
('hub-hermetismo-renacentista', 'Hermetismo y Polimatía Barroca', 'Siglos XVI - XVII', 'Red de eruditos, tratados cifrados, egiptología temprana y cosmología hermética europea.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Athanasius_Kircher_Portrait.jpg?width=800'),
('hub-revolucion-cientifica', 'Revolución Científica y Alquimia', 'Siglos XVII - XVIII', 'Intersección entre filosofía natural, óptica, matemática y manuscritos alquímicos.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Sir_Isaac_Newton_(1643-1727).jpg?width=800'),
('hub-utopias-edad-moderna', 'Utopías de la Edad Moderna', 'Siglos XVI - XVII', 'Proyectos de ciudades ideales, repúblicas filosóficas y reformas del saber.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Utopia_More_1516.jpg?width=800');

-- 2. NODOS
INSERT OR IGNORE INTO bento_nodes (id, label, type, google_kg_id, wikidata_qid, primary_image_url, images_array_json, summary, epoch, year_start, year_end, decade, region, status) VALUES 
('node-athanasius-kircher', 'Athanasius Kircher', 'autor', 'kg:/m/01587p', 'Q76738', 'https://commons.wikimedia.org/wiki/Special:FilePath/Athanasius_Kircher_Portrait.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Athanasius_Kircher_Portrait.jpg?width=800","https://commons.wikimedia.org/wiki/Special:FilePath/Kircher_-_Oedipus_Aegyptiacus,_1652_-_4937007.tif?width=800"]', 'Polímata jesuita alemán, autor de Oedipus Aegyptiacus y Mundus Subterraneus. Nexo clave entre la egiptología barroca, la acústica y los mitos antediluvianos.', '1602 - 1680', 1602, 1680, '1600s', 'Alemania / Roma', 'grounded'),
('node-isaac-newton', 'Isaac Newton', 'autor', 'kg:/m/03s9v', 'Q935', 'https://commons.wikimedia.org/wiki/Special:FilePath/Sir_Isaac_Newton_(1643-1727).jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Sir_Isaac_Newton_(1643-1727).jpg?width=800","https://commons.wikimedia.org/wiki/Special:FilePath/Prinicipia-title.png?width=800"]', 'Físico, matemático y estudioso de la cronología antigua y la alquimia. Sus manuscritos conectan la mecánica celeste con las proporciones del Templo de Salomón.', '1643 - 1727', 1643, 1727, '1640s', 'Inglaterra', 'grounded'),
('node-tommaso-campanella', 'Tommaso Campanella', 'autor', 'kg:/m/01w5f_', 'Q191850', 'https://commons.wikimedia.org/wiki/Special:FilePath/Tommaso_Campanella.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Tommaso_Campanella.jpg?width=800","https://commons.wikimedia.org/wiki/Special:FilePath/Civitas_Solis_1623.jpg?width=800"]', 'Filósofo dominico italiano, autor de La Ciudad del Sol (Civitas Solis), donde diseña una teocracia astrológica y enciclopédica con muros pedagógicos.', '1568 - 1639', 1568, 1639, '1560s', 'Calabria / Italia', 'grounded');

-- 3. TABLA PUENTE HUB-NODOS (M:N)
INSERT OR IGNORE INTO bento_hub_nodes (hub_id, node_id, is_primary_hub, generation) VALUES 
('hub-hermetismo-renacentista', 'node-athanasius-kircher', 1, 1),
('hub-revolucion-cientifica', 'node-athanasius-kircher', 0, 1),
('hub-revolucion-cientifica', 'node-isaac-newton', 1, 2),
('hub-hermetismo-renacentista', 'node-isaac-newton', 0, 2),
('hub-utopias-edad-moderna', 'node-tommaso-campanella', 1, 1),
('hub-hermetismo-renacentista', 'node-tommaso-campanella', 0, 1);

-- 4. ARISTAS (EDGES)
INSERT OR IGNORE INTO bento_edges (id, source_id, target_id, relation_label, relation_type, book_or_source_title, edge_image_url, edge_images_array_json, evidence_note) VALUES 
('edge-kircher-newton', 'node-athanasius-kircher', 'node-isaac-newton', 'Influyó en estudios de óptica y cronología mediante', 'influencia', 'Ars Magna Lucis et Umbrae (1646) & Oedipus Aegyptiacus (1652)', 'https://commons.wikimedia.org/wiki/Special:FilePath/Ars_magna_lucis_et_umbrae_frontispiece.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Ars_magna_lucis_et_umbrae_frontispiece.jpg?width=800"]', 'Newton consultó las tablas cronológicas egipcias y los experimentos ópticos del tratado de Kircher para sus propios cuadernos sobre la antigüedad de los reinos.'),
('edge-campanella-kircher', 'node-tommaso-campanella', 'node-athanasius-kircher', 'Inspiró el modelo de saber enciclopédico y solar en', 'influencia', 'Civitas Solis (La Ciudad del Sol, 1623)', 'https://commons.wikimedia.org/wiki/Special:FilePath/Civitas_Solis_1623.jpg?width=800', '["https://commons.wikimedia.org/wiki/Special:FilePath/Civitas_Solis_1623.jpg?width=800"]', 'La arquitectura visual del saber universal en los siete círculos de La Ciudad del Sol anticipa el teatro enciclopédico del Museo Kircheriano en Roma.');

