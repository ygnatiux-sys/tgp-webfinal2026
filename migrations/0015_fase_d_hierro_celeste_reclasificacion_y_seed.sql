-- =============================================================================
-- MIGRATION / SEED IDEMPOTENTE: migrations/0015_fase_d_hierro_celeste_reclasificacion_y_seed.sql
-- Propósito (Fase D):
--   1) Reclasificar las 12 aristas de Hierro celeste de `genealogia_o_influencia`
--      a `autoria_o_fuente` (fuente material compartida: hierro meteorítico) sin tocar el trigger 6x12.
--   2) Graduar los pesos reales (5.0 peer-reviewed Ni/Co · 4.0 registro arqueológico clásico · 3.0 corpus regional)
--      para que el filtro de Fuerza mínima en Filtros ▼ funcione con señal real.
--   3) Registrar la corrección QA en `grafo_qa_hallazgos`.
--   4) Cargar Semilla #2 (`hierro-celeste-metalurgia-meteoritica`) en `grafo_escenas_informes`
--      + 5 citas verificadas en `grafo_notas_rag_ancladas`.
-- =============================================================================

-- 1) Reclasificación de sub_arista (12 aristas -> autoria_o_fuente)
UPDATE bento_edges
SET sub_arista = 'autoria_o_fuente'
WHERE target_id = 'node-buzon-hierro-meteorito-antiguedad'
  AND relation_type = 'DERIVA_DE';

-- 2) Graduación real de pesos según nivel de prueba arqueometalúrgica
UPDATE bento_edges
SET weight = 5.0
WHERE id IN (
  'edge-buzon-cuentas-de-gerzeh-deriva_de-hierro-meteorito-antiguedad',
  'edge-buzon-daga-de-tutankamon-deriva_de-hierro-meteorito-antiguedad',
  'edge-buzon-colgante-de-umm-el-marra-deriva_de-hierro-meteorito-antiguedad',
  'edge-buzon-punta-de-flecha-de-morigen-deriva_de-hierro-meteorito-antiguedad',
  'edge-buzon-artefacto-sanxingdui-k7qw-tie-1-deriva_de-hierro-meteorito-antiguedad'
);

UPDATE bento_edges
SET weight = 4.0
WHERE id IN (
  'edge-buzon-daga-de-alacahoyuk-deriva_de-hierro-meteorito-antiguedad',
  'edge-buzon-hachas-shang-gaocheng-liujiahe-deriva_de-hierro-meteorito-antiguedad',
  'edge-buzon-piezas-de-ugarit-deriva_de-hierro-meteorito-antiguedad',
  'edge-buzon-herramientas-inuit-cape-york-deriva_de-hierro-meteorito-antiguedad'
);

UPDATE bento_edges
SET weight = 3.0
WHERE id IN (
  'edge-buzon-piezas-cultura-poltavka-deriva_de-hierro-meteorito-antiguedad',
  'edge-buzon-brazaletes-de-czestochowa-rakow-deriva_de-hierro-meteorito-antiguedad',
  'edge-buzon-cuentas-de-la-cultura-hopewell-deriva_de-hierro-meteorito-antiguedad'
);

-- 3) Registro QA de la reclasificación
INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)
VALUES (
  'qa-fase-d-hierro-celeste-subarista',
  'reclasificacion_fuente_material',
  'MEDIA',
  'hierro-celeste-metalurgia-meteoritica',
  '[RESUELTO Fase D] Las 12 aristas hacia node-buzon-hierro-meteorito-antiguedad pasaron de genealogia_o_influencia a autoria_o_fuente (fuente material compartida) y pesos graduados 5.0 / 4.0 / 3.0 según evidencia arqueometalúrgica.',
  1
)
ON CONFLICT(id) DO UPDATE SET
  detalle_interno = excluded.detalle_interno,
  resuelto = 1;

