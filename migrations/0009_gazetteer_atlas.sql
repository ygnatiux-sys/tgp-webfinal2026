-- migrations/0009_gazetteer_atlas.sql
-- TGP Data Lake V6: Extensión de Gazetteer Académico y Tabla de Control de Ingestas
-- Modo 100% aditivo: no altera datos ni triggers existentes de historical_entities ni entities_fts.

-- 1. Columnas adicionales para categorización fina, geohash y taxonomía lingüística/arqueológica
ALTER TABLE historical_entities ADD COLUMN category TEXT DEFAULT 'SITE';
ALTER TABLE historical_entities ADD COLUMN geohash TEXT DEFAULT '';
ALTER TABLE historical_entities ADD COLUMN wikidata_qid TEXT DEFAULT '';
ALTER TABLE historical_entities ADD COLUMN glottocode TEXT DEFAULT '';
ALTER TABLE historical_entities ADD COLUMN language_family TEXT DEFAULT '';
ALTER TABLE historical_entities ADD COLUMN country_code TEXT DEFAULT '';
ALTER TABLE historical_entities ADD COLUMN license TEXT DEFAULT 'Open Access';
ALTER TABLE historical_entities ADD COLUMN source_url TEXT DEFAULT '';

-- 2. Índices de alta velocidad para consultas geoespaciales y filtros de categorías
CREATE INDEX IF NOT EXISTS idx_hist_entities_category ON historical_entities (category);
CREATE INDEX IF NOT EXISTS idx_hist_entities_geohash ON historical_entities (geohash);
CREATE INDEX IF NOT EXISTS idx_hist_entities_wikidata ON historical_entities (wikidata_qid);
CREATE INDEX IF NOT EXISTS idx_hist_entities_glottocode ON historical_entities (glottocode);

-- 3. Tabla de control de ingestas, reanudación por cursores y límite de cuota D1 Free
CREATE TABLE IF NOT EXISTS ingest_runs (
  run_id TEXT PRIMARY KEY,
  phase TEXT NOT NULL,
  source_dataset TEXT NOT NULL,
  start_offset INTEGER DEFAULT 0,
  next_offset INTEGER DEFAULT 0,
  rows_processed INTEGER DEFAULT 0,
  status TEXT DEFAULT 'IN_PROGRESS',
  metrics_json TEXT DEFAULT '{}',
  started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  finished_at TIMESTAMP,
  error_msg TEXT
);

