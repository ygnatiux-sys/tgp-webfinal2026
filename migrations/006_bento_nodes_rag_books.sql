-- migrations/006_bento_nodes_rag_books.sql
-- Fase 2B-1: Columnas aditivas para resumen precalculado de libros en Turso por nodo.

ALTER TABLE bento_nodes ADD COLUMN rag_books_count INTEGER DEFAULT 0;
ALTER TABLE bento_nodes ADD COLUMN rag_books_preview_json TEXT DEFAULT '[]';
