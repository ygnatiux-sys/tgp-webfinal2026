-- =============================================================================
-- MIGRATION: 0001_init_bento_graph.sql
-- Base de Datos: tgp-bento-graph (D1: aa01ee43-5c7a-4039-9c44-aa131e240b78)
-- Propósito: Red Conceptual Gráfica Bento Hubs TGP (Optimizada M:N + Dossiers)
-- Regla de Oro: Aislada e independiente de tgp-panlingua y tgp-vault-db
-- =============================================================================

-- 1. TABLA: bento_hubs (Hipernodos / Temáticas Mayores)
CREATE TABLE IF NOT EXISTS bento_hubs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    era TEXT,
    description TEXT,
    cover_image_url TEXT,
    parent_hub_id TEXT REFERENCES bento_hubs(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bento_hubs_parent ON bento_hubs(parent_hub_id);

-- 2. TABLA: bento_nodes (Entidades Atómicas: Autores, Obras, Conceptos, Acontecimientos)
-- Desacoplada de hub_id para permitir sinapsis multi-hub sin duplicar nodos
CREATE TABLE IF NOT EXISTS bento_nodes (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('autor', 'obra', 'concepto', 'acontecimiento')),
    google_kg_id TEXT,
    wikidata_qid TEXT,
    primary_image_url TEXT,
    images_array_json TEXT DEFAULT '[]', -- Array JSON con URLs de Wikimedia/R2 (<= 800px)
    summary TEXT,
    epoch TEXT,
    status TEXT NOT NULL DEFAULT 'grounded' CHECK (status IN ('grounded', 'auto_soma_pending')),
    metadata_json TEXT DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bento_nodes_type ON bento_nodes(type);
CREATE INDEX IF NOT EXISTS idx_bento_nodes_status ON bento_nodes(status);
CREATE INDEX IF NOT EXISTS idx_bento_nodes_wikidata ON bento_nodes(wikidata_qid);

-- 3. TABLA PUENTE: bento_hub_nodes (Relación M:N Nodos <-> Hubs)
-- Permite que un autor u obra (ej. Newton, Kircher) viva en varios Hubs sin duplicarse
CREATE TABLE IF NOT EXISTS bento_hub_nodes (
    hub_id TEXT NOT NULL REFERENCES bento_hubs(id) ON DELETE CASCADE,
    node_id TEXT NOT NULL REFERENCES bento_nodes(id) ON DELETE CASCADE,
    is_primary_hub INTEGER DEFAULT 1, -- 1 si es el Hub principal, 0 si es conector/puente secundario
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (hub_id, node_id)
);

CREATE INDEX IF NOT EXISTS idx_bento_hub_nodes_hub ON bento_hub_nodes(hub_id);
CREATE INDEX IF NOT EXISTS idx_bento_hub_nodes_node ON bento_hub_nodes(node_id);

-- 4. TABLA: bento_edges (Aristas Documentadas: Libros, Manuscritos, Refutaciones)
CREATE TABLE IF NOT EXISTS bento_edges (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES bento_nodes(id) ON DELETE CASCADE,
    target_id TEXT NOT NULL REFERENCES bento_nodes(id) ON DELETE CASCADE,
    relation_label TEXT NOT NULL, -- Ej: 'Escribió', 'Influyó a través de', 'Refutó en', 'Tradujo'
    book_or_source_title TEXT,    -- Título de la obra o documento probatorio
    edge_image_url TEXT,         -- Thumbnail optimizado del libro/manuscrito (<= 800px)
    edge_images_array_json TEXT DEFAULT '[]',
    evidence_note TEXT,          -- Cita o nota textual de evidencia histórica
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bento_edges_source ON bento_edges(source_id);
CREATE INDEX IF NOT EXISTS idx_bento_edges_target ON bento_edges(target_id);

-- 5. TABLA: bento_reports (Historial de Dossiers generados por Soma-Wiki-Light)
-- Guarda cada informe redactado para no re-gastar llamadas a IA ni perder la investigación
CREATE TABLE IF NOT EXISTS bento_reports (
    id TEXT PRIMARY KEY,
    hub_id TEXT REFERENCES bento_hubs(id) ON DELETE SET NULL,
    prompt TEXT NOT NULL,
    title TEXT,
    report_markdown TEXT NOT NULL,
    new_nodes_added_json TEXT DEFAULT '[]', -- Nodos auto-creados e integrados en este informe
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bento_reports_hub ON bento_reports(hub_id);
