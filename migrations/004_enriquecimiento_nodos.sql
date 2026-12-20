-- ============================================================================
-- MIGRACIÓN 004 (ADITIVA, CERO PÉRDIDA DE DATOS): Perfil enriquecido bajo demanda
-- Reutiliza `wikidata_qid` (UNIQUE) y `subtipo_entidad` ya existentes en bento_nodes.
-- ============================================================================

ALTER TABLE bento_nodes ADD COLUMN enriched_data TEXT;
ALTER TABLE bento_nodes ADD COLUMN enriched_at TEXT;

CREATE INDEX IF NOT EXISTS idx_bento_nodes_enriched_at ON bento_nodes(enriched_at);
