-- Migración 0017: Curaduría estricta y función en tesis para catalogo_libros
ALTER TABLE catalogo_libros ADD COLUMN estado_curatorial TEXT NOT NULL DEFAULT 'corpus_activo'
  CHECK (estado_curatorial IN ('corpus_activo', 'fuera_de_corpus', 'privado_bloqueado'));

ALTER TABLE catalogo_libros ADD COLUMN funcion_en_tesis TEXT NOT NULL DEFAULT 'evidencia_historica'
  CHECK (funcion_en_tesis IN ('evidencia_historica', 'corpus_ideas_alternativo', 'marco_cultural_literario'));

CREATE INDEX IF NOT EXISTS idx_catalogo_libros_curatorial ON catalogo_libros(estado_curatorial);
