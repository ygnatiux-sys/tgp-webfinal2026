-- =============================================================================
-- MIGRATION: 0010_grafo_relacion_dossiers_qa.sql
-- Base de Datos: tgp-bento-graph (D1: aa01ee43-5c7a-4039-9c44-aa131e240b78)
-- Propósito: Fase 1 — Tablas aditivas aparte para dossiers eruditos de aristas,
--            etiquetas de seguimiento y hallazgos de auditoría QA direccional.
-- Regla estricta: NO altera de forma destructiva bento_edges ni bento_nodes,
--                 ni agrega columnas de texto largo a bento_edges.
-- =============================================================================

-- 1. TABLA: grafo_relacion_dossiers
-- Unida por relacion_id a bento_edges.id (sin FK rígida para tolerar migraciones/auditoría)
CREATE TABLE IF NOT EXISTS grafo_relacion_dossiers (
    id TEXT PRIMARY KEY,
    relacion_id TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    etiqueta_codigo TEXT NOT NULL,
    etiqueta_humana TEXT NOT NULL,
    fecha_origen INTEGER,
    fecha_destino INTEGER,
    delta_anios INTEGER,
    etiqueta_temporal TEXT,
    matiz_editorial TEXT,
    titulo_cruce TEXT,
    resumen_nivel1 TEXT NOT NULL,
    brief_nivel2 TEXT,
    tiene_nota_critica INTEGER NOT NULL DEFAULT 0 CHECK (tiene_nota_critica IN (0, 1)),
    titulo_nota_critica TEXT,
    nota_critica TEXT,
    fuentes_verificadas TEXT NOT NULL DEFAULT '[]', -- JSON array de {autor, titulo, publicacion, anio, detalle}
    destacado INTEGER NOT NULL DEFAULT 0 CHECK (destacado IN (0, 1)),
    url_articulo TEXT,
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'en_revision', 'aprobado', 'obsoleto')),
    version_prompt TEXT,
    hash_fuente TEXT NOT NULL,
    creado_por TEXT NOT NULL CHECK (creado_por IN ('ia_gemini', 'humano_editorial')),
    modelo_ia TEXT,
    revisado_por TEXT,
    notas_qa TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_grd_relacion_id ON grafo_relacion_dossiers(relacion_id);
CREATE INDEX IF NOT EXISTS idx_grd_estado ON grafo_relacion_dossiers(estado);
CREATE INDEX IF NOT EXISTS idx_grd_destacado ON grafo_relacion_dossiers(destacado);

-- 2. TABLA: grafo_tracking_etiquetas
-- Seguimiento editorial y QA desacoplado de las tablas principales
CREATE TABLE IF NOT EXISTS grafo_tracking_etiquetas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entidad_tipo TEXT NOT NULL, -- 'relacion_dossier' | 'relacion' | 'nodo' | 'sala'
    entidad_id TEXT NOT NULL,
    etiqueta TEXT NOT NULL,     -- ej. correccion_academica_2026_12, pendiente_revision_humana, etc.
    nota TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE(entidad_tipo, entidad_id, etiqueta)
);

CREATE INDEX IF NOT EXISTS idx_gte_entidad ON grafo_tracking_etiquetas(entidad_tipo, entidad_id);
CREATE INDEX IF NOT EXISTS idx_gte_etiqueta ON grafo_tracking_etiquetas(etiqueta);

-- 3. TABLA: grafo_qa_hallazgos
-- Registro de anomalías direccionales, cronológicas o contradicciones código vs. matiz
CREATE TABLE IF NOT EXISTS grafo_qa_hallazgos (
    id TEXT PRIMARY KEY,
    tipo_error TEXT NOT NULL,
    severidad TEXT NOT NULL CHECK (severidad IN ('ALTA', 'MEDIA', 'BAJA')),
    entidad_o_relacion_id TEXT NOT NULL,
    detalle_interno TEXT NOT NULL,
    resuelto INTEGER NOT NULL DEFAULT 0 CHECK (resuelto IN (0, 1)),
    detected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_gqh_resuelto ON grafo_qa_hallazgos(resuelto);
CREATE INDEX IF NOT EXISTS idx_gqh_severidad ON grafo_qa_hallazgos(severidad);
CREATE INDEX IF NOT EXISTS idx_gqh_entidad ON grafo_qa_hallazgos(entidad_o_relacion_id);
