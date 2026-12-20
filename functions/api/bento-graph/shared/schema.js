/**
 * functions/api/bento-graph/shared/schema.js
 * DDL y verificación idempotente de esquema D1 para Bento Graph (Ontología 2 Capas + Memoria Sináptica HeLa-Mem JS)
 */

let schemaVerifiedInIsolate = false;

export async function ensureSchema(db) {
  if (!db) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS bento_hubs (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, era TEXT, description TEXT,
      cover_image_url TEXT, parent_hub_id TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS bento_nodes (
      id TEXT PRIMARY KEY, label TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('autor', 'obra', 'concepto', 'acontecimiento')),
      google_kg_id TEXT, wikidata_qid TEXT, primary_image_url TEXT,
      images_array_json TEXT DEFAULT '[]', summary TEXT, epoch TEXT,
      year_start INTEGER, year_end INTEGER, decade TEXT, region TEXT,
      city_name TEXT, lat REAL, lng REAL, topics_json TEXT DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'grounded' CHECK (status IN ('grounded', 'auto_soma_pending')),
      metadata_json TEXT DEFAULT '{}', external_sync_id TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS bento_hub_nodes (
      hub_id TEXT NOT NULL, node_id TEXT NOT NULL, is_primary_hub INTEGER DEFAULT 1,
      generation INTEGER DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (hub_id, node_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS bento_edges (
      id TEXT PRIMARY KEY, source_id TEXT NOT NULL, target_id TEXT NOT NULL,
      layer TEXT DEFAULT 'analitica',
      category TEXT DEFAULT 'ANALITICA',
      relation_label TEXT NOT NULL, relation_type TEXT DEFAULT 'DERIVA_DE',
      legacy_relation_type TEXT,
      weight REAL DEFAULT 1.0,
      evidence_count INTEGER DEFAULT 1,
      evidence_refs_json TEXT DEFAULT '[]',
      last_reinforced_at TEXT,
      external_sync_id TEXT,
      book_or_source_title TEXT, evidence_book TEXT, edge_image_url TEXT,
      edge_images_array_json TEXT DEFAULT '[]', evidence_note TEXT,
      metadata_json TEXT DEFAULT '{}',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS bento_reports (
      id TEXT PRIMARY KEY, hub_id TEXT, prompt TEXT NOT NULL, title TEXT,
      report_markdown TEXT NOT NULL, new_nodes_added_json TEXT DEFAULT '[]',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS bento_salas (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      titulo TEXT NOT NULL,
      subtitulo TEXT DEFAULT '',
      descripcion_breve TEXT DEFAULT '',
      destino_editorial_principal TEXT DEFAULT 'web',
      acceso TEXT DEFAULT 'publica',
      orden INTEGER DEFAULT 10,
      ecosystem_links_json TEXT DEFAULT '[]',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`)
  ]);

  if (!schemaVerifiedInIsolate) {
    const alterStmts = [
      `ALTER TABLE bento_edges ADD COLUMN layer TEXT DEFAULT 'analitica'`,
      `ALTER TABLE bento_edges ADD COLUMN legacy_relation_type TEXT`,
      `ALTER TABLE bento_edges ADD COLUMN evidence_count INTEGER DEFAULT 1`,
      `ALTER TABLE bento_edges ADD COLUMN evidence_refs_json TEXT DEFAULT '[]'`,
      `ALTER TABLE bento_edges ADD COLUMN last_reinforced_at TEXT`,
      `ALTER TABLE bento_edges ADD COLUMN external_sync_id TEXT`,
      `ALTER TABLE bento_nodes ADD COLUMN external_sync_id TEXT`,
      `ALTER TABLE bento_hubs ADD COLUMN sala_slug TEXT DEFAULT ''`,
      `ALTER TABLE bento_hubs ADD COLUMN acceso TEXT DEFAULT ''`,
      `ALTER TABLE bento_hubs ADD COLUMN ecosystem_links_json TEXT DEFAULT '[]'`,
      `ALTER TABLE bento_nodes ADD COLUMN ecosystem_links_json TEXT DEFAULT '[]'`,
      `ALTER TABLE bento_nodes ADD COLUMN slug TEXT`,
      `ALTER TABLE bento_nodes ADD COLUMN subtipo_entidad TEXT`,
      `ALTER TABLE bento_edges ADD COLUMN sub_arista TEXT`,
      `ALTER TABLE bento_edges ADD COLUMN matiz_tecnico TEXT`,
      `ALTER TABLE bento_edges ADD COLUMN nivel_certeza TEXT DEFAULT 'verificado'`,
      `ALTER TABLE bento_edges ADD COLUMN estado_revision TEXT DEFAULT 'pendiente'`,
      `ALTER TABLE bento_nodes ADD COLUMN enriched_data TEXT`,
      `ALTER TABLE bento_nodes ADD COLUMN enriched_at TEXT`
    ];
    for (const sql of alterStmts) {
      try {
        await db.prepare(sql).run();
      } catch {
        // Columna ya existente: migración idempotente
      }
    }
    schemaVerifiedInIsolate = true;
  }
}
