-- =============================================================================
-- SEED IDEMPOTENTE: migrations/0011_seed_rudbeck_dossiers_fase1.sql
-- Generado automáticamente por scripts/seed-grafo-dossiers-fase1.mjs
--  - Corrige ÚNICAMENTE las 2 aristas confirmadas de Olof Rudbeck en bento_edges
--  - Carga/actualiza 2 dossiers eruditos en grafo_relacion_dossiers
--  - Registra etiquetas y hallazgos de auditoría QA (idempotente)
-- =============================================================================

-- 1) Corrección confirmada #1: Athanasius Kircher (1665) -> Olof Rudbeck (1679)
--    Respeta trigger 6x12 de bento_edges: relation_type=MUTA_EN + sub_arista=reemplaza_o_retoma
--    (El código fino REAPROPIA_E_INVIERTE vive en grafo_relacion_dossiers)
UPDATE bento_edges
SET source_id = 'node-athanasius-kircher',
    target_id = 'node-olof-rudbeck',
    relation_type = 'MUTA_EN',
    sub_arista = 'reemplaza_o_retoma',
    relation_label = 'Rudbeck retoma el aparato erudito y el mapa atlántico de Kircher y desplaza el eje hacia Suecia',
    book_or_source_title = 'Mundus Subterraneus (1665) → Atlantica (1679)'
WHERE id = 'edge-inbox-athanasius-kircher-olof-rudbeck';

-- 2) Corrección confirmada #2: Olof Rudbeck (1679) -> Jean-Sylvain Bailly (1779)
--    Respeta trigger 6x12 de bento_edges: relation_type=DERIVA_DE + sub_arista=genealogia_o_influencia
--    con dirección única origen->destino (1679 -> 1779); código fino INFLUYE_EN en grafo_relacion_dossiers
UPDATE bento_edges
SET source_id = 'node-olof-rudbeck',
    target_id = 'node-jean-sylvain-bailly',
    relation_type = 'DERIVA_DE',
    sub_arista = 'genealogia_o_influencia',
    relation_label = 'Influyó en la premisa septentrional de Bailly (con giro desde Suecia hacia el norte asiático)',
    book_or_source_title = 'Atlantica (1679) → Lettres sur l''Atlantide de Platon (1779)'
WHERE id = 'edge-inbox-olof-rudbeck-jean-sylvain-bailly';

-- 3) Carga idempotente en grafo_relacion_dossiers
INSERT INTO grafo_relacion_dossiers (
  id, relacion_id, slug, etiqueta_codigo, etiqueta_humana,
  fecha_origen, fecha_destino, delta_anios, etiqueta_temporal,
  matiz_editorial, titulo_cruce, resumen_nivel1, brief_nivel2,
  tiene_nota_critica, titulo_nota_critica, nota_critica, fuentes_verificadas,
  destacado, url_articulo, estado, version_prompt, hash_fuente,
  creado_por, modelo_ia, revisado_por, notas_qa
) VALUES (
  'dossier-kircher-rudbeck', 'edge-inbox-athanasius-kircher-olof-rudbeck', 'kircher-rudbeck', 'REAPROPIA_E_INVIERTE', 'Reapropiación e inversión',
  1665, 1679, 14, '1665 → 1679 · +14 años',
  '«Retoma y desplaza hacia el norte»', 'Mundus Subterraneus (1665) → Atlantica (1679)', 'Kircher no refutó a Rudbeck: publicó catorce años antes. Rudbeck tomó su erudición y mapa atlántico para trasladar la Atlántida a Suecia.', 'En 1665 el polímata jesuita Athanasius Kircher (1602–1680), titular de la cátedra de matemáticas en el Collegio Romano, publicó en Ámsterdam su *Mundus Subterraneus*, una enciclopedia sobre el interior de la Tierra, los mares, los fósiles y el Geocosmos. Allí incluyó el célebre mapa impreso de la isla de la Atlántida situada en medio del océano Atlántico entre el Viejo y el Nuevo Mundo, buscando conciliar los diálogos de Platón (*Timeo* y *Critias*), las tradiciones egipcias y el Diluvio bíblico dentro de un mismo marco difusionista y naturalista. Catorce años después, en 1679, apareció en Upsala el primer volumen de *Atland eller Manheim* (*Atlantica*, completada en cuatro tomos hasta 1702), obra monumental del médico, anatomista y rector Olof Rudbeck (1630–1702). Dado que Kircher falleció en 1680, nunca desmontó ni refutó la hipótesis sueca. La dirección real del vínculo es inversa: Rudbeck aprovechó el aparato erudito barroco, el método comparativo de fuentes antiguas y la ambición totalizadora inaugurada por autores como Kircher, pero invirtió radicalmente su vector geográfico. En lugar de situar la civilización primordial en el eje mediterráneo o en medio del Atlántico, Rudbeck desplazó el centro de origen hacia Escandinavia e identificó a Suecia con la verdadera Atlántida platónica, cuna de la escritura rúnica y de los mitos clásicos, al servicio del goticismo sueco del siglo XVII.',
  1, 'Corrección erudita: anacronismo de dirección', 'Es frecuente confundir el contraste entre dos tesis opuestas con una polémica directa o una refutación. Aquí la cronología impide esa lectura: *Mundus Subterraneus* circuló en 1664/1665 (reimpreso en 1678), mientras el primer tomo de *Atlantica* apareció en Upsala en 1679 y Kircher murió en 1680. Nunca debe rotularse este vínculo como “Kircher desmonta a Rudbeck”: se trata de una reapropiación metodológica con inversión del eje geográfico, donde la obra posterior absorbe y tuerce el marco anterior.', '[{"autor":"Athanasius Kircher","titulo":"Mundus subterraneus in XII libros digestus","publicacion":"Ámsterdam: Apud Joannem Janssonium van Waesberghe","anio":"1664/1665 (ed. 1678)","detalle":"Fuente primaria."},{"autor":"Agustín Udías","titulo":"Athanasius Kircher''s Mundus Subterraneus (The subterranean world)","publicacion":"Estudio sobre el Geocosmos y el programa enciclopédico kircheriano","anio":"s/f verificado en copia digital","detalle":"Referencia secundaria (y ver también Athanasius Kircher and Terrestrial Magnetism, Leiden, 2020, DOI 10.1163)."},{"autor":"Ignacio Gómez de Liaño","titulo":"Athanasius Kircher, itinerario del éxtasis o las imágenes de un saber universal","publicacion":"Madrid: Siruela","anio":"2001","detalle":"Estudio general."},{"autor":"Paula Findlen (ed.)","titulo":"Athanasius Kircher: The Last Man Who Knew Everything","publicacion":"Londres: Routledge","anio":"2004","detalle":"Volumen colectivo de referencia."}]',
  1, NULL, 'en_revision', 'manual_verificado_v1', '131d50645c5f8ba9929dbcab',
  'humano_editorial', NULL, 'pendiente_xavier', 'Corregido desde DESMONTA_A -> REAPROPIA_E_INVIERTE (1665 -> 1679).'
)
ON CONFLICT(slug) DO UPDATE SET
  relacion_id = excluded.relacion_id,
  etiqueta_codigo = excluded.etiqueta_codigo,
  etiqueta_humana = excluded.etiqueta_humana,
  fecha_origen = excluded.fecha_origen,
  fecha_destino = excluded.fecha_destino,
  delta_anios = excluded.delta_anios,
  etiqueta_temporal = excluded.etiqueta_temporal,
  matiz_editorial = excluded.matiz_editorial,
  titulo_cruce = excluded.titulo_cruce,
  resumen_nivel1 = excluded.resumen_nivel1,
  brief_nivel2 = excluded.brief_nivel2,
  tiene_nota_critica = excluded.tiene_nota_critica,
  titulo_nota_critica = excluded.titulo_nota_critica,
  nota_critica = excluded.nota_critica,
  fuentes_verificadas = excluded.fuentes_verificadas,
  destacado = excluded.destacado,
  estado = excluded.estado,
  version_prompt = excluded.version_prompt,
  hash_fuente = excluded.hash_fuente,
  creado_por = excluded.creado_por,
  revisado_por = excluded.revisado_por,
  notas_qa = excluded.notas_qa,
  updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now');

INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)
VALUES ('relacion_dossier', 'dossier-kircher-rudbeck', 'correccion_academica_2026_12', 'Carga inicial verificada Fase 1');
INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)
VALUES ('relacion_dossier', 'dossier-kircher-rudbeck', 'pendiente_revision_humana', 'revisado_por = pendiente_xavier');
INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)
VALUES ('relacion_dossier', 'dossier-kircher-rudbeck', 'sin_articulo_web', 'url_articulo IS NULL');

INSERT INTO grafo_relacion_dossiers (
  id, relacion_id, slug, etiqueta_codigo, etiqueta_humana,
  fecha_origen, fecha_destino, delta_anios, etiqueta_temporal,
  matiz_editorial, titulo_cruce, resumen_nivel1, brief_nivel2,
  tiene_nota_critica, titulo_nota_critica, nota_critica, fuentes_verificadas,
  destacado, url_articulo, estado, version_prompt, hash_fuente,
  creado_por, modelo_ia, revisado_por, notas_qa
) VALUES (
  'dossier-rudbeck-bailly', 'edge-inbox-olof-rudbeck-jean-sylvain-bailly', 'rudbeck-bailly', 'INFLUYE_EN', 'Derivación y desplazamiento',
  1679, 1779, 100, '1679 → 1779 · +100 años',
  '«Influyó en (con giro boreal)»', 'Atlantica (1679) → Lettres sur l''Atlantide de Platon (1779)', 'Un siglo después, el astrónomo Bailly retomó la tesis nórdica de Rudbeck, pero desplazó el foco atlante desde Suecia hacia el norte asiático.', 'Exactamente un siglo después del primer tomo de *Atlantica*, el astrónomo francés Jean-Sylvain Bailly (1736–1793) publicó sus *Lettres sur l''Atlantide de Platon et sur l''ancienne histoire de l''Asie* (1779). Lector atento de Olof Rudbeck, Bailly recogió la premisa provocadora del médico sueco: la civilización y los conocimientos antiguos no habrían nacido necesariamente en las riberas cálidas del Mediterráneo o del Nilo, sino que habrían descendido desde el norte hacia el sur. Sin embargo, Bailly secularizó y reubicó la hipótesis de raíz. A diferencia del patriotismo goticista de Rudbeck, no aceptó que Suecia fuese literalmente la isla platónica: apoyado en el determinismo climático ilustrado (en la línea de Montesquieu y Buffon), situó a un pueblo primordial desaparecido en el extremo norte de Eurasia, sepultado bajo el hielo por el enfriamiento terrestre. De ese modo, el vínculo marca una mutación clave: lo que empezó como erudición nacionalista barroca terminó traducido al lenguaje de la astronomía y la historia universal ilustradas.',
  1, 'Corrección erudita: dirección temporal y matiz historiográfico', 'Un rótulo pasivo (“deriva de”) acompañado del texto “influyó en” invierte el sentido del siglo que separa ambas obras (1679 → 1779). En cuanto al contenido, conviene evitar dos exageraciones al leer a Bailly: primero, no copió la Suecia mitificada de Rudbeck, sino que desplazó la hipótesis al norte asiático; segundo, como precisa la historiografía moderna, Bailly no racializó a sus atlantes, aunque sus premisas sobre el descenso norte-sur prepararon el terreno conceptual del posterior mito ario del siglo XIX.', '[{"autor":"Olof Rudbeck","titulo":"Atland eller Manheim (Atlantica)","publicacion":"Upsala (4 vols.)","anio":"1679–1702","detalle":"Fuente primaria."},{"autor":"David Allen Harvey","titulo":"The Lost Caucasian Civilization: Jean-Sylvain Bailly and the Roots of the Aryan Myth","publicacion":"Modern Intellectual History, vol. 11, n.º 2 (agosto de 2014), pp. 279–306","anio":"2014","detalle":"DOI: 10.1017/S147924431400002X"}]',
  1, NULL, 'en_revision', 'manual_verificado_v1', 'f3c5d1631ceb4fa5d746ed6b',
  'humano_editorial', NULL, 'pendiente_xavier', 'Normalizado a dirección única origen->destino (Rudbeck 1679 -> Bailly 1779) y código INFLUYE_EN.'
)
ON CONFLICT(slug) DO UPDATE SET
  relacion_id = excluded.relacion_id,
  etiqueta_codigo = excluded.etiqueta_codigo,
  etiqueta_humana = excluded.etiqueta_humana,
  fecha_origen = excluded.fecha_origen,
  fecha_destino = excluded.fecha_destino,
  delta_anios = excluded.delta_anios,
  etiqueta_temporal = excluded.etiqueta_temporal,
  matiz_editorial = excluded.matiz_editorial,
  titulo_cruce = excluded.titulo_cruce,
  resumen_nivel1 = excluded.resumen_nivel1,
  brief_nivel2 = excluded.brief_nivel2,
  tiene_nota_critica = excluded.tiene_nota_critica,
  titulo_nota_critica = excluded.titulo_nota_critica,
  nota_critica = excluded.nota_critica,
  fuentes_verificadas = excluded.fuentes_verificadas,
  destacado = excluded.destacado,
  estado = excluded.estado,
  version_prompt = excluded.version_prompt,
  hash_fuente = excluded.hash_fuente,
  creado_por = excluded.creado_por,
  revisado_por = excluded.revisado_por,
  notas_qa = excluded.notas_qa,
  updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now');

INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)
VALUES ('relacion_dossier', 'dossier-rudbeck-bailly', 'correccion_academica_2026_12', 'Carga inicial verificada Fase 1');
INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)
VALUES ('relacion_dossier', 'dossier-rudbeck-bailly', 'pendiente_revision_humana', 'revisado_por = pendiente_xavier');
INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)
VALUES ('relacion_dossier', 'dossier-rudbeck-bailly', 'sin_articulo_web', 'url_articulo IS NULL');

-- 4) Hallazgos de auditoría QA (2 resueltos + anomalías detectadas en solo lectura)
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-rudbeck-kircher-anacronismo', 'anacronismo_direccion_refutacion', 'ALTA', 'edge-inbox-athanasius-kircher-olof-rudbeck', 'RESUELTO en Fase 1: Kircher (Mundus Subterraneus, 1665; †1680) figuraba con DESMONTA_A hacia Rudbeck (Atlantica, 1679). Corregido a REAPROPIA_E_INVIERTE con dossier erudito.', 1)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-rudbeck-bailly-direccion-mixta', 'verbo_pasivo_y_direccion_invertida', 'ALTA', 'edge-inbox-olof-rudbeck-jean-sylvain-bailly', 'RESUELTO en Fase 1: figuraba source=Bailly (1779) -[DERIVA_DE]-> target=Rudbeck (1679) con cartel "← Desde" y flecha "1679 -> 1779". Invertido a source=Rudbeck -> target=Bailly con INFLUYE_EN.', 1)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-aa6069ef8c', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-campanella-kircher', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Athanasius Kircher (1652) -[DERIVA_DE]-> Tommaso Campanella (1568) | "Retoma y sistematiza el modelo de saber enciclopédico y solar de Tommaso Campanella"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-23958da80c', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-bruno-campanella', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Tommaso Campanella (1568) -[DERIVA_DE]-> Giordano Bruno (1548) | "Deriva de la cosmología heliocéntrica y reforma hermética de Giordano Bruno"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-5ea1d77fd3', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gerardo-scot-filiacion', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Michael Scot (1175) -[DERIVA_DE]-> Gerardo de Cremona (1114) | "Recibe el corpus de traducciones arabo-latinas toledanas de Gerardo de Cremona"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-8724374160', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-scot-alfonso-influyo', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Alfonso X el Sabio (1221) -[DERIVA_DE]-> Michael Scot (1175) | "Articula su programa astronómico sobre la transmisión astrológica y averroísta de Michael Scot"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-ref-ana-94d1c98c32', 'anacronismo_refutacion', 'ALTA', 'edge-geo-mvupn36c-5', 'Cobá (-250–400) -[DESMONTA_A]-> Chichén Itzá (1050) | "Disputa por el control del corredor comercial oriental (Sacbé 1 Cobá-Yaxuná de 100 km)" | fuente: "Shaw · Maya Sacbeob: Form and Function (2008)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-dis-des-70259dce9e', 'matiz_disputa_en_desmonta', 'BAJA', 'edge-geo-mvupn36c-5', 'Código DESMONTA_A rotulado como disputa mutua: Cobá (-250) -> Chichén Itzá (1050) | "Disputa por el control del corredor comercial oriental (Sacbé 1 Cobá-Yaxuná de 100 km)" | fuente: "Shaw · Maya Sacbeob: Form and Function (2008)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-a47497f7b9', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-al-maqrizi-athanasius-kircher', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Athanasius Kircher (1652) -[DERIVA_DE]-> Taqi al-Din al-Maqrizi (1462) | "Retoma las crónicas árabes de Surid e Idris/Hermes transmitidas por al-Maqrizi"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-a1c21538a6', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-annio-de-viterbo-gregorio-garcia', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Gregorio García (1607) -[DERIVA_DE]-> Annio de Viterbo (1498) | "Adopta el molde genealógico noájida del Pseudo-Beroso de Annio de Viterbo"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-7e72135c6b', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-gonzalo-fernandez-de-gregorio-garcia', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Gregorio García (1607) -[DERIVA_DE]-> Gonzalo Fernández de Oviedo (1535) | "Recoge la hipótesis de las Hespérides y la Atlántida indiana de Gonzalo Fernández de Oviedo"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-356e7136e3', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-gregorio-garcia-athanasius-kircher', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Athanasius Kircher (1652) -[DERIVA_DE]-> Gregorio García (1607) | "Retoma el catálogo de hipótesis sobre dispersión posdiluviana de Gregorio García"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-6bddd793eb', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-menasseh-ben-israel-lord-kingsborough', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Edward King, Lord Kingsborough (1831) -[DERIVA_DE]-> Menasseh ben Israel (1650) | "Retoma la línea mesiánica de las Diez Tribus Perdidas en América de Menasseh ben Israel"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-5bc013c1c4', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-athanasius-kircher-joseph-francois-lafi', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Joseph-François Lafitau (1724) -[DERIVA_DE]-> Athanasius Kircher (1652) | "Aplica el método comparativo jesuita de símbolos y ritos formulado por Athanasius Kircher"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-18bb9bcc79', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-athanasius-kircher-antoine-court-de-geb', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Antoine Court de Gébelin (1773) -[DERIVA_DE]-> Athanasius Kircher (1652) | "Deriva del Egipto hermético kircheriano hacia el alegorismo ilustrado de Le Monde primitif"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-54e94d0448', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-jose-de-acosta-francisco-javier-cla', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Francisco Javier Clavijero (1780) -[DERIVA_DE]-> José de Acosta (1590) | "Continúa la tradición jesuita crítica y la defensa del desarrollo endógeno americano de José de Acosta"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-f015e7ceec', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-jean-sylvain-bailly-charles-francois-dup', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Charles-François Dupuis (1795) -[DERIVA_DE]-> Jean-Sylvain Bailly (1775) | "Deriva de la tesis del pueblo astrónomo prehistórico de Bailly hacia el origen astral de los cultos"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-13ac1047f3', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-william-jones-friedrich-schlegel', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Friedrich Schlegel (1808) -[DERIVA_DE]-> William Jones (1786) | "Deriva de la hipótesis indoeuropea de William Jones hacia el Urvolk indio del Romanticismo"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-e1732c9b56', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-charles-francois-dup-godfrey-higgins', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Godfrey Higgins (1836) -[DERIVA_DE]-> Charles-François Dupuis (1795) | "Adopta el ciclo precesional y la mitología astral comparada de Charles-François Dupuis"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-ba91b39838', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-william-jones-godfrey-higgins', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Godfrey Higgins (1836) -[DERIVA_DE]-> William Jones (1786) | "Incorpora la epigrafía y filología comparada de la Asiatic Society de William Jones"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-bc79121eb3', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-lord-kingsborough-brasseur-de-bourbour', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Charles-Étienne Brasseur de Bourbourg (1861) -[DERIVA_DE]-> Edward King, Lord Kingsborough (1831) | "Parte de la compilación de códices mesoamericanos y difusionismo de Lord Kingsborough"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-9fc83973bb', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-godfrey-higgins-helena-blavatsky', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Helena Petrovna Blavatsky (1877) -[DERIVA_DE]-> Godfrey Higgins (1836) | "Sistematiza en Isis Unveiled (1877) la matriz ocultista e histórica de Anacalypsis (Higgins, 1836)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-88656f7355', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-inbox-brasseur-de-bourbour-ignatius-donnelly', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Ignatius Donnelly (1882) -[DERIVA_DE]-> Charles-Étienne Brasseur de Bourbourg (1861) | "Toma la evidencia maya y mesoamericana de Brasseur de Bourbourg como sostén del puente atlante"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-dbe4da19f2', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-tango-troilo-gardel', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Aníbal Troilo (1914) -[DERIVA_DE]-> Carlos Gardel (1890) | "Asimila la respiración y el fraseo cantabile gardeliano en el bandoneón de su orquesta típica"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-78ec89ba1d', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-tango-octeto-piazzolla', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Octeto Buenos Aires (1955) -[DERIVA_DE]-> Astor Piazzolla (1921) | "Fundado por Astor Piazzolla en 1955 como laboratorio instrumental sin cantor"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-6fa17eba50', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-tango-adios-nonino-piazzolla', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Adiós Nonino (1959) -[DERIVA_DE]-> Astor Piazzolla (1921) | "Compuesta por Astor Piazzolla en Nueva York en octubre de 1959"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-807520cc0b', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-01-charles-berl-david-hatche', 'Charles Berlitz (1969) -[DERIVA_DE]-> David Hatcher Childress (1984) | "Influyó en subgénero de ciudades perdidas" | fuente: "Lost Cities (1984)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-cod-mat-c2b9640d4a', 'contradiccion_codigo_matiz', 'MEDIA', 'edge-b6-01-charles-berl-david-hatche', 'DERIVA_DE con matiz activo: Charles Berlitz -> David Hatcher Childress | "Influyó en subgénero de ciudades perdidas"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-6fbbba0c01', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-02-erich-von-da-david-hatche', 'Erich von Däniken (1968) -[DERIVA_DE]-> David Hatcher Childress (1984) | "Influyó en tecnologías antiguas perdidas" | fuente: "Technology of the Gods"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-cod-mat-e8386a295e', 'contradiccion_codigo_matiz', 'MEDIA', 'edge-b6-02-erich-von-da-david-hatche', 'DERIVA_DE con matiz activo: Erich von Däniken -> David Hatcher Childress | "Influyó en tecnologías antiguas perdidas"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-3b55827468', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-04-flinders-pet-christopher-', 'W. M. Flinders Petrie (1883) -[DERIVA_DE]-> Christopher Dunn (1998) | "Relectura técnica de registros de corte en granito" | fuente: "The Pyramids and Temples of Gizeh (1883)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-f0e9ac2520', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-05-flinders-pet-ben-van-kerk', 'W. M. Flinders Petrie (1883) -[DERIVA_DE]-> Ben van Kerkwyk (UnchartedX) (2018) | "Base metrológica de vasijas y taladros egipcios" | fuente: "The Pyramids and Temples of Gizeh (1883)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-88f7e34867', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-06-charles-fran-robert-bauva', 'Charles-François Dupuis (1795) -[DERIVA_DE]-> Robert Bauval (1994) | "Precursor de lectura astronómica del mito" | fuente: "The Orion Mystery (1994)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-3aa58e4231', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-07-ignatius-don-graham-hanco', 'Ignatius Donnelly (1882) -[DERIVA_DE]-> Graham Hancock (1995) | "Matriz difusionista de civilización madre perdida" | fuente: "Fingerprints of the Gods (1995)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-0314048e2d', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-08-jean-sylvain-graham-hanco', 'Jean-Sylvain Bailly (1775) -[DERIVA_DE]-> Graham Hancock (1995) | "Hipótesis de civilización arcaica anterior al diluvio" | fuente: "Fingerprints of the Gods (1995)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-aaa00c6a68', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-10-immanuel-vel-robert-m-sch', 'Immanuel Velikovsky (1950) -[DERIVA_DE]-> Robert M. Schoch (1999) | "Continuidad de la línea catastrofista geológica" | fuente: "Forgotten Civilization (2012)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-77843b4198', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-b6-11-robert-m-sch-robert-bauva', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Robert M. Schoch (1999) -[DERIVA_DE]-> Robert Bauval (1994) | "Convergencia datación Esfinge y Correlación de Orión"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-510476147d', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-b6-12-robert-m-sch-graham-hanco', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Robert M. Schoch (1999) -[DERIVA_DE]-> Graham Hancock (1995) | "Base geológica para antigüedad de la Esfinge"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-b29a690428', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-b6-13-christopher--graham-hanco', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Christopher Dunn (1998) -[DERIVA_DE]-> Graham Hancock (1995) | "Diálogo técnico sobre ingeniería lítica en Giza"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-eb6fac90fa', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-14-robert-bauva-andrew-colli', 'Robert Bauval (1994) -[DERIVA_DE]-> Andrew Collins (2014) | "Extensión de arqueoastronomía de Orión a Cygnus" | fuente: "The Cygnus Key (2018)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-5e7e9ab1ca', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-15-graham-hanco-andrew-colli', 'Graham Hancock (1995) -[DERIVA_DE]-> Andrew Collins (2014) | "Integración de Göbekli Tepe en civilización glaciar" | fuente: "Göbekli Tepe: Genesis of the Gods (2014)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-0786faaab4', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-16-godfrey-higg-freddy-silva', 'Godfrey Higgins (1836) -[DERIVA_DE]-> Freddy Silva (2002) | "Herencia del eje simbólico-iniciático universal" | fuente: "First Templar Nation (2012)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-b0ea5c646f', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-17-helena-blava-freddy-silva', 'Helena Petrovna Blavatsky (1877) -[DERIVA_DE]-> Freddy Silva (2002) | "Continuidad de tradición esotérica y templos" | fuente: "The Lost Art of Resurrection (2014)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-81cca75d39', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-b6-18-andrew-colli-freddy-silva', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Andrew Collins (2014) -[DERIVA_DE]-> Freddy Silva (2002) | "Diálogo sobre sitios sagrados y arquitectura megalítica"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-5c6cecbd5d', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-19-erich-von-da-mauro-biglin', 'Erich von Däniken (1968) -[DERIVA_DE]-> Mauro Biglino (2010) | "Relectura filológica literalista de los Elohim" | fuente: "Il libro che cambierà per sempre le nostre idee sulla Bibbia (2010)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-ace67327f5', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-20-antoine-cour-richard-cass', 'Antoine Court de Gébelin (1773) -[DERIVA_DE]-> Richard Cassaro (2011) | "Herencia del simbolismo comparativo universal" | fuente: "Written in Stone (2011)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-7b7d97f30a', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-21-godfrey-higg-richard-cass', 'Godfrey Higgins (1836) -[DERIVA_DE]-> Richard Cassaro (2011) | "Genealogía de religión prehistórica común" | fuente: "Written in Stone (2011)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-52bb5111c5', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-22-helena-blava-richard-cass', 'Helena Petrovna Blavatsky (1877) -[DERIVA_DE]-> Richard Cassaro (2011) | "Veta simbolista del siglo XIX en GodSelf Icon" | fuente: "The Missing Link (2016)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-8e0462dc86', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-b6-23-richard-cass-freddy-silva', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Richard Cassaro (2011) -[DERIVA_DE]-> Freddy Silva (2002) | "Convergencia en simbolismo arquitectónico iniciático"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-4f95f064ba', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-24-erich-von-da-michael-tell', 'Erich von Däniken (1968) -[DERIVA_DE]-> Michael Tellinger (2005) | "Filiación del paleo-contacto en sur de África" | fuente: "African Temples of the Anunnaki (2013)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-2516ca014f', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-25-zecharia-sit-michael-tell', 'Zecharia Sitchin (1976) -[DERIVA_DE]-> Michael Tellinger (2005) | "Adopción del marco Anunnaki y extracción aurífera" | fuente: "Slave Species of the Gods (2005)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-922dbc0a22', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-26-michael-crem-michael-tell', 'Michael A. Cremo (1993) -[DERIVA_DE]-> Michael Tellinger (2005) | "Estiramiento extremo de la cronología humana (200.000 años)" | fuente: "African Temples of the Anunnaki (2013)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-9dfade7534', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-b6-28-martin-sweat-graham-hanco', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Martin Sweatman (2017) -[DERIVA_DE]-> Graham Hancock (1995) | "Fuente académica sobre Pilar 43 de Göbekli Tepe e impacto Dryas Reciente"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-b64d7eba1e', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-b6-29-martin-sweat-randall-carl', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Martin Sweatman (2017) -[DERIVA_DE]-> Randall Carlson (2015) | "Convergencia académica sobre impacto cometario del Dryas Reciente"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-9e353b1fff', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-b6-34-immanuel-vel-randall-carl', 'Immanuel Velikovsky (1950) -[DERIVA_DE]-> Randall Carlson (2015) | "Filiación en catastrofismo geológico del Pleistoceno" | fuente: "Kosmographia"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-b9c7e8679d', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-menandro-gnostico-genealogia-o-influencia-node-colab-simon-el-mago', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Menandro (40) -[DERIVA_DE]-> Simón el Mago (1) | "Discípulo samaritano de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-259a6ad78f', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-ptolomeo-gnostico-genealogia-o-influencia-node-colab-valentin', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Ptolomeo (130) -[DERIVA_DE]-> Valentín (100) | "Sistematizó la escuela occidental de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-1b0908e276', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-heracleon-genealogia-o-influencia-node-colab-valentin', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Heracleón (145) -[DERIVA_DE]-> Valentín (100) | "Discípulo exegético de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-5c3620f5cf', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-clemente-de-alejandria-genealogia-o-influencia-node-colab-filon-de-a', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Clemente de Alejandría (150) -[DERIVA_DE]-> Filón de Alejandría (-20) | "Hereda la exégesis alegórica de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-b04963229f', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-hipolito-de-roma-genealogia-o-influencia-node-colab-ireneo-de-lyon', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Hipólito de Roma (170) -[DERIVA_DE]-> Ireneo de Lyon (130) | "Continúa el dossier heresiológico de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-e80139f2ef', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-epifanio-de-salamina-genealogia-o-influencia-node-colab-ireneo-de-ly', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Epifanio de Salamina (315) -[DERIVA_DE]-> Ireneo de Lyon (130) | "Compila y amplía el catálogo de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-1063dc327d', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-plotino-genealogia-o-influencia-node-colab-numenio-de-apamea', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Plotino (205) -[DERIVA_DE]-> Numenio de Apamea (150) | "Retoma lecturas medioplatónicas de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-eadbe1ddb2', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-porfirio-de-tiro-genealogia-o-influencia-node-colab-plotino', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Porfirio de Tiro (233) -[DERIVA_DE]-> Plotino (205) | "Discípulo y editor de las Enéadas de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-415b384b1e', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-jamblico-de-calcis-genealogia-o-influencia-node-colab-porfirio-de-ti', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Jámblico de Calcis (245) -[DERIVA_DE]-> Porfirio de Tiro (233) | "Formado en la línea neoplatónica de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-e6fc885065', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-mani-genealogia-o-influencia-node-colab-bardaisan-de-edesa', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Mani (216) -[DERIVA_DE]-> Bardaisán de Edesa (154) | "Asimila cosmología siríaca de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-7f1ea85fd2', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-gnosticismo-node-colab-mani-genealogia-o-influencia-node-colab-marcion-de-sinope', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Mani (216) -[DERIVA_DE]-> Marción de Sinope (85) | "Integra la crítica antijudaica y dualista de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-01935f6fd9', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-catulo-genealogia-o-influencia-node-colab-safo-de-lesb', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Cayo Valerio Catulo (-84) -[DERIVA_DE]-> Safo de Lesbos (-630) | "traduce y adapta"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-c37d214505', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-longo-de-lesbos-genealogia-o-influencia-node-colab-saf', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Longo de Lesbos (100) -[DERIVA_DE]-> Safo de Lesbos (-630) | "retoma imagineria de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-68051aff81', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-ovidio-genealogia-o-influencia-node-colab-catulo', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Ovidio (-43) -[DERIVA_DE]-> Cayo Valerio Catulo (-84) | "sistematiza elegia de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-e23ff8f591', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-marcial-genealogia-o-influencia-node-colab-catulo', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Marco Valerio Marcial (40) -[DERIVA_DE]-> Cayo Valerio Catulo (-84) | "hereda invectiva de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-4489fd889e', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-luciano-de-samosata-genealogia-o-influencia-node-colab', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Luciano de Samósata (125) -[DERIVA_DE]-> Aristófanes (-446) | "prolonga satira de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-41d31f9eb8', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-andres-el-capellan-genealogia-o-influencia-node-colab-', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Andrés el Capellán (1150) -[DERIVA_DE]-> Ovidio (-43) | "adapta preceptiva de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-0aa932a04e', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-giovanni-boccaccio-genealogia-o-influencia-node-colab-', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Giovanni Boccaccio (1313) -[DERIVA_DE]-> Apuleyo (124) | "reelabora relatos de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-03cdbc62a9', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-geoffrey-chaucer-genealogia-o-influencia-node-colab-fa', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Geoffrey Chaucer (1343) -[DERIVA_DE]-> Fabliaux medievales (1150) | "incorpora humor de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-e06e53764c', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-geoffrey-chaucer-genealogia-o-influencia-node-colab-gi', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Geoffrey Chaucer (1343) -[DERIVA_DE]-> Giovanni Boccaccio (1313) | "adopta estructura de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-8ccbd9e2cc', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-margarita-de-navarra-genealogia-o-influencia-node-cola', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Margarita de Navarra (1492) -[DERIVA_DE]-> Giovanni Boccaccio (1313) | "modela obra sobre"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-64070b1dfb', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-pietro-aretino-genealogia-o-influencia-node-colab-luci', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Pietro Aretino (1492) -[DERIVA_DE]-> Luciano de Samósata (125) | "radicaliza dialogo de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-54869c7b91', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-john-cleland-genealogia-o-influencia-node-colab-pietro', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): John Cleland (1709) -[DERIVA_DE]-> Pietro Aretino (1492) | "continua linaje de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-b3caefb522', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-denis-diderot-genealogia-o-influencia-node-colab-giova', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Denis Diderot (1713) -[DERIVA_DE]-> Giovanni Boccaccio (1313) | "hereda licenciosidad de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-5249d6952f', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-denis-diderot-genealogia-o-influencia-node-colab-antoi', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Denis Diderot (1713) -[DERIVA_DE]-> Antoine Galland (1646) | "parodia marco de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-9e6a2e1756', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-charles-baudelaire-genealogia-o-influencia-node-colab-', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Charles Baudelaire (1821) -[DERIVA_DE]-> Théophile Gautier (1811) | "reconoce magisterio de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-822932b25b', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-rachilde-genealogia-o-influencia-node-colab-charles-ba', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Rachilde (Marguerite Vallette-Eymery) (1860) -[DERIVA_DE]-> Charles Baudelaire (1821) | "adopta decadencia de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-ec8bb5e9b4', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-oscar-wilde-genealogia-o-influencia-node-colab-charles', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Oscar Wilde (1854) -[DERIVA_DE]-> Charles Baudelaire (1821) | "asimila simbolismo de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-6e0eb61b30', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-pierre-louys-genealogia-o-influencia-node-colab-safo-d', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Pierre Louÿs (1870) -[DERIVA_DE]-> Safo de Lesbos (-630) | "emula voz de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-2ad86a91cb', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-pierre-louys-genealogia-o-influencia-node-colab-lucian', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Pierre Louÿs (1870) -[DERIVA_DE]-> Luciano de Samósata (125) | "traduce y adapta a"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-934dade286', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-aubrey-beardsley-genealogia-o-influencia-node-colab-os', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Aubrey Beardsley (1872) -[DERIVA_DE]-> Oscar Wilde (1854) | "ilustra texto de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-d45b911ea7', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-aubrey-beardsley-genealogia-o-influencia-node-colab-sh', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Aubrey Beardsley (1872) -[DERIVA_DE]-> Hishikawa Moronobu y la cultura Shunga / Enpon (1618) | "asimila trazo de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-3b6dde901e', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-aubrey-beardsley-genealogia-o-influencia-node-colab-ar', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Aubrey Beardsley (1872) -[DERIVA_DE]-> Aristófanes (-446) | "ilustra comedia de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-792540659a', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-memorias-de-una-princesa-rusa-genealogia-o-influencia-', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Memorias de una princesa rusa (1890) -[DERIVA_DE]-> Marqués de Sade (1740) | "emula transgresiones de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-e139070ba8', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-memorias-de-una-princesa-rusa-autoria-o-fuente-node-co', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Memorias de una princesa rusa (1890) -[DERIVA_DE]-> Erotika Biblion Society (Nichols y Smithers) (1888) | "proviene de imprenta de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-2aaefd974b', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-teleny-autoria-o-fuente-node-colab-erotika-biblion-soc', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Teleny, or The Reverse of the Medal (1893) -[DERIVA_DE]-> Erotika Biblion Society (Nichols y Smithers) (1888) | "editada bajo sello de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-7ae39bd9f1', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-the-pearl-genealogia-o-influencia-node-colab-the-roman', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): The Pearl (1879) -[DERIVA_DE]-> The Romance of Lust (1873) | "reutiliza codigos de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-ref-ana-736c49ca53', 'anacronismo_refutacion', 'ALTA', 'edge-erotica-oriente-occidente-node-colab-ekaterina-dashkova-refuta-o-corrige-node-colab-memoria', 'Princesa Ekaterina Dáshkova (1743–1810) -[DESMONTA_A]-> Memorias de una princesa rusa (1890) | "desmiente falsedad historica de" | fuente: "Princesa Ekaterina Dáshkova, Memorias (1840)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-4a28618e59', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-antoine-galland-genealogia-o-influencia-node-colab-las', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Antoine Galland (1646) -[DERIVA_DE]-> Las mil y una noches (Alf Layla wa-Layla) (800) | "traduce expurgando pasajes de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-bc45c8876f', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-richard-francis-burton-genealogia-o-influencia-node-co', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Richard Francis Burton (y Kama Shastra Society) (1821) -[DERIVA_DE]-> Las mil y una noches (Alf Layla wa-Layla) (800) | "vierte sin expurgar"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-2b6a83ad5e', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-joseph-charles-mardrus-genealogia-o-influencia-node-co', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Joseph-Charles Mardrus (1868) -[DERIVA_DE]-> Las mil y una noches (Alf Layla wa-Layla) (800) | "reerotiza ciclo de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-68f0a7c76b', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-erotika-biblion-society-genealogia-o-influencia-node-c', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Erotika Biblion Society (Nichols y Smithers) (1888) -[DERIVA_DE]-> Richard Francis Burton (y Kama Shastra Society) (1821) | "calca estrategia legal de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-aacd964af5', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-muhammad-al-nafzawi-genealogia-o-influencia-node-colab', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Muhammad al-Nafzawi (1380) -[DERIVA_DE]-> Ahmad al-Tifashi (1184) | "prolonga disciplina de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-7047fa17f5', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-kalyanamalla-genealogia-o-influencia-node-colab-vatsya', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Kalyanamalla (1450) -[DERIVA_DE]-> Vātsyāyana (150) | "actualiza preceptiva de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-4b75508a1b', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-node-colab-li-yu-genealogia-o-influencia-node-colab-jin-ping-mei', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Li Yu (1611) -[DERIVA_DE]-> Jin Ping Mei (El ciruelo en el vaso de oro) (1580) | "replica con satira a"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-0f280dfb72', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-giovanni-boccaccio-genealogia-o-influencia-fabliaux-medievales', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Giovanni Boccaccio (1313) -[DERIVA_DE]-> Fabliaux medievales (1150) | "eleva a prosa"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-1c7f05618a', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-charles-baudelaire-genealogia-o-influencia-safo-de-lesbos', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Charles Baudelaire (1821) -[DERIVA_DE]-> Safo de Lesbos (-630) | "recrea mito de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-2272313e09', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-richard-francis-burton-genealogia-o-influencia-vatsyayana', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Richard Francis Burton (y Kama Shastra Society) (1821) -[DERIVA_DE]-> Vātsyāyana (150) | "traduce y difunde"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-df226710f0', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-richard-francis-burton-genealogia-o-influencia-kalyanamalla', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Richard Francis Burton (y Kama Shastra Society) (1821) -[DERIVA_DE]-> Kalyanamalla (1450) | "vierte privadamente tratado de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-5806f12e60', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-oriente-occidente-richard-francis-burton-genealogia-o-influencia-muhammad-al-nafzaw', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Richard Francis Burton (y Kama Shastra Society) (1821) -[DERIVA_DE]-> Muhammad al-Nafzawi (1380) | "publica en ingles a"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-a817d2afe1', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-disputa-escolastica-neotomismo-pedro-hispano-genealogia-o-influencia-pedro-abelardo', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Pedro Hispano (1215) -[DERIVA_DE]-> Pedro Abelardo (1079) | "Toma y formaliza el método de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-8fd3e7c721', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-disputa-escolastica-neotomismo-boecio-de-dacia-genealogia-o-influencia-pedro-abelardo', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Boecio de Dacia (1240) -[DERIVA_DE]-> Pedro Abelardo (1079) | "Toma y formaliza el método de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-787e9f12bf', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-disputa-escolastica-neotomismo-etienne-gilson-genealogia-o-influencia-leon-xiii', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Étienne Gilson (1884) -[DERIVA_DE]-> León XIII (1810) | "Consolida el programa neotomista de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-f242df59d6', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-disputa-escolastica-neotomismo-jacques-maritain-genealogia-o-influencia-leon-xiii', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Jacques Maritain (1882) -[DERIVA_DE]-> León XIII (1810) | "Consolida el programa neotomista de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-791425ce5b', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-disputa-escolastica-neotomismo-etienne-gilson-genealogia-o-influencia-tomas-de-aquino', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Étienne Gilson (1884) -[DERIVA_DE]-> Tomás de Aquino (1225) | "Ordena el mapa medieval hacia"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-dis-des-906939e31f', 'matiz_disputa_en_desmonta', 'BAJA', 'edge-disputa-escolastica-neotomismo-alain-de-libera-refuta-o-corrige-etienne-gilson', 'Código DESMONTA_A rotulado como disputa mutua: Alain de Libera (1948) -> Étienne Gilson (1884) | "Cuestiona el marco historiográfico de" | fuente: "Alain de Libera, Pensar en la Edad Media (1991) / La querelle des universaux (1996) vs. É. Gilson (1944)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-00d16153ce', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-erotica-catalina-ii-de-rusia-pablo-i-de-rusia', 'Catalina II la Grande (1729) -[DERIVA_DE]-> Pablo I de Rusia (1754) | "Madre y antecesora de" | fuente: "Archivo dinástico Romanov"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-36276cc8e7', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-erotica-luis-garcia-berlanga-la-sonrisa-vertical', 'Luis García Berlanga (1921) -[DERIVA_DE]-> La Sonrisa Vertical (Tusquets Editores) (1977) | "Cofunda la colección" | fuente: "Tusquets Editores, La Sonrisa Vertical (1977)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-0e9ca85a25', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-erotica-beatriz-de-moura-la-sonrisa-vertical', 'Beatriz de Moura (1939) -[DERIVA_DE]-> La Sonrisa Vertical (Tusquets Editores) (1977) | "Cofunda la colección" | fuente: "Tusquets Editores, La Sonrisa Vertical (1977)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-211ec35a40', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-alicia-dujovne-ortiz-elizaveta-landa', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Alicia Dujovne Ortiz (1940) -[DERIVA_DE]-> Elizaveta Landa (1900) | "Prologa la obra de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-631c0487ca', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-erotica-hishikawa-moronobu-ihara-saikaku', 'Hishikawa Moronobu (1618) -[DERIVA_DE]-> Ihara Saikaku (1642) | "Ilustra la edición de Edo (1684) de" | fuente: "Ihara Saikaku, Kōshoku Ichidai Otoko (ed. Edo, 1684)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-dcd30b50f1', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-miguel-leon-portilla-cantares-mexicanos-cuecuechcuicatl', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Miguel León-Portilla (1926) -[DERIVA_DE]-> Cantares Mexicanos (Cuecuechcuicatl y Ahuilcuicatl) (1550) | "Coordina la edición crítica de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-dc23c24924', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-patrick-johansson-cantares-mexicanos-cuecuechcuicatl', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Patrick Johansson (1946) -[DERIVA_DE]-> Cantares Mexicanos (Cuecuechcuicatl y Ahuilcuicatl) (1550) | "Analiza los ahuilcuicatl de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-ec29f05518', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-alfredo-barrera-vasquez-cantares-de-dzitbalche', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Alfredo Barrera Vásquez (1900) -[DERIVA_DE]-> Cantares de Dzitbalché (1700) | "Traduce y rescata"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-a7b8061943', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-erotica-gerald-taylor-manuscrito-de-huarochiri', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Gerald Taylor (1933) -[DERIVA_DE]-> Manuscrito quechua de Huarochirí (1598) | "Publica la edición crítica de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-ac9039af99', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-epistemologia-de-la-clasificacion-clasificacion-colonada-pmest-autoria-o-fuente-s-r-rangana', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Clasificación Colonada (PMEST) (1933) -[DERIVA_DE]-> S. R. Ranganathan (1892) | "Sistematizó a"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-2dc06d9261', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-epistemologia-de-la-clasificacion-zettelkasten-luhmann-autoria-o-fuente-niklas-luhmann', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Zettelkasten (Fichero en red) (1952) -[DERIVA_DE]-> Niklas Luhmann (1927) | "Sistematizó a"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-fc74130688', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-tg-pablo-estigarribia-deriva_de-carlos-di-sarli', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Pablo Estigarribia (1980) -[DERIVA_DE]-> Carlos Di Sarli (1903) | "relee el legado pianistico de"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-b48fb0b9d5', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-buzon-roberto-grela-deriva_de-con-roberto-grela-album', 'Roberto Grela (1913) -[DERIVA_DE]-> Con la colaboración especial de Roberto Grela (Álbum) (1960) | "colabora en" | fuente: "Portada de disco CBS (Leopoldo Federico con la colaboración especial de Roberto Grela)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-9bcd2025f7', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-buzon-leopoldo-federico-deriva_de-con-roberto-grela-album', 'Leopoldo Federico (1927) -[DERIVA_DE]-> Con la colaboración especial de Roberto Grela (Álbum) (1960) | "interpreta" | fuente: "Portada de disco CBS"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-56e81c22ee', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-buzon-pablo-estigarribia-deriva_de-tangos-para-piano-album', 'Pablo Estigarribia (1980) -[DERIVA_DE]-> Tangos para Piano (2000) | "interpreta" | fuente: "Captura de portada de álbum ''Tangos para Piano'' por Pablo Estigarribia"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-der-inv-cc32a679b3', 'anacronismo_direccion_pasiva', 'ALTA', 'edge-buzon-juan-carlos-caceres-deriva_de-tango-negro-album', 'Juan Carlos Cáceres (1936) -[DERIVA_DE]-> Tango Negro (1991) | "compone y edita" | fuente: "Comentarios de Instagram en cuenta @zac.cello (recomendación de disco)"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-cf974533be', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-daga-de-alacahoyuk-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Daga de Alacahöyük (-2500) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "expresa el trabajo anatolio del hierro celeste"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-b0a8593644', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-colgante-de-umm-el-marra-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Colgante de Umm el-Marra (-2300) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "constituye variante mesopotámica del hierro meteorítico"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-57c0be9423', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-piezas-cultura-poltavka-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Piezas de la cultura Poltavka (-2200) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "implementa la técnica en los kurgán esteparios"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-ee5d7a842e', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-hachas-shang-gaocheng-liujiahe-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Hachas Shang de Gaocheng y Liujiahe (-1400) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "materializa la tecnología bimetálica en China"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-a6db34eb53', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-daga-de-tutankamon-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Daga de Tutankamón (-1325) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "ejemplifica el uso real del hierro meteórico en el Imperio Nuevo"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-828e55c658', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-piezas-de-ugarit-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Piezas de Ugarit (-1400) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "circula en el Levante como bien diplomático de élite"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-b90a5b8e2b', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-artefacto-sanxingdui-k7qw-tie-1-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Artefacto K7QW-TIE-1 de Sanxingdui (-1200) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "extiende la metalurgia meteorítica a Sichuan"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-ab1ad5c922', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-punta-de-flecha-de-morigen-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Punta de flecha de Mörigen (-900) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "conecta redes europeas con el meteorito estonio de Kaalijärv"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-4638db9f79', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-brazaletes-de-czestochowa-rakow-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Brazaletes de Częstochowa-Raków (-750) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "aplica el hierro meteórico en la cultura lusaciana"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-e42710bbdb', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-cuentas-de-la-cultura-hopewell-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Cuentas de la cultura Hopewell (-200) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "evidencia el uso norteamericano de láminas meteoríticas"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES ('qa-verbo-pas-11a0b02775', 'verbo_pasivo_mezclado_en_grafo', 'MEDIA', 'edge-buzon-herramientas-inuit-cape-york-deriva_de-hierro-meteorito-antiguedad', 'Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): Herramientas inuit del meteorito Cape York (1000) -[DERIVA_DE]-> Hierro meteorítico en la Antigüedad (-3200) | "perpetúa el forjado en frío del meteorito Cape York en el Ártico"', 0)
ON CONFLICT(id) DO UPDATE SET
  tipo_error = excluded.tipo_error,
  severidad = excluded.severidad,
  detalle_interno = excluded.detalle_interno,
  resuelto = excluded.resuelto;
