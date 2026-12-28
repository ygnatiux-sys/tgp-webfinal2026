-- =============================================================================
-- MIGRATION: 0013_grafo_escenas_informes_y_macro_salas.sql
-- Base de Datos: tgp-bento-graph (misma D1 para permitir JOINs de cola QA y hash)
-- Propósito: Fase B — Espacio estructurado y aditivo para respuestas curadas de Gemini:
--   1) grafo_macro_salas + grafo_salas_config (agrupación en el selector superior)
--   2) grafo_nodo_fechas (doble fecha: anio_nacimiento vs. anio_obra_ancla sin tocar bento_nodes)
--   3) grafo_escenas_informes (escena + informe estructurado JSON/Markdown, cero HTML)
--   4) grafo_notas_rag_ancladas (citas pre-ancladas en D1, cero llamadas automáticas a Turso)
-- Regla estricta: NO altera destructivamente bento_nodes ni bento_edges ni el trigger 6x12.
-- =============================================================================

CREATE TABLE IF NOT EXISTS grafo_macro_salas (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    titulo TEXT NOT NULL,
    descripcion TEXT,
    orden INTEGER NOT NULL DEFAULT 0,
    activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1))
);

CREATE TABLE IF NOT EXISTS grafo_salas_config (
    sala_id TEXT PRIMARY KEY,
    macro_sala_id TEXT NOT NULL REFERENCES grafo_macro_salas(id) ON DELETE CASCADE,
    titulo_corto TEXT,
    orden INTEGER NOT NULL DEFAULT 0,
    destacada INTEGER NOT NULL DEFAULT 0 CHECK (destacada IN (0, 1)),
    estado TEXT NOT NULL DEFAULT 'publicada'
);

CREATE INDEX IF NOT EXISTS idx_gsc_macro ON grafo_salas_config(macro_sala_id, orden);

CREATE TABLE IF NOT EXISTS grafo_nodo_fechas (
    nodo_id TEXT PRIMARY KEY,
    anio_nacimiento INTEGER,
    anio_muerte INTEGER,
    anio_obra_ancla INTEGER,
    obra_ancla TEXT,
    editorial TEXT,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS grafo_escenas_informes (
    clave_canonica TEXT PRIMARY KEY,
    sala_id TEXT NOT NULL,
    capa TEXT NOT NULL CHECK (capa IN ('analitica', 'analogica', 'mixta')),
    relacion_tipo TEXT NOT NULL,
    titulo TEXT NOT NULL,
    rango_anios_obras TEXT,
    rango_anios_biograficos TEXT,
    escala_temporal TEXT,
    clasificacion_009_json TEXT,
    nodos_ordenados_json TEXT NOT NULL,
    escena_resumen TEXT NOT NULL,
    informe_json TEXT NOT NULL,
    hash_fuentes TEXT NOT NULL,
    modelo_generador TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'en_revision', 'publicado', 'obsoleto')),
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_gei_sala_capa ON grafo_escenas_informes(sala_id, capa, estado);
CREATE INDEX IF NOT EXISTS idx_gei_relacion ON grafo_escenas_informes(relacion_tipo, estado);

CREATE TABLE IF NOT EXISTS grafo_notas_rag_ancladas (
    id TEXT PRIMARY KEY,
    clave_canonica TEXT NOT NULL REFERENCES grafo_escenas_informes(clave_canonica) ON DELETE CASCADE,
    nodo_id TEXT,
    orden INTEGER NOT NULL DEFAULT 0,
    autor TEXT NOT NULL,
    obra TEXT NOT NULL,
    anio INTEGER,
    editorial_o_contexto TEXT,
    cita_o_sintesis TEXT NOT NULL,
    tipo_nota TEXT NOT NULL CHECK (tipo_nota IN ('fuente_primaria', 'critica_academica', 'fragmento_turso')),
    turso_libro_id TEXT,
    turso_fragmento_id TEXT,
    estado_verificacion TEXT NOT NULL DEFAULT 'pendiente_cruce_turso'
);

CREATE INDEX IF NOT EXISTS idx_gnra_clave ON grafo_notas_rag_ancladas(clave_canonica, orden);
