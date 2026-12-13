-- =============================================================================
-- MIGRATION: 0002_bento_genealogy.sql
-- Base de Datos: tgp-bento-graph (D1: aa01ee43-5c7a-4039-9c44-aa131e240b78)
-- Propósito: Evolución Genealógica (MyHeritage style) y Cronología por Décadas
-- Regla de Oro: Totalmente aditiva, NO destruye ni altera datos existentes
-- =============================================================================

-- 1. NODOS: Columnas temporales estructuradas para timeline y árbol de linaje
ALTER TABLE bento_nodes ADD COLUMN year_start INTEGER;
ALTER TABLE bento_nodes ADD COLUMN year_end INTEGER;
ALTER TABLE bento_nodes ADD COLUMN decade TEXT;
ALTER TABLE bento_nodes ADD COLUMN region TEXT;

-- 2. ARISTAS: Tipificación genealógica para conectar maestros, discípulos y obras
ALTER TABLE bento_edges ADD COLUMN relation_type TEXT DEFAULT 'influencia';

-- 3. PUENTE HUB-NODOS: Nivel generacional para árboles genealógicos
ALTER TABLE bento_hub_nodes ADD COLUMN generation INTEGER DEFAULT 1;

