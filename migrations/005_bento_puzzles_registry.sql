-- migrations/005_bento_puzzles_registry.sql
-- Fase 2A-Bis: Registro aditivo de Puzzles con candadito de visibilidad (borrador / publicado).
-- Regla inviolable: todo puzzle nuevo o sin fila en esta tabla se trata por defecto como 'borrador'.

CREATE TABLE IF NOT EXISTS bento_puzzles_registry (
  slug TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  descripcion TEXT,
  categoria_hub TEXT,
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'publicado')),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bento_puzzles_registry_estado ON bento_puzzles_registry(estado);

-- Único puzzle publicado por defecto: tango
INSERT OR IGNORE INTO bento_puzzles_registry (slug, titulo, descripcion, categoria_hub, estado)
VALUES (
  'tango',
  'Tango: Matriz Porteña y Vanguardia',
  'Red verificada de actores, obras, instituciones y tensiones conceptuales del tango.',
  'Historia Cultural',
  'publicado'
);

-- 5 nuevos puzzles estrictamente en estado 'borrador' (invisibles en atlas.* hasta publicación explícita)
INSERT OR IGNORE INTO bento_puzzles_registry (slug, titulo, descripcion, categoria_hub, estado)
VALUES
  (
    'arqueosemiotica-material',
    'Arqueosemiótica Material: Sitios y Artefactos',
    'Canteras, megalitos, hipogeos y semiótica del soporte lítico.',
    'Arqueología y Símbolo',
    'borrador'
  ),
  (
    'gnosticismo',
    'Gnosticismo y Saberes Ocultos',
    'Corrientes gnósticas, textos de Nag Hammadi y transmisiones heterodoxas.',
    'Historia de las Religiones',
    'borrador'
  ),
  (
    'historia-argentina-1880-1910',
    'Historia Argentina (1880–1910): Orden, Prensa y Cultura',
    'Generación del 80, prensa ilustrada, inmigración y debates culturales.',
    'Historia Argentina',
    'borrador'
  ),
  (
    'erotica-oriente-occidente',
    'Erótica: Historia del Erotismo en Oriente y Occidente',
    'Tratados, iconografía, mística y poética comparada del deseo.',
    'Historia Cultural',
    'borrador'
  ),
  (
    'pie-linguistica-global',
    'PIE: Lingüística Global y Lenguas Indoeuropeas',
    'Raíces protoindoeuropeas, filología comparada y migraciones léxicas.',
    'Lingüística Histórica',
    'borrador'
  );
