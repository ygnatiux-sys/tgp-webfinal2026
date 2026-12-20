-- ============================================================================
-- PASO A (PRE-BACKFILL): Evolución no destructiva de bento_nodes y bento_edges
-- + Tabla puente bento_edge_puzzles + Aduana estado_revision + Triggers 6x12 y Fuente
-- Base: tgp-bento-graph (Cloudflare D1) · Cero DROP TABLE · Cero cambio de id
-- ============================================================================

-- 1. Evolución de bento_nodes (El Padrón)
ALTER TABLE bento_nodes ADD COLUMN slug TEXT;
ALTER TABLE bento_nodes ADD COLUMN alias_json TEXT DEFAULT '[]';
ALTER TABLE bento_nodes ADD COLUMN subtipo_entidad TEXT
  CHECK (subtipo_entidad IS NULL OR subtipo_entidad IN (
    'persona', 'obra', 'lugar', 'hecho', 'institucion', 'concepto_simbolo', 'periodo'
  ));
ALTER TABLE bento_nodes ADD COLUMN r2_thumb_key TEXT;
ALTER TABLE bento_nodes ADD COLUMN img_autor TEXT;
ALTER TABLE bento_nodes ADD COLUMN img_licencia TEXT;
ALTER TABLE bento_nodes ADD COLUMN actualizado_en TEXT;

-- Normalizar wikidata_qid vacíos a NULL antes del UNIQUE INDEX estándar
UPDATE bento_nodes SET wikidata_qid = NULL WHERE wikidata_qid IS NOT NULL AND TRIM(wikidata_qid) = '';

-- 2. Evolución de bento_edges (6 Conectores Maestros x 12 Sub-Aristas + Aduana)
-- Nota: NO se agrega columna JSON `puzzles`; se usa la tabla puente `bento_edge_puzzles`.
ALTER TABLE bento_edges ADD COLUMN sub_arista TEXT
  CHECK (sub_arista IS NULL OR sub_arista IN (
    'marco_espacio_tiempo', 'pertenece_a',
    'autoria_o_fuente', 'genealogia_o_influencia',
    'refuta_o_corrige', 'rompe_o_polemiza',
    'metamorfosis_soporte', 'reemplaza_o_retoma',
    'paralelo_mitico_simbolico', 'tecnica_convergente',
    'simboliza', 'sintoma_de'
  ));
ALTER TABLE bento_edges ADD COLUMN matiz_tecnico TEXT;
ALTER TABLE bento_edges ADD COLUMN nivel_certeza TEXT NOT NULL DEFAULT 'verificado'
  CHECK (nivel_certeza IN ('verificado', 'interpretacion', 'hipotesis_alternativa'));
ALTER TABLE bento_edges ADD COLUMN estado_revision TEXT NOT NULL DEFAULT 'pendiente'
  CHECK (estado_revision IN ('pendiente', 'aprobado'));
ALTER TABLE bento_edges ADD COLUMN anio_inicio TEXT;
ALTER TABLE bento_edges ADD COLUMN anio_fin TEXT;

