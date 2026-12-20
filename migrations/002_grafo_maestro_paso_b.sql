-- ============================================================================
-- PASO B (POST-BACKFILL): Limpieza de índice duplicado + UNIQUE INDEX estándar
-- Compatibles directo con ON CONFLICT(wikidata_qid) y ON CONFLICT(slug) en Colab
-- ============================================================================

DROP INDEX IF EXISTS idx_bento_nodes_wikidata;

CREATE UNIQUE INDEX IF NOT EXISTS idx_entidades_slug
  ON bento_nodes(slug);

CREATE UNIQUE INDEX IF NOT EXISTS idx_entidades_wikidata
  ON bento_nodes(wikidata_qid);

CREATE UNIQUE INDEX IF NOT EXISTS idx_vinculos_dedup
  ON bento_edges(source_id, relation_type, COALESCE(sub_arista, ''), target_id, nivel_certeza);
