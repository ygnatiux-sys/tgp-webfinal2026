-- =============================================================================
-- SEED IDEMPOTENTE: migrations/0014_seed_arqueologia_prohibida_y_macrosalas.sql
-- Pobla:
--   1) 3 Macro-Salas iniciales + mapeo de las 9 salas reales de bento_puzzles_registry
--      y la sala raíz 'red-global-tgp'
--   2) grafo_nodo_fechas (doble fecha nacimiento vs. obra ancla) para los 5 autores
--   3) Semilla #1 en grafo_escenas_informes + sus 5 grafo_notas_rag_ancladas
-- =============================================================================

-- 1) MACRO-SALAS
INSERT OR REPLACE INTO grafo_macro_salas (id, slug, titulo, descripcion, orden, activa) VALUES
  ('macro-tecnologia-materialidad', 'tecnologia-y-materialidad', 'Tecnología y Materialidad Antigua', 'Metalurgia meteorítica, sitios arqueológicos y cultura material.', 1, 1),
  ('macro-archivo-heterodoxo', 'archivo-heterodoxo', 'Genealogías del Archivo Heterodoxo', 'Red Global TGP, saberes ocultos, gnosticismo y disputas del canon.', 2, 1),
  ('macro-cultura-lenguaje', 'cultura-y-lenguaje', 'Historia Cultural, Lenguaje y Clasificación', 'Erotismo, tango, lingüística indoeuropea, epistemología e historia argentina.', 3, 1);

-- 2) SALAS CONFIG (solo slugs reales verificados en D1)
INSERT OR REPLACE INTO grafo_salas_config (sala_id, macro_sala_id, titulo_corto, orden, destacada, estado) VALUES
  ('hierro-celeste-metalurgia-meteoritica', 'macro-tecnologia-materialidad', 'Hierro celeste', 1, 1, 'publicada'),
  ('arqueosemiotica-material', 'macro-tecnologia-materialidad', 'Arqueosemiótica Material', 2, 0, 'borrador'),
  ('red-global-tgp', 'macro-archivo-heterodoxo', 'Red Global TGP (60 nodos)', 1, 1, 'publicada'),
  ('gnosticismo', 'macro-archivo-heterodoxo', 'Gnosticismo y Saberes Ocultos', 2, 1, 'publicada'),
  ('disputa-escolastica-neotomismo', 'macro-archivo-heterodoxo', 'La Arena Escolástica', 3, 0, 'borrador'),
  ('erotica-oriente-occidente', 'macro-cultura-lenguaje', 'Erótica: Oriente y Occidente', 1, 1, 'publicada'),
  ('tango', 'macro-cultura-lenguaje', 'Tango: Matriz Porteña', 2, 1, 'publicada'),
  ('epistemologia-de-la-clasificacion', 'macro-cultura-lenguaje', 'Epistemología de la Clasificación', 3, 1, 'publicada'),
  ('pie-linguistica-global', 'macro-cultura-lenguaje', 'PIE: Lingüística Global', 4, 0, 'borrador'),
  ('historia-argentina-1880-1910', 'macro-cultura-lenguaje', 'Historia Argentina (1880–1910)', 5, 0, 'borrador');

-- 3) DOBLE FECHA DE AUTORES (nacimiento vs. obra ancla)
INSERT OR REPLACE INTO grafo_nodo_fechas (nodo_id, anio_nacimiento, anio_muerte, anio_obra_ancla, obra_ancla, editorial) VALUES
  ('node-immanuel-velikovsky', 1895, 1979, 1950, 'Worlds in Collision', 'Macmillan / Doubleday (1950)'),
  ('node-erich-von-daniken', 1935, 2026, 1968, 'Erinnerungen an die Zukunft', 'Primera edición alemana (1968)'),
  ('node-charles-berlitz', 1914, 2003, 1974, 'The Bermuda Triangle (y The Mystery of Atlantis, 1969)', 'Edición comercial masiva (1969 / 1974)'),
  ('node-david-hatcher-childress', 1957, NULL, 1988, 'Lost Cities of Ancient Lemuria & the Pacific', 'Serie editorial de viaje y anomalías (1988)'),
  ('node-michael-cremo', 1948, NULL, 1993, 'Forbidden Archeology: The Hidden History of the Human Race', 'Bhaktivedanta Institute, San Diego (1993)');

