-- migrations/007_evergreen_entidades_alexa.sql
-- Fase 1: Índice Evergreen de Entidades (GEO/SEO + Audio MP3 + Alexa Flash Briefing)
-- Migración 100 % aditiva y no destructiva sobre bento_nodes y bento_puzzles_registry.

-- 1. Nuevas columnas en bento_nodes (Entidades / Nodos)
ALTER TABLE bento_nodes ADD COLUMN alexa_script TEXT;
ALTER TABLE bento_nodes ADD COLUMN audio_r2_key TEXT;
ALTER TABLE bento_nodes ADD COLUMN audio_duration_sec INTEGER;
ALTER TABLE bento_nodes ADD COLUMN audio_status TEXT DEFAULT 'pending';
ALTER TABLE bento_nodes ADD COLUMN wikidata_url TEXT;
ALTER TABLE bento_nodes ADD COLUMN is_notable INTEGER DEFAULT 0;
ALTER TABLE bento_nodes ADD COLUMN last_featured_at TEXT;

-- 2. Nuevas columnas editoriales en bento_puzzles_registry (Portada / Show)
ALTER TABLE bento_puzzles_registry ADD COLUMN prologo_markdown TEXT;
ALTER TABLE bento_puzzles_registry ADD COLUMN glosario_json TEXT;
ALTER TABLE bento_puzzles_registry ADD COLUMN hero_r2_key TEXT;
ALTER TABLE bento_puzzles_registry ADD COLUMN vista_sugerida TEXT DEFAULT 'mapa_mental';

-- 3. Índices de rendimiento para consultas públicas (/entidad/:slug y /api/alexa/flash-briefing.json)
CREATE INDEX IF NOT EXISTS idx_bento_nodes_slug ON bento_nodes(slug);
CREATE INDEX IF NOT EXISTS idx_bento_nodes_audio_status ON bento_nodes(audio_status);
