-- Migración 0016: Tabla dedicada catalogo_libros en tgp-bento-graph (aditiva, sin tocar bento_nodes ni bento_edges)
-- Alineada con las facetas de 009_ranganathan_facetas_y_mesas.sql y book_hash de Turso (tgp-rag-corpus)

CREATE TABLE IF NOT EXISTS catalogo_libros (
  book_hash TEXT PRIMARY KEY,
  match_turso INTEGER NOT NULL DEFAULT 1,
  archivo_iowa TEXT NOT NULL,
  titulo TEXT NOT NULL,
  autor TEXT,
  anio INTEGER,
  categoria TEXT NOT NULL,
  dominio TEXT NOT NULL CHECK (dominio IN (
    'mundo-antiguo-y-profundo',
    'sistemas-de-sentido-y-creencia',
    'poder-archivo-y-epistemologia',
    'artes-musica-y-sensibilidad',
    'ciencia-tecnica-y-soportes',
    'anomalias-y-fronteras'
  )),
  epoca_o_cultura TEXT,
  tesis_breve TEXT,
  temas_clave TEXT,
  url_portada_r2 TEXT,
  portada_origen TEXT,
  portada_credito TEXT,
  portada_url_origen TEXT,
  origen_fuente TEXT NOT NULL DEFAULT 'biblioteca_pdf',
  estatuto_epistemico TEXT NOT NULL CHECK (estatuto_epistemico IN (
    'consenso_documentado',
    'hipotesis_en_disputa',
    'refutado_con_archivo',
    'anomalia_abierta',
    'alternativo_esoterico'
  )),
  soporte_evidencia TEXT NOT NULL CHECK (soporte_evidencia IN (
    'fuente_primaria',
    'bibliografia_academica',
    'texto_heterodoxo'
  )),
  capa_editorial TEXT NOT NULL CHECK (capa_editorial IN (
    'archivo_historico',
    'canon_tgp'
  )),
  corpus_estatuto_turso TEXT,
  vector_origen TEXT,
  actualizado_en TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_catalogo_libros_dominio ON catalogo_libros(dominio);
CREATE INDEX IF NOT EXISTS idx_catalogo_libros_categoria ON catalogo_libros(categoria);
CREATE INDEX IF NOT EXISTS idx_catalogo_libros_estatuto ON catalogo_libros(estatuto_epistemico);