-- 4) SEMILLA #1: ARQUEOLOGÍA PROHIBIDA & CATASTROFISMO S. XX
INSERT OR REPLACE INTO grafo_escenas_informes (
  clave_canonica, sala_id, capa, relacion_tipo, titulo,
  rango_anios_obras, rango_anios_biograficos, escala_temporal,
  clasificacion_009_json, nodos_ordenados_json, escena_resumen, informe_json,
  hash_fuentes, modelo_generador, estado
) VALUES (
  'red-global-tgp|analogica|MUTA_EN|node-charles-berlitz,node-david-hatcher-childress,node-erich-von-daniken,node-immanuel-velikovsky,node-michael-cremo',
  'red-global-tgp',
  'analogica',
  'MUTA_EN',
  'Arqueología Prohibida y Catastrofismo s. XX: del choque planetario al filtro de conocimiento',
  '1950-1993',
  '1895-2026',
  'Siglo XX (posguerra a posguerra fría)',
  '{"dominio":"historiografia_heterodoxa","capa_editorial":"analogica","estatuto_epistemico":"genealogia_cultural_de_hipotesis_no_academicas","soporte_evidencia":"bibliografia_primaria_verificada_sin_cruce_turso","maestro":"MUTA_EN","sub_arista":"metamorfosis_soporte"}',
  '[{"nodo_id":"node-immanuel-velikovsky","nombre":"Immanuel Velikovsky","anio_nacimiento":1895,"anio_muerte":1979,"anio_obra_ancla":1950,"obra_ancla":"Worlds in Collision","editorial":"Macmillan / Doubleday (1950)","rol_en_linaje":"Catastrofismo cósmico y lectura literal de mitos antiguos"},{"nodo_id":"node-erich-von-daniken","nombre":"Erich von Däniken","anio_nacimiento":1935,"anio_muerte":2026,"anio_obra_ancla":1968,"obra_ancla":"Erinnerungen an die Zukunft","editorial":"Primera edición alemana (1968)","rol_en_linaje":"Paleoastronáutica y salto al best-seller masivo"},{"nodo_id":"node-charles-berlitz","nombre":"Charles Berlitz","anio_nacimiento":1914,"anio_muerte":2003,"anio_obra_ancla":1974,"obra_ancla":"The Bermuda Triangle (y The Mystery of Atlantis, 1969)","editorial":"Edición comercial masiva (1969 / 1974)","rol_en_linaje":"Formato de expediente de misterio y difusión masiva"},{"nodo_id":"node-david-hatcher-childress","nombre":"David Hatcher Childress","anio_nacimiento":1957,"anio_muerte":null,"anio_obra_ancla":1988,"obra_ancla":"Lost Cities of Ancient Lemuria & the Pacific","editorial":"Serie editorial de viaje y anomalías (1988)","rol_en_linaje":"Crónica itinerante de ciudades perdidas y difusión seriada"},{"nodo_id":"node-michael-cremo","nombre":"Michael A. Cremo","anio_nacimiento":1948,"anio_muerte":null,"anio_obra_ancla":1993,"obra_ancla":"Forbidden Archeology: The Hidden History of the Human Race","editorial":"Bhaktivedanta Institute, San Diego (1993, con Richard L. Thompson)","rol_en_linaje":"Giro epistemológico: tesis del filtro de conocimiento institucional"}]',
  'Entre 1950 y 1993, cinco autores desplazaron el foco del misterio antiguo desde las catástrofes planetarias (Velikovsky) y los antiguos astronautas (von Däniken) hacia la crónica comercial de anomalías (Berlitz, Childress) y la crítica al llamado filtro de conocimiento académico (Cremo). La relación es analógica: documenta la mutación de un formato editorial, no una escuela académica ni pruebas empíricas validadas.',
  '{"tesis":"Entre 1950 y 1993 el ensayo heterodoxo muta desde la especulación cósmico-mítica hacia una industria editorial global y, finalmente, hacia una teoría del sesgo institucional sobre la evidencia arqueológica.","secuencia_comentada":[{"nodo_id":"node-immanuel-velikovsky","hito":"1950 · Worlds in Collision","funcion":"Establece el molde de posguerra: cruzar mitología comparada con hipótesis físicas rechazadas por el consenso científico."},{"nodo_id":"node-erich-von-daniken","hito":"1968 · Erinnerungen an die Zukunft","funcion":"Reemplaza el agente astronómico por intervención extraterrestre y convierte el género en fenómeno editorial planetario."},{"nodo_id":"node-charles-berlitz","hito":"1969-1974 · The Mystery of Atlantis / The Bermuda Triangle","funcion":"Estandariza el libro de anomalías geográficas y mitos atlantistas para consumo de masas."},{"nodo_id":"node-david-hatcher-childress","hito":"1988 · Lost Cities of Ancient Lemuria & the Pacific","funcion":"Consolida la crónica de viaje alternativa y el inventario seriado de sitios y ciudades perdidas."},{"nodo_id":"node-michael-cremo","hito":"1993 · Forbidden Archeology","funcion":"Desplaza el eje hacia la sociología de la ciencia, proponiendo un ''filtro de conocimiento'' para defender una antigüedad humana extrema alineada con fuentes védicas."}],"limite_de_prueba":"Este recorte analógico no prueba herencia directa obligada entre los cinco autores ni valida sus hipótesis frente a la astronomía, la geología o la paleoantropología. Tampoco contiene todavía citas textuales paginadas desde Turso."}',
  'seed-arqueologia-prohibida-v1',
  'manual_verificado_v1',
  'publicado'
);

