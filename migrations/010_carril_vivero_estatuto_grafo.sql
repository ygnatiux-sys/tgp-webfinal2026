-- migrations/010_carril_vivero_estatuto_grafo.sql
-- Carril Vivero: aísla futuras semillas de chats 2024-2026 ('semilla_chat')
-- sin contaminar el grafo canónico ('canonico'), atlas/, /entidad/* ni betweenness.
-- 100 % aditiva, no destructiva, compatible con triggers 6x12 y fuente obligatoria.

ALTER TABLE bento_nodes ADD COLUMN estatuto_grafo TEXT NOT NULL DEFAULT 'canonico';
ALTER TABLE bento_edges ADD COLUMN estatuto_grafo TEXT NOT NULL DEFAULT 'canonico';

CREATE INDEX IF NOT EXISTS idx_bento_nodes_estatuto_grafo ON bento_nodes(estatuto_grafo);
CREATE INDEX IF NOT EXISTS idx_bento_edges_estatuto_grafo ON bento_edges(estatuto_grafo);