-- 3. Tabla puente indexada para recortes O(log N) por Puzzle (sin json_each)
CREATE TABLE IF NOT EXISTS bento_edge_puzzles (
  puzzle_slug TEXT NOT NULL,
  edge_id TEXT NOT NULL REFERENCES bento_edges(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (puzzle_slug, edge_id)
);

-- 4. Índices de lectura rápida
CREATE INDEX IF NOT EXISTS idx_bento_edge_puzzles_edge ON bento_edge_puzzles(edge_id);
CREATE INDEX IF NOT EXISTS idx_bento_edges_sub_arista ON bento_edges(sub_arista);
CREATE INDEX IF NOT EXISTS idx_bento_edges_certeza ON bento_edges(nivel_certeza);
CREATE INDEX IF NOT EXISTS idx_bento_edges_revision ON bento_edges(estado_revision);
CREATE INDEX IF NOT EXISTS idx_bento_nodes_subtipo ON bento_nodes(subtipo_entidad);

-- 5. Triggers SQLite: correspondencia estricta Padre (6 Maestros) <-> Hija (12 Sub-Aristas)
CREATE TRIGGER IF NOT EXISTS trg_bento_edges_validate_6x12_ins
BEFORE INSERT ON bento_edges
WHEN NEW.sub_arista IS NOT NULL
BEGIN
  SELECT CASE
    WHEN NOT (
      (NEW.relation_type = 'SITUADO_EN'        AND NEW.sub_arista IN ('marco_espacio_tiempo', 'pertenece_a')) OR
      (NEW.relation_type = 'DERIVA_DE'         AND NEW.sub_arista IN ('autoria_o_fuente', 'genealogia_o_influencia')) OR
      (NEW.relation_type = 'DESMONTA_A'        AND NEW.sub_arista IN ('refuta_o_corrige', 'rompe_o_polemiza')) OR
      (NEW.relation_type = 'MUTA_EN'           AND NEW.sub_arista IN ('metamorfosis_soporte', 'reemplaza_o_retoma')) OR
      (NEW.relation_type = 'RESUENA_CON'       AND NEW.sub_arista IN ('paralelo_mitico_simbolico', 'tecnica_convergente')) OR
      (NEW.relation_type = 'ENCARNA_HIPOTESIS' AND NEW.sub_arista IN ('simboliza', 'sintoma_de'))
    )
    THEN RAISE(ABORT, 'Error Ontologia TGP: sub_arista no corresponde a su Conector Maestro (relation_type)')
  END;
END;

CREATE TRIGGER IF NOT EXISTS trg_bento_edges_validate_6x12_upd
BEFORE UPDATE OF relation_type, sub_arista ON bento_edges
WHEN NEW.sub_arista IS NOT NULL
BEGIN
  SELECT CASE
    WHEN NOT (
      (NEW.relation_type = 'SITUADO_EN'        AND NEW.sub_arista IN ('marco_espacio_tiempo', 'pertenece_a')) OR
      (NEW.relation_type = 'DERIVA_DE'         AND NEW.sub_arista IN ('autoria_o_fuente', 'genealogia_o_influencia')) OR
      (NEW.relation_type = 'DESMONTA_A'        AND NEW.sub_arista IN ('refuta_o_corrige', 'rompe_o_polemiza')) OR
      (NEW.relation_type = 'MUTA_EN'           AND NEW.sub_arista IN ('metamorfosis_soporte', 'reemplaza_o_retoma')) OR
      (NEW.relation_type = 'RESUENA_CON'       AND NEW.sub_arista IN ('paralelo_mitico_simbolico', 'tecnica_convergente')) OR
      (NEW.relation_type = 'ENCARNA_HIPOTESIS' AND NEW.sub_arista IN ('simboliza', 'sintoma_de'))
    )
    THEN RAISE(ABORT, 'Error Ontologia TGP: sub_arista no corresponde a su Conector Maestro (relation_type)')
  END;
END;

-- 6. Trigger de Fuente Obligatoria al publicar/vincular una arista en un Puzzle
CREATE TRIGGER IF NOT EXISTS trg_bento_edge_puzzles_require_source
BEFORE INSERT ON bento_edge_puzzles
BEGIN
  SELECT CASE
    WHEN (
      SELECT COUNT(*)
      FROM bento_edges e
      WHERE e.id = NEW.edge_id
        AND (
          LENGTH(TRIM(COALESCE(e.book_or_source_title, ''))) > 0
          OR LENGTH(TRIM(COALESCE(e.evidence_book, ''))) > 0
          OR LENGTH(TRIM(COALESCE(e.evidence_note, ''))) > 0
        )
    ) = 0
    THEN RAISE(ABORT, 'Error Rigor TGP: no se puede asignar una arista a un Puzzle sin fuente bibliografica o nota probatoria')
  END;
END;
