/**
 * src/lib/puzzleDissectionAdapter.ts
 * Adaptador puro para reutilizar BentoDissectionView en /puzzles/:tema (Atlas TGP)
 * sin duplicar lógica ni alterar los endpoints de D1.
 */

import type { DissectionEdge, DissectionNode, DissectionRagBookItem } from './dissectionMath';

export interface PuzzleApiNodeInput {
  id: string;
  slug?: string;
  label: string;
  type?: string | null;
  subtipo_entidad?: string | null;
  wikidata_qid?: string | null;
  primary_image_url?: string | null;
  resolved_image_url?: string | null;
  summary?: string | null;
  epoch?: string | null;
  year_start?: number | null;
  year_end?: number | null;
  region?: string | null;
  city_name?: string | null;
  lat?: number | null;
  lng?: number | null;
  topics?: string[] | null;
  topics_json?: string | null;
  rag_books_count?: number | null;
  rag_books_preview?: DissectionRagBookItem[];
}

export interface PuzzleApiEdgeInput {
  id: string;
  source_id: string;
  target_id: string;
  layer?: string | null;
  conector_maestro?: string | null;
  sub_arista?: string | null;
  verbo_llano?: string | null;
  relation_label?: string | null;
  weight?: number | null;
  fuente?: string | null;
  nota_breve?: string | null;
}

export function adaptPuzzleNodeForDissection(node: PuzzleApiNodeInput): DissectionNode {
  const img = node.resolved_image_url || node.primary_image_url || null;
  const topicsJson =
    node.topics_json ||
    (Array.isArray(node.topics) && node.topics.length > 0 ? JSON.stringify(node.topics) : '[]');
  return {
    id: node.id,
    slug: node.slug || node.id,
    label: node.label,
    type: node.type || 'concepto',
    subtipo_entidad: node.subtipo_entidad || undefined,
    epoch: node.epoch || undefined,
    year_start: node.year_start ?? null,
    year_end: node.year_end ?? null,
    region: node.region ?? null,
    city_name: node.city_name ?? null,
    lat: node.lat ?? null,
    lng: node.lng ?? null,
    topics_json: topicsJson,
    images_array_json: img ? JSON.stringify([img]) : '[]',
    summary: node.summary || undefined,
    wikidata_qid: node.wikidata_qid || undefined,
    primary_image_url: img,
    rag_books_count: node.rag_books_count ?? undefined,
    rag_books_preview: Array.isArray(node.rag_books_preview) ? node.rag_books_preview : undefined
  } as DissectionNode;
}

export function adaptPuzzleEdgeForDissection(edge: PuzzleApiEdgeInput): DissectionEdge {
  const realWeight =
    typeof edge.weight === 'number' && Number.isFinite(edge.weight) && edge.weight > 0
      ? edge.weight
      : 4;
  return {
    id: edge.id,
    source_id: edge.source_id,
    target_id: edge.target_id,
    layer: edge.layer || 'analitica',
    relation_type: edge.conector_maestro || edge.sub_arista || undefined,
    sub_arista: edge.sub_arista || undefined,
    relation_label: edge.verbo_llano || edge.relation_label || undefined,
    weight: realWeight,
    book_or_source_title: edge.fuente || undefined,
    evidence_book: edge.fuente || undefined,
    evidence_note: edge.nota_breve || undefined
  } as DissectionEdge;
}

export function adaptPuzzleDataForDissection(
  nodes: PuzzleApiNodeInput[],
  edges: PuzzleApiEdgeInput[]
): { nodes: DissectionNode[]; edges: DissectionEdge[] } {
  return {
    nodes: nodes.map(adaptPuzzleNodeForDissection),
    edges: edges.map(adaptPuzzleEdgeForDissection)
  };
}
