-- ============================================================================
-- FASE 2: Semilla Piloto "Tango" (puzzle_slug = 'tango')
-- QIDs verificados en vivo contra https://www.wikidata.org/w/api.php
-- Cero mezcla con grafo. clásico (no se insertan en bento_hub_nodes)
-- ============================================================================

INSERT INTO bento_nodes (
  id, slug, label, type, subtipo_entidad, wikidata_qid,
  summary, epoch, year_start, year_end, region, city_name, lat, lng, status
) VALUES
  (
    'node-tango-buenos-aires', 'buenos-aires', 'Buenos Aires', 'acontecimiento', 'lugar', 'Q1486',
    'Ciudad-puerto del Río de la Plata donde convergieron migraciones, milonga y organito para gestar el tango moderno.',
    'Siglos XIX–XXI', 1880, 2026, 'Río de la Plata', 'Buenos Aires', -34.6037, -58.3816, 'grounded'
  ),
  (
    'node-tango-guardia-vieja', 'guardia-vieja', 'Guardia Vieja', 'acontecimiento', 'periodo', 'Q16573056',
    'Etapa fundacional del tango (c. 1880–1920) marcada por tríos de guitarra, flauta, violín y la llegada del bandoneón.',
    'Guardia Vieja', 1880, 1920, 'Río de la Plata', 'Buenos Aires', -34.6037, -58.3816, 'grounded'
  ),
  (
    'node-tango-carlos-gardel', 'carlos-gardel', 'Carlos Gardel', 'autor', 'persona', 'Q229613',
    'Cantor, compositor y actor que fijó el canon del tango-canción y proyectó el género al disco y al cine internacional.',
    'Guardia Nueva', 1890, 1935, 'Río de la Plata', 'Buenos Aires', -34.6037, -58.3816, 'grounded'
  ),
  (
    'node-tango-la-cumparsita', 'la-cumparsita', 'La cumparsita', 'obra', 'obra', 'Q765883',
    'Tango compuesto por Gerardo Matos Rodríguez en Montevideo (1916–1917), convertido en himno estructural del repertorio rioplatense.',
    'Guardia Vieja', 1916, 1917, 'Río de la Plata', 'Montevideo', -34.9011, -56.1645, 'grounded'
  ),
  (
    'node-tango-anibal-troilo', 'anibal-troilo', 'Aníbal Troilo', 'autor', 'persona', 'Q381843',
    'Bandoneonista, director y compositor ("Pichuco") cuyo fraseo y orquesta típica definieron la Época de Oro del tango.',
    'Época de Oro', 1914, 1975, 'Río de la Plata', 'Buenos Aires', -34.6037, -58.3816, 'grounded'
  ),
  (
    'node-tango-osvaldo-pugliese', 'osvaldo-pugliese', 'Osvaldo Pugliese', 'autor', 'persona', 'Q380673',
    'Pianista, compositor y director que llevó la síncopa rítmica ("la yumba") y la organización cooperativa de orquesta a su máxima tensión.',
    'Época de Oro', 1905, 1995, 'Río de la Plata', 'Buenos Aires', -34.6037, -58.3816, 'grounded'
  ),
  (
    'node-tango-astor-piazzolla', 'astor-piazzolla', 'Astor Piazzolla', 'autor', 'persona', 'Q172505',
    'Bandoneonista y compositor que integró contrapunto barroco, jazz y síncopa porteña para fundar la vanguardia del Tango Nuevo.',
    'Vanguardia', 1921, 1992, 'Río de la Plata', 'Buenos Aires', -34.6037, -58.3816, 'grounded'
  ),
  (
    'node-tango-octeto-bsas', 'octeto-buenos-aires', 'Octeto Buenos Aires', 'concepto', 'institucion', 'Q7076856',
    'Conjunto instrumental fundado por Astor Piazzolla en 1955 que prescindió del cantor y sumó guitarra eléctrica para renovar la cámara tanguera.',
    'Vanguardia', 1955, 1958, 'Río de la Plata', 'Buenos Aires', -34.6037, -58.3816, 'grounded'
  ),
  (
    'node-tango-adios-nonino', 'adios-nonino', 'Adiós Nonino', 'obra', 'obra', 'Q2158791',
    'Obra instrumental compuesta por Astor Piazzolla en 1959 tras la muerte de su padre Vicente ("Nonino"), síntesis de lamento y fuga.',
    'Vanguardia', 1959, 1959, 'Río de la Plata', 'Buenos Aires', -34.6037, -58.3816, 'grounded'
  ),
  (
    'node-tango-nuevo', 'tango-nuevo', 'Tango nuevo', 'concepto', 'concepto_simbolo', 'Q1632601',
    'Corriente estética surgida en la década de 1950 que desplazó al tango del salón de baile hacia la escucha de concierto.',
    'Vanguardia', 1955, 1992, 'Río de la Plata', 'Buenos Aires', -34.6037, -58.3816, 'grounded'
  )