-- 4) Semilla #2 en grafo_escenas_informes: Hierro celeste
INSERT OR REPLACE INTO grafo_escenas_informes (
  clave_canonica, sala_id, capa, relacion_tipo, titulo,
  rango_anios_obras, rango_anios_biograficos, escala_temporal,
  clasificacion_009_json, nodos_ordenados_json, escena_resumen, informe_json,
  hash_fuentes, modelo_generador, estado
) VALUES (
  'hierro-celeste-metalurgia-meteoritica|analitica|DERIVA_DE|node-buzon-hierro-meteorito-antiguedad',
  'hierro-celeste-metalurgia-meteoritica',
  'analitica',
  'DERIVA_DE',
  'Hierro celeste: metalurgia meteorítica antes del horno (3200 a. C. – 1000 d. C.)',
  '3200 a. C. – 1000 d. C.',
  NULL,
  'Predinástico egipcio a cultura Thule',
  '{"dominio":"arqueometalurgia","capa_editorial":"analitica","estatuto_epistemico":"evidencia_material_y_espectrometria","soporte_evidencia":"articulos_peer_reviewed_ni_co","maestro":"DERIVA_DE","sub_arista":"autoria_o_fuente"}',
  '[{"nodo_id":"node-buzon-cuentas-de-gerzeh","nombre":"Cuentas de Gerzeh","anio_obra_ancla":-3200,"obra_ancla":"Cuentas tubulares predinásticas (Egipto)"},{"nodo_id":"node-buzon-colgante-de-umm-el-marra","nombre":"Colgante de Umm el-Marra","anio_obra_ancla":-2300,"obra_ancla":"Bronce Antiguo (Siria)"},{"nodo_id":"node-buzon-daga-de-tutankamon","nombre":"Daga de Tutankamón","anio_obra_ancla":-1325,"obra_ancla":"Hoja meteorítica ~10,8 % Ni (Egipto)"},{"nodo_id":"node-buzon-artefacto-sanxingdui-k7qw-tie-1","nombre":"Artefacto K7QW-TIE-1 de Sanxingdui","anio_obra_ancla":-1200,"obra_ancla":"Pozo sacrificial K7 (China)"},{"nodo_id":"node-buzon-punta-de-flecha-de-morigen","nombre":"Punta de flecha de Mörigen","anio_obra_ancla":-900,"obra_ancla":"Bronce Final (Suiza)"}]',
  'Antes de dominar la fundición en altos hornos, sociedades sin contacto directo —del Egipto predinástico y la Siria del Bronce a China Shang, Suiza, Polonia y Groenlandia— trabajaron hierro de origen meteorítico (rico en níquel y cobalto) mediante martillado en frío y forja selectiva. El vínculo es de fuente material compartida, no de herencia cultural lineal.',
  '{"tesis":"La presencia de objetos de hierro antes de la Edad del Hierro en regiones desconectadas no responde a una civilización madre ni a difusión directa, sino al aprovechamiento convergente de meteoritos metálicos (hierro-níquel) trabajados como piedra o metal raro.","secuencia_comentada":[{"nodo_id":"node-buzon-cuentas-de-gerzeh","hito":"c. 3200 a. C. · Cuentas de Gerzeh (Egipto)","funcion":"Demuestran lámina de hierro meteorítico martillada en frío y enrollada en cuentas tubulares dos milenios antes de la siderurgia egipcia."},{"nodo_id":"node-buzon-colgante-de-umm-el-marra","hito":"c. 2300 a. C. · Colgante de Umm el-Marra (Siria)","funcion":"Confirmado por espectrometría (Jambon, 2017) como hierro extraterrestre en contexto funerario del Bronce Antiguo."},{"nodo_id":"node-buzon-daga-de-tutankamon","hito":"c. 1325 a. C. · Daga de Tutankamón (Egipto)","funcion":"Análisis pXRF no destructivo (Comelli et al., 2016) confirma ~10,8 % de níquel y 0,58 % de cobalto, firma inequívoca de meteorito."},{"nodo_id":"node-buzon-artefacto-sanxingdui-k7qw-tie-1","hito":"c. 1200 a. C. · Artefacto K7QW-TIE-1 de Sanxingdui (China)","funcion":"Extiende el registro de hierro meteorítico ritual al suroeste de China (Sichuan), fuera del eje mediterráneo."},{"nodo_id":"node-buzon-punta-de-flecha-de-morigen","hito":"c. 900 a. C. · Punta de flecha de Mörigen (Suiza)","funcion":"Asociada por Hofmann et al. (2023) a un meteorito europeo (posiblemente Kaalijarv), documentando comercio a larga distancia de metal celeste en el Bronce Final."}],"limite_de_prueba":"Compartir materia prima (hierro meteorítico) NO implica contacto histórico, ruta comercial común ni herencia técnica entre Egipto predinástico, China Shang, Polonia, la cultura Hopewell y los inuit de Groenlandia. Solo prueba convergencia tecnológica frente a un recurso escaso."}',
  'seed-hierro-celeste-v1',
  'manual_verificado_v1',
  'publicado'
);

