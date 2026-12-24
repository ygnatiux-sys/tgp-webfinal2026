-- migrations/009_ranganathan_facetas_y_mesas.sql
-- Evolución in-place: 2 Troncos (capa_editorial), 6 Dominios, Facetas Ranganathan y Mesas de Ensayo Zettelkasten
-- 100 % aditiva y no destructiva sobre tgp-bento-graph (mantiene intactos 199 nodos, 249 aristas y ontología 6x12).

-- 1. Facetas y régimen editorial en bento_nodes (sin duplicar subtipo_entidad ni epoch/year_start/year_end)
ALTER TABLE bento_nodes ADD COLUMN dominio TEXT
  CHECK (dominio IS NULL OR dominio IN (
    'mundo-antiguo-y-profundo',
    'sistemas-de-sentido-y-creencia',
    'poder-archivo-y-epistemologia',
    'artes-musica-y-sensibilidad',
    'ciencia-tecnica-y-soportes',
    'anomalias-y-fronteras'
  ));

ALTER TABLE bento_nodes ADD COLUMN capa_editorial TEXT NOT NULL DEFAULT 'archivo_historico'
  CHECK (capa_editorial IN ('archivo_historico', 'canon_tgp'));

ALTER TABLE bento_nodes ADD COLUMN estatuto_epistemico TEXT DEFAULT 'consenso_documentado'
  CHECK (estatuto_epistemico IS NULL OR estatuto_epistemico IN (
    'consenso_documentado',
    'hipotesis_en_disputa',
    'refutado_con_archivo',
    'anomalia_abierta'
  ));

ALTER TABLE bento_nodes ADD COLUMN soporte_evidencia TEXT
  CHECK (soporte_evidencia IS NULL OR soporte_evidencia IN (
    'pieza_de_museo',
    'texto_primario',
    'registro_sonoro_visual',
    'sitio_arqueologico',
    'tradicion_oral'
  ));

ALTER TABLE bento_nodes ADD COLUMN evidencia_r2_key TEXT;
ALTER TABLE bento_nodes ADD COLUMN imagen_requiere_curaduria INTEGER NOT NULL DEFAULT 0;

-- 2. Dominio macro en bento_puzzles_registry (Nivel 1 -> Nivel 2 sin carpetas profundas)
ALTER TABLE bento_puzzles_registry ADD COLUMN dominio TEXT
  CHECK (dominio IS NULL OR dominio IN (
    'mundo-antiguo-y-profundo',
    'sistemas-de-sentido-y-creencia',
    'poder-archivo-y-epistemologia',
    'artes-musica-y-sensibilidad',
    'ciencia-tecnica-y-soportes',
    'anomalias-y-fronteras'
  ));

-- 3. Nivel 3 virtual: Mesas de Ensayo (Zettelkasten) — recortes guardados por filtros, sin mover nodos
CREATE TABLE IF NOT EXISTS mesas_ensayo (
  slug TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  descripcion TEXT,
  filtros_json TEXT NOT NULL DEFAULT '{}',
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'publicado')),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 4. Índices de filtrado transversal O(log N)
CREATE INDEX IF NOT EXISTS idx_bento_nodes_dominio ON bento_nodes(dominio);
CREATE INDEX IF NOT EXISTS idx_bento_nodes_capa_editorial ON bento_nodes(capa_editorial);
CREATE INDEX IF NOT EXISTS idx_bento_nodes_estatuto ON bento_nodes(estatuto_epistemico);
CREATE INDEX IF NOT EXISTS idx_bento_nodes_soporte ON bento_nodes(soporte_evidencia);
CREATE INDEX IF NOT EXISTS idx_bento_puzzles_dominio ON bento_puzzles_registry(dominio);
