-- =============================================================================
-- MIGRATION / SEED IDEMPOTENTE: migrations/0012_fix_30_anomalias_alta_qa.sql
-- Base de Datos: tgp-bento-graph (D1: aa01ee43-5c7a-4039-9c44-aa131e240b78)
-- Propósito:
--   1) Corregir los 2 anacronismos reales (Cobá <-> Chichén Itzá y Dáshkova -> Memorias)
--   2) Cargar el 3.er dossier erudito (dashkova-memorias-princesa-rusa) en grafo_relacion_dossiers
--   3) Calibrar sub_arista (autoria_o_fuente vs genealogia_o_influencia) en las 28 aristas
--      que ya apuntan en dirección progresiva correcta (origen anterior -> destino posterior)
--   4) Marcar las 30 anomalías ALTA como resuelto = 1 en grafo_qa_hallazgos
-- Respeta el trigger 6x12 (trg_bento_edges_validate_6x12_upd) sin cambios destructivos.
-- =============================================================================

-- 1) ANACRONISMO REAL #1: Chichén Itzá (900–1050) desplaza el control de Cobá sobre Sacbé 1
UPDATE bento_edges
SET source_id = 'node-geo-chich-n-itz--1y31',
    target_id = 'node-geo-cob--2i46',
    relation_type = 'DESMONTA_A',
    sub_arista = 'rompe_o_polemiza',
    relation_label = 'Desplaza el control de Cobá sobre el corredor comercial oriental (Sacbé 1 Cobá–Yaxuná de 100 km)'
WHERE id = 'edge-geo-mvupn36c-5';

-- 2) ANACRONISMO REAL #2: Princesa Ekaterina Dáshkova (1743–1810) -> Memorias de una princesa rusa (1890)
UPDATE bento_edges
SET source_id = 'node-colab-ekaterina-dashkova',
    target_id = 'node-colab-memorias-de-una-princesa-rusa',
    relation_type = 'RESUENA_CON',
    sub_arista = 'paralelo_mitico_simbolico',
    relation_label = 'Testimonio histórico auténtico (1840) cuyo contraste documental expone el carácter apócrifo de la ficción victoriana de 1890'
WHERE id = 'edge-erotica-oriente-occidente-node-colab-ekaterina-dashkova-refuta-o-corrige-node-colab-memoria';

-- 3) Dossier erudito con nota crítica para Dáshkova -> Memorias de una princesa rusa
INSERT INTO grafo_relacion_dossiers (
  id, relacion_id, slug, etiqueta_codigo, etiqueta_humana,
  fecha_origen, fecha_destino, delta_anios, etiqueta_temporal,
  matiz_editorial, titulo_cruce, resumen_nivel1, brief_nivel2,
  tiene_nota_critica, titulo_nota_critica, nota_critica, fuentes_verificadas,
  destacado, url_articulo, estado, version_prompt, hash_fuente,
  creado_por, modelo_ia, revisado_por, notas_qa
) VALUES (
  'dossier-dashkova-memorias-princesa-rusa',
  'edge-erotica-oriente-occidente-node-colab-ekaterina-dashkova-refuta-o-corrige-node-colab-memoria',
  'dashkova-memorias-princesa-rusa',
  'CONTRASTE_DOCUMENTAL',
  'Contraste documental (auténtico vs. apócrifo)',
  1840, 1890, 50, '1840 → 1890 · +50 años',
  '«Contraste histórico contra ficción clandestina»',
  'Memorias de la princesa Dáshkova (1840) → Memorias de una princesa rusa (1890)',
  'Ekaterina Dáshkova murió en 1810 y no pudo refutar la novela de 1890: sus memorias auténticas (1840) sirven como contraste documental que evidencia el apócrifo victoriano.',
  'La princesa Ekaterina Románovna Dáshkova (1743–1810), estrecha colaboradora de Catalina II la Grande y primera mujer en presidir la Academia Imperial de Ciencias de Rusia, redactó unas memorias históricas reales publicadas póstumamente en Londres en 1840 (*Memoirs of the Princess Daschkaw, Lady of Honour to Catherine II*). Cincuenta años más tarde, hacia 1890, circuló en el mercado clandestino victoriano (ligado a Harry Sidney Nichols y Leonard Smithers) la novela libertina anónima *Memoirs of a Russian Princess, Gleaned from Her Secret Diary*, ambientada bajo Pablo I y atribuida al seudónimo orientalista Katoumbah Pasha. Dado que Dáshkova falleció ochenta años antes de la aparición de esa ficción erótica, jamás la refutó ni polemizó con ella: el cruce funciona en el grafo como contraste documental entre un testimonio memorialístico auténtico de la corte imperial y el artificio literario apócrifo que imitaba el género de los diarios secretos de la nobleza zarista.',
  1,
  'Corrección erudita: anacronismo de refutación (80 años)',
  'No puede rotularse este vínculo como “Dáshkova desmonta a Memorias de una princesa rusa”: Dáshkova murió en 1810 y sus memorias póstumas aparecieron en 1840, mientras el apócrifo libertino salió en Londres hacia 1890. El valor del vínculo es comparativo y documental (contraste entre fuente memorialística real y ficción clandestina victoriana).',
  '[{"autor":"Ekaterina Románovna Dáshkova","titulo":"Memoirs of the Princess Daschkaw, Lady of Honour to Catherine II","publicacion":"Londres: Henry Colburn (ed. W. Bradford)","anio":"1840","detalle":"Fuente primaria póstuma."},{"autor":"Peter Mendes","titulo":"Clandestine Erotic Fiction in English, 1800–1930","publicacion":"Aldershot: Scolar Press","anio":"1993","detalle":"Repertorio bibliográfico del circuito clandestino victoriano (curiosa)."}]',
  1, NULL, 'en_revision', 'manual_verificado_v1', 'dashkova-1840-1890-v1',
  'humano_editorial', NULL, 'pendiente_xavier',
  'Corregido desde DESMONTA_A -> RESUENA_CON (paralelo_mitico_simbolico) en barrido QA ALTA.'
)
ON CONFLICT(slug) DO UPDATE SET
  etiqueta_codigo = excluded.etiqueta_codigo,
  etiqueta_humana = excluded.etiqueta_humana,
  resumen_nivel1 = excluded.resumen_nivel1,
  brief_nivel2 = excluded.brief_nivel2,
  nota_critica = excluded.nota_critica,
  fuentes_verificadas = excluded.fuentes_verificadas,
  updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now');

INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)
VALUES ('relacion_dossier', 'dossier-dashkova-memorias-princesa-rusa', 'correccion_academica_2026_12', 'Corregido anacronismo de 80 años en Dáshkova');
INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)
VALUES ('relacion_dossier', 'dossier-dashkova-memorias-princesa-rusa', 'pendiente_revision_humana', 'revisado_por = pendiente_xavier');

-- 4) CALIBRACIÓN DE sub_arista EN LAS 6 ARISTAS AUTOR -> OBRA (autoria_o_fuente)
UPDATE bento_edges
SET sub_arista = 'autoria_o_fuente'
WHERE relation_type = 'DERIVA_DE'
  AND id IN (
    'edge-erotica-luis-garcia-berlanga-la-sonrisa-vertical',
    'edge-erotica-beatriz-de-moura-la-sonrisa-vertical',
    'edge-buzon-roberto-grela-deriva_de-con-roberto-grela-album',
    'edge-buzon-leopoldo-federico-deriva_de-con-roberto-grela-album',
    'edge-buzon-pablo-estigarribia-deriva_de-tangos-para-piano-album',
    'edge-buzon-juan-carlos-caceres-deriva_de-tango-negro-album'
  );

-- 5) CALIBRACIÓN DE sub_arista EN LAS 22 ARISTAS DE INFLUENCIA PROGRESIVA (genealogia_o_influencia)
UPDATE bento_edges
SET sub_arista = 'genealogia_o_influencia'
WHERE relation_type = 'DERIVA_DE'
  AND id IN (
    'edge-b6-01-charles-berl-david-hatche',
    'edge-b6-02-erich-von-da-david-hatche',
    'edge-b6-04-flinders-pet-christopher-',
    'edge-b6-05-flinders-pet-ben-van-kerk',
    'edge-b6-06-charles-fran-robert-bauva',
    'edge-b6-07-ignatius-don-graham-hanco',
    'edge-b6-08-jean-sylvain-graham-hanco',
    'edge-b6-10-immanuel-vel-robert-m-sch',
    'edge-b6-14-robert-bauva-andrew-colli',
    'edge-b6-15-graham-hanco-andrew-colli',
    'edge-b6-16-godfrey-higg-freddy-silva',
    'edge-b6-17-helena-blava-freddy-silva',
    'edge-b6-19-erich-von-da-mauro-biglin',
    'edge-b6-20-antoine-cour-richard-cass',
    'edge-b6-21-godfrey-higg-richard-cass',
    'edge-b6-22-helena-blava-richard-cass',
    'edge-b6-24-erich-von-da-michael-tell',
    'edge-b6-25-zecharia-sit-michael-tell',
    'edge-b6-26-michael-crem-michael-tell',
    'edge-b6-34-immanuel-vel-randall-carl',
    'edge-erotica-catalina-ii-de-rusia-pablo-i-de-rusia',
    'edge-erotica-hishikawa-moronobu-ihara-saikaku'
  );

-- 6) MARCAR LOS 30 HALLAZGOS ALTA COMO RESUELTOS EN grafo_qa_hallazgos
UPDATE grafo_qa_hallazgos
SET resuelto = 1,
    detalle_interno = '[RESUELTO 2026-12] ' || detalle_interno
WHERE severidad = 'ALTA' AND resuelto = 0;

-- También marcar el hallazgo BAJA asociado a Cobá-Chichén Itzá (ya invertido y aclarado)
UPDATE grafo_qa_hallazgos
SET resuelto = 1,
    detalle_interno = '[RESUELTO 2026-12] ' || detalle_interno
WHERE entidad_o_relacion_id = 'edge-geo-mvupn36c-5' AND resuelto = 0;
