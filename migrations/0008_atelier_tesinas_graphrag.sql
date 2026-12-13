-- ============================================================================
-- MIGRACIÓN 0008: Sistema "Atelier de Tesinas + GraphRAG Privado (D1/R2)"
-- Implementa las 4 tablas relacionales exactas para Cuadernos de Tesina (#ID),
-- Hilos de IA numerados (#ING-0001...), Corpus de Grounding Privado D1/R2 y
-- Capítulos Compilados con Gemini Pro, más la categoría semántica CRUCE_IA.
-- ============================================================================

-- 1. Tus líneas de inspiración / Libros o Tesinas independientes
CREATE TABLE IF NOT EXISTS thesis_notebooks (
    thesis_id TEXT PRIMARY KEY,          -- ej: 'tesis-01-civilizacion-madre'
    title TEXT NOT NULL,                 -- ej: 'Hacia la Civilización Madre (1462-1882)'
    core_hypothesis TEXT,                -- Premisa central que evoluciona
    status TEXT DEFAULT 'ACTIVE',        -- ACTIVE, STANDBY, COMPILED
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Cada hilo de Claude/GPT/Gemini con su #ID consecutivo único
CREATE TABLE IF NOT EXISTS ingestion_threads (
    ing_id INTEGER PRIMARY KEY AUTOINCREMENT, -- Genera el #1, #2, #3 consecutivo
    thesis_id TEXT NOT NULL,                  -- A qué Cuaderno de Tesina alimenta (puede moverse a otra tesis)
    source_ai TEXT,                           -- 'CLAUDE', 'GEMINI', 'CHATGPT'
    r2_raw_backup_key TEXT,                   -- Ruta en R2 con el texto crudo intacto
    stage_title TEXT,                         -- Título del tramo ingerido
    pulpa_markdown TEXT,                      -- Desarrollo conceptual limpio con tags [[node_id]]
    extracted_quotes_json TEXT,               -- Citas, obras, ediciones y páginas mencionadas
    verification_alerts_json TEXT,            -- Datos "de memoria" que requieren cruce con D1/R2
    linked_nodes_json TEXT,                   -- Array de IDs de nodos creados/tocados en este hilo
    sort_order INTEGER DEFAULT 0,             -- Orden editable dentro del cuaderno
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (thesis_id) REFERENCES thesis_notebooks(thesis_id)
);

-- 3. El Puente de Grounding Privado (Cruza tus nodos con tu descarga de Wiki/Libros en D1/R2)
CREATE TABLE IF NOT EXISTS node_grounding_corpus (
    grounding_id TEXT PRIMARY KEY,
    node_id TEXT NOT NULL,               -- ej: 'node-immanuel-velikovsky' o 'node-jean-sylvain-bailly'
    source_type TEXT,                    -- 'WIKI_DUMP_D1', 'R2_BOOK_PDF', 'PRIMARY_SOURCE'
    r2_bucket_path TEXT,                 -- Ruta al archivo en tu R2
    verified_excerpt TEXT,               -- Fragmento real o datos biográficos/bibliográficos duros
    bibliographic_ref TEXT               -- Cita canónica (Autor, Obra, Ciudad, Año)
);

CREATE INDEX IF NOT EXISTS idx_grounding_node_id ON node_grounding_corpus(node_id);

-- 4. Los Capítulos compilados con Gemini Pro (Listos para Scriptorium / Ebook)
CREATE TABLE IF NOT EXISTS thesis_compiled_chapters (
    chapter_id TEXT PRIMARY KEY,
    thesis_id TEXT NOT NULL,
    chapter_number INTEGER,
    title TEXT,
    source_ing_ids_json TEXT,            -- Qué hilos #ID se usaron (ej: [1, 2])
    compiled_prose_markdown TEXT,        -- Texto final redactado por Gemini Pro con aparato crítico
    footnotes_json TEXT,                 -- Notas al pie verificadas contra node_grounding_corpus
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