-- 5) 5 citas verificadas en grafo_notas_rag_ancladas
INSERT OR REPLACE INTO grafo_notas_rag_ancladas (
  id, clave_canonica, nodo_id, orden, autor, obra, anio,
  editorial_o_contexto, cita_o_sintesis, tipo_nota,
  turso_libro_id, turso_fragmento_id, estado_verificacion
) VALUES
  ('rag-hierro-rehren-2013', 'hierro-celeste-metalurgia-meteoritica|analitica|DERIVA_DE|node-buzon-hierro-meteorito-antiguedad', 'node-buzon-cuentas-de-gerzeh', 1, 'Thilo Rehren et al.', '5,000 years old Egyptian iron beads made from hammered meteoritic iron', 2013, 'Journal of Archaeological Science, 40(12), pp. 4785–4792', 'Confirma mediante análisis no invasivos que las cuentas de Gerzeh fueron fabricadas martillando hierro meteorítico en láminas delgadas.', 'fuente_primaria', NULL, NULL, 'verificado_peer_reviewed'),
  ('rag-hierro-comelli-2016', 'hierro-celeste-metalurgia-meteoritica|analitica|DERIVA_DE|node-buzon-hierro-meteorito-antiguedad', 'node-buzon-daga-de-tutankamon', 2, 'Daniela Comelli et al.', 'The meteoritic origin of Tutankhamun''s iron dagger blade', 2016, 'Meteoritics & Planetary Science, 51(7), pp. 1301–1309', 'Espectrometría pXRF confirma 10,8 % de níquel y 0,58 % de cobalto en la hoja de la daga de Tutankamón, compatible con meteorito metálico.', 'fuente_primaria', NULL, NULL, 'verificado_peer_reviewed'),
  ('rag-hierro-jambon-2017', 'hierro-celeste-metalurgia-meteoritica|analitica|DERIVA_DE|node-buzon-hierro-meteorito-antiguedad', 'node-buzon-colgante-de-umm-el-marra', 3, 'Albert Jambon', 'Bronze Age iron: Meteoritic or not? A chemical strategy', 2017, 'Journal of Archaeological Science, 88, pp. 47–53', 'Demuestra que la mayoría de los objetos de hierro de la Edad del Bronce analizados (incluyendo Umm el-Marra y Alacahöyük) proceden de meteoritos.', 'fuente_primaria', NULL, NULL, 'verificado_peer_reviewed'),
  ('rag-hierro-hofmann-2023', 'hierro-celeste-metalurgia-meteoritica|analitica|DERIVA_DE|node-buzon-hierro-meteorito-antiguedad', 'node-buzon-punta-de-flecha-de-morigen', 4, 'Beda A. Hofmann et al.', 'An arrowhead made of meteoritic iron from the late Bronze Age settlement of Mörigen, Switzerland', 2023, 'Journal of Archaeological Science, 157, 105827', 'Identifica aluminio-26 y composición Ni-Ge compatible con meteorito IAB en una punta de flecha lacustre suiza del Bronce Final.', 'fuente_primaria', NULL, NULL, 'verificado_peer_reviewed'),
  ('rag-hierro-li-2026', 'hierro-celeste-metalurgia-meteoritica|analitica|DERIVA_DE|node-buzon-hierro-meteorito-antiguedad', 'node-buzon-artefacto-sanxingdui-k7qw-tie-1', 5, 'Li Haichao et al.', 'Estudio del artefacto K7QW-TIE-1 de Sanxingdui', 2026, 'Archaeological Research in Asia (2026)', 'Documenta la presencia de hierro meteorítico en el pozo sacrificial K7 de Sanxingdui (Sichuan, c. 1200 a. C.).', 'fuente_primaria', NULL, NULL, 'verificado_peer_reviewed');
