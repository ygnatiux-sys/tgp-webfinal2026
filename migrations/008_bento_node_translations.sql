-- migrations/008_bento_node_translations.sql
-- Base multilingüe 100 % aditiva (cero modificaciones sobre bento_nodes).
-- Permite traducir fichas y audios evergreen por idioma ISO corto ('en', 'pt', 'ro', 'de', etc.).

CREATE TABLE IF NOT EXISTS bento_node_translations (
  node_id TEXT NOT NULL REFERENCES bento_nodes(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  title TEXT,
  summary TEXT,
  alexa_script TEXT,
  audio_r2_key TEXT,
  audio_duration_sec INTEGER,
  audio_status TEXT NOT NULL DEFAULT 'pending' CHECK (audio_status IN ('pending', 'script_ready', 'ready')),
  last_featured_at TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (node_id, lang)
);

CREATE INDEX IF NOT EXISTS idx_node_translations_lang_status
  ON bento_node_translations(lang, audio_status);
