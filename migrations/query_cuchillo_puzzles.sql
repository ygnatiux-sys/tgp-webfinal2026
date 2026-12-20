-- ============================================================================
-- CONSULTA SQL "CUCHILLO" (SOLO LECTURA) — /puzzles/[tema] y /api/v1/puzzles/[tema]
-- Usa JOIN indexado sobre bento_edge_puzzles (0 full-table scans, 0 json_each)
-- Filtra doble Aduana: e.estado_revision = 'aprobado' + nodos s/t status = 'grounded'
-- Parámetros: ?1 = puzzle_slug (ej. 'tango'), ?2 = incluir_alternativas (0 o 1)
-- ============================================================================

WITH aristas_puzzle AS (
  SELECT
    e.id,
    e.source_id,
    e.target_id,
    e.layer,
    e.relation_type AS conector_maestro,
    e.sub_arista,
    CASE e.sub_arista
      WHEN 'pertenece_a'               THEN 'Integró / Perteneció a'
      WHEN 'marco_espacio_tiempo'      THEN 'Ocurrió / Situado en'
      WHEN 'autoria_o_fuente'          THEN 'Creado / Escrito por'
      WHEN 'genealogia_o_influencia'   THEN 'Deriva de / Influido por'
      WHEN 'refuta_o_corrige'          THEN 'Refuta o corrige a'
      WHEN 'rompe_o_polemiza'          THEN 'Rompió / Polemizó con'
      WHEN 'metamorfosis_soporte'      THEN 'Se transformó en'
      WHEN 'reemplaza_o_retoma'        THEN 'Reemplazó / Retomó'
      WHEN 'paralelo_mitico_simbolico' THEN 'Paralelo simbólico con'
      WHEN 'tecnica_convergente'       THEN 'Técnica convergente con'
      WHEN 'simboliza'                 THEN 'Simboliza'
      WHEN 'sintoma_de'                THEN 'Síntoma histórico de'
      ELSE e.relation_label
    END AS verbo_llano,
    e.relation_label,
    e.matiz_tecnico,
    e.nivel_certeza,
    e.anio_inicio,
    e.anio_fin,
    COALESCE(NULLIF(TRIM(e.book_or_source_title), ''), e.evidence_book) AS fuente,
    e.evidence_note AS nota_breve
  FROM bento_edge_puzzles ep
  JOIN bento_edges e ON e.id = ep.edge_id
  JOIN bento_nodes ns ON ns.id = e.source_id
  JOIN bento_nodes nt ON nt.id = e.target_id
  WHERE ep.puzzle_slug = ?1
    AND e.estado_revision = 'aprobado'
    AND ns.status = 'grounded'
    AND nt.status = 'grounded'
    AND (?2 = 1 OR e.nivel_certeza IN ('verificado', 'interpretacion'))
)
SELECT * FROM aristas_puzzle;