ON CONFLICT(id) DO UPDATE SET
  slug = excluded.slug,
  subtipo_entidad = excluded.subtipo_entidad,
  wikidata_qid = excluded.wikidata_qid,
  summary = excluded.summary,
  status = 'grounded';

INSERT INTO bento_edges (
  id, source_id, target_id, layer, category,
  relation_type, sub_arista, relation_label, matiz_tecnico,
  nivel_certeza, estado_revision, anio_inicio, anio_fin,
  book_or_source_title, evidence_note
) VALUES
  (
    'edge-tango-cumparsita-guardia', 'node-tango-la-cumparsita', 'node-tango-guardia-vieja',
    'analitica', 'ANALITICA', 'SITUADO_EN', 'marco_espacio_tiempo',
    'Gestada en el tramo final de la Guardia Vieja rioplatense (1916–1917)',
    'compas_binario_transicion', 'verificado', 'aprobado', '1916', '1917',
    'Horacio Ferrer, El Libro del Tango (1980)',
    'Estrenada en Montevideo en 1917 por la orquesta de Roberto Firpo.'
  ),
  (
    'edge-tango-gardel-bsas', 'node-tango-carlos-gardel', 'node-tango-buenos-aires',
    'analitica', 'ANALITICA', 'SITUADO_EN', 'marco_espacio_tiempo',
    'Desarrolló su matriz vocal y discográfica desde el circuito porteño del Abasto y Corrientes',
    'tango_cancion_porteno', 'verificado', 'aprobado', '1917', '1935',
    'Simón Collier, Carlos Gardel: Su vida, su música, su época (1988)',
    'Grabación fundacional de Mi noche triste en 1917.'
  ),
  (
    'edge-tango-troilo-gardel', 'node-tango-anibal-troilo', 'node-tango-carlos-gardel',
    'analitica', 'ANALITICA', 'DERIVA_DE', 'genealogia_o_influencia',
    'Asimila la respiración y el fraseo cantabile gardeliano en el bandoneón de su orquesta típica',
    'fraseo_cantabile', 'verificado', 'aprobado', '1937', '1955',
    'María Susana Azzi, Antropología del Tango (1991)',
    'Troilo trasladó la cadencia vocal de Gardel al fuelle solista.'
  ),
  (
    'edge-tango-piazzolla-troilo', 'node-tango-astor-piazzolla', 'node-tango-anibal-troilo',
    'analitica', 'ANALITICA', 'SITUADO_EN', 'pertenece_a',
    'Integró la fila de bandoneones y fue arreglador de la orquesta de Aníbal Troilo (1939–1944)',
    'escuela_bandoneonistica', 'verificado', 'aprobado', '1939', '1944',
    'Astor Piazzolla & Natalio Gorin, A manera de memorias (1990)',
    'Formación directa en la orquesta típica de Pichuco.'
  ),
  (
    'edge-tango-octeto-piazzolla', 'node-tango-octeto-bsas', 'node-tango-astor-piazzolla',
    'analitica', 'ANALITICA', 'DERIVA_DE', 'autoria_o_fuente',
    'Fundado por Astor Piazzolla en 1955 como laboratorio instrumental sin cantor',
    'ruptura_camara', 'verificado', 'aprobado', '1955', '1958',
    'María Susana Azzi & Simon Collier, Le Grand Tango (2000)',
    'Hito institucional del pasaje del baile a la escucha.'
  ),
  (
    'edge-tango-nuevo-octeto', 'node-tango-nuevo', 'node-tango-octeto-bsas',
    'analitica', 'ANALITICA', 'DERIVA_DE', 'genealogia_o_influencia',
    'Deriva del laboratorio de cámara y contrapunto del Octeto Buenos Aires',
    'acento_332_contrapunto', 'verificado', 'aprobado', '1955', '1960',
    'Diego Fischerman & Abel Gilbert, Piazzolla el mal entendido (2009)',
    'Uso sistemático del 3+3+2 y armonía extendida.'
  ),
  (
    'edge-tango-tango-nuevo-guardia', 'node-tango-nuevo', 'node-tango-guardia-vieja',
    'analitica', 'ANALITICA', 'DESMONTA_A', 'rompe_o_polemiza',
    'Desmonta la subordinación del tango al pulso bailable y a la forma canción tradicional',
    'emancipacion_concierto', 'verificado', 'aprobado', '1955', '1970',
    'Diego Fischerman & Abel Gilbert, Piazzolla el mal entendido (2009)',
    'Polémica histórica entre tradicionalistas y vanguardia.'
  ),
  (
    'edge-tango-adios-nonino-piazzolla', 'node-tango-adios-nonino', 'node-tango-astor-piazzolla',
    'analitica', 'ANALITICA', 'DERIVA_DE', 'autoria_o_fuente',
    'Compuesta por Astor Piazzolla en Nueva York en octubre de 1959',
    'elegia_contrapuntistica', 'verificado', 'aprobado', '1959', '1959',
    'María Susana Azzi & Simon Collier, Le Grand Tango (2000)',
    'Dedicatoria elegíaca a Vicente Piazzolla.'
  ),
  (
    'edge-tango-pugliese-piazzolla', 'node-tango-osvaldo-pugliese', 'node-tango-astor-piazzolla',
    'analogica', 'ANALOGICA', 'RESUENA_CON', 'tecnica_convergente',
    'Convergen en la intensificación rítmica y el tratamiento sinfónico del arrastre tanguero desde polos distintos',
    'yumba_vs_332', 'interpretacion', 'aprobado', '1945', '1989',
    'Omar García Brunelli, Estudios sobre la obra de Astor Piazzolla (2008)',
    'Diálogo armónico y rítmico coronado en el concierto conjunto de Ámsterdam (1989).'
  ),
  (
    'edge-tango-nuevo-bsas', 'node-tango-nuevo', 'node-tango-buenos-aires',
    'analogica', 'ANALOGICA', 'ENCARNA_HIPOTESIS', 'sintoma_de',
    'Traduce en tensión armónica la modernización urbana y cosmopolita del Buenos Aires de posguerra',
    'modernidad_portena', 'interpretacion', 'aprobado', '1955', '1975',
    'Beatriz Sarlo, Una modernidad periférica: Buenos Aires 1920 y 1930 (1988)',
    'Lectura histórico-cultural del pulso urbano porteño.'
  )
ON CONFLICT(id) DO UPDATE SET
  sub_arista = excluded.sub_arista,
  relation_label = excluded.relation_label,
  matiz_tecnico = excluded.matiz_tecnico,
  estado_revision = 'aprobado';

INSERT OR IGNORE INTO bento_edge_puzzles (puzzle_slug, edge_id) VALUES
  ('tango', 'edge-tango-cumparsita-guardia'),
  ('tango', 'edge-tango-gardel-bsas'),
  ('tango', 'edge-tango-troilo-gardel'),
  ('tango', 'edge-tango-piazzolla-troilo'),
  ('tango', 'edge-tango-octeto-piazzolla'),
  ('tango', 'edge-tango-nuevo-octeto'),
  ('tango', 'edge-tango-tango-nuevo-guardia'),
  ('tango', 'edge-tango-adios-nonino-piazzolla'),
  ('tango', 'edge-tango-pugliese-piazzolla'),
  ('tango', 'edge-tango-nuevo-bsas');
