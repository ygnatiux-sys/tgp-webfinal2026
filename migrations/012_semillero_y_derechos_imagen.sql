-- 012_semillero_y_derechos_imagen.sql
-- 100% aditiva. NO agrega ninguna columna a bento_edges (esqueleto chato 6x12 intacto).
-- 1. Crea sala única de tránsito `semillero-transito` en bento_puzzles_registry.
-- 2. Agrega `tema_sugerido` y `medios_licencia_json` a `ingesta_informes`.

INSERT OR IGNORE INTO bento_puzzles_registry (
  slug, titulo, descripcion, categoria_hub, estado, vista_sugerida, dominio
) VALUES (
  'semillero-transito',
  'Semillero / Tránsito',
  'Sala transitoria para ingresos que aún no alcanzan afinidad suficiente con una Macro-Sala consolidada.',
  'Archivo Editorial',
  'borrador',
  'mapa_mental',
  NULL
);

ALTER TABLE ingesta_informes ADD COLUMN tema_sugerido TEXT;
ALTER TABLE ingesta_informes ADD COLUMN medios_licencia_json TEXT NOT NULL DEFAULT '[]';
