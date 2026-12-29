-- 011_ingesta_informes.sql
-- Tabla de recibos e informes verificados de ingesta / triaje del Buzón TGP.
-- 100% aditiva e idempotente (CREATE TABLE IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS ingesta_informes (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  sala_slug TEXT NOT NULL,
  semaforo TEXT NOT NULL DEFAULT 'amarillo'
    CHECK (semaforo IN ('verde', 'amarillo', 'rojo')),
  es_compartible INTEGER NOT NULL DEFAULT 1
    CHECK (es_compartible IN (0, 1)),
  resumen_editorial TEXT NOT NULL DEFAULT '',
  nodos_esperados INTEGER NOT NULL DEFAULT 0,
  nodos_guardados INTEGER NOT NULL DEFAULT 0,
  aristas_esperadas INTEGER NOT NULL DEFAULT 0,
  aristas_guardadas INTEGER NOT NULL DEFAULT 0,
  entidades_json TEXT NOT NULL DEFAULT '{}',
  warnings_json TEXT NOT NULL DEFAULT '[]',
  payload_crudo_r2_key TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_ingesta_informes_created_at
  ON ingesta_informes(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ingesta_informes_sala_slug
  ON ingesta_informes(sala_slug);

CREATE INDEX IF NOT EXISTS idx_ingesta_informes_semaforo
  ON ingesta_informes(semaforo);