-- 5) NOTAS RAG ANCLADAS EN D1 (apertura instantánea, cero llamadas automáticas a Turso)
INSERT OR REPLACE INTO grafo_notas_rag_ancladas (
  id, clave_canonica, nodo_id, orden, autor, obra, anio,
  editorial_o_contexto, cita_o_sintesis, tipo_nota,
  turso_libro_id, turso_fragmento_id, estado_verificacion
) VALUES
  ('rag-velikovsky-1950-01', 'red-global-tgp|analogica|MUTA_EN|node-charles-berlitz,node-david-hatcher-childress,node-erich-von-daniken,node-immanuel-velikovsky,node-michael-cremo', 'node-immanuel-velikovsky', 1, 'Immanuel Velikovsky', 'Worlds in Collision', 1950, 'Macmillan (abril 1950) / Doubleday, Nueva York', 'En el prefacio formula un programa de catástrofes celestes ocurridas en tiempos históricos basadas en tradiciones míticas y registros antiguos de distintos pueblos.', 'fuente_primaria', NULL, NULL, 'pendiente_cruce_turso'),
  ('rag-daniken-1968-01', 'red-global-tgp|analogica|MUTA_EN|node-charles-berlitz,node-david-hatcher-childress,node-erich-von-daniken,node-immanuel-velikovsky,node-michael-cremo', 'node-erich-von-daniken', 2, 'Erich von Däniken', 'Erinnerungen an die Zukunft (Chariots of the Gods?)', 1968, 'Primera edición 1968; autor fallecido el 10/01/2026 (90 años)', 'Populariza la hipótesis de los antiguos astronautas en monumentos y trazados como Nazca; obra eje de la paleoastronáutica de masas.', 'fuente_primaria', NULL, NULL, 'pendiente_cruce_turso'),
  ('rag-berlitz-1974-01', 'red-global-tgp|analogica|MUTA_EN|node-charles-berlitz,node-david-hatcher-childress,node-erich-von-daniken,node-immanuel-velikovsky,node-michael-cremo', 'node-charles-berlitz', 3, 'Charles Berlitz', 'The Bermuda Triangle / The Mystery of Atlantis', 1974, '1969 (Atlantis, ed. rev. 1976) y 1974 (Bermuda Triangle)', 'Articula la transición entre la atlantología clásica y el expediente de misterio geográfico contemporáneo de circulación masiva.', 'fuente_primaria', NULL, NULL, 'pendiente_cruce_turso'),
  ('rag-childress-1988-01', 'red-global-tgp|analogica|MUTA_EN|node-charles-berlitz,node-david-hatcher-childress,node-erich-von-daniken,node-immanuel-velikovsky,node-michael-cremo', 'node-david-hatcher-childress', 4, 'David Hatcher Childress', 'Lost Cities of Ancient Lemuria & the Pacific', 1988, 'Serie Lost Cities (1988)', 'Compila relatos de exploración y teorías de continentes perdidos en clave de narrativa de viaje alternativa.', 'fuente_primaria', NULL, NULL, 'pendiente_cruce_turso'),
  ('rag-cremo-1993-01', 'red-global-tgp|analogica|MUTA_EN|node-charles-berlitz,node-david-hatcher-childress,node-erich-von-daniken,node-immanuel-velikovsky,node-michael-cremo', 'node-michael-cremo', 5, 'Michael A. Cremo y Richard L. Thompson', 'Forbidden Archeology: The Hidden History of the Human Race', 1993, 'Bhaktivedanta Institute, San Diego (1993)', 'Propone el concepto de ''knowledge filter'' (filtro de conocimiento) para explicar el descarte académico de registros anómalos en paleoantropología.', 'fuente_primaria', NULL, NULL, 'pendiente_cruce_turso');
