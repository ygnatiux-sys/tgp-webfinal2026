/**
 * src/components/bento-graph/layouts/lineageLayout.ts
 * Layout de Árbol de Linaje (estilo MyHeritage):
 * Tarjetas compactas con avatar circular a la izquierda, ordenadas en niveles generacionales
 * por época/década, unidas por líneas ortogonales en ángulo recto (elbow connectors).
 */

import type { BentoHub, BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';
import type { VisualNode, VisualEdge } from './mindmapLayout';

function extractNumericYear(epochText?: string): number {
  if (!epochText) return 1600;
  const match = epochText.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
  return match ? parseInt(match[1], 10) : 1600;
}

export function computeLineageLayout(
  hubs: BentoHub[],
  nodes: BentoNode[],
  edges: BentoEdge[],
  activeHubId?: string
): { visualNodes: VisualNode[]; visualEdges: VisualEdge[] } {
  const visualNodes: VisualNode[] = [];
  const visualEdges: VisualEdge[] = [];

  const targetNodes = activeHubId
    ? nodes.filter((n) => n.hub_ids?.includes(activeHubId))
    : nodes;

  // Agrupar nodos por generación/década (intervalos de 40 años)
  const sorted = [...targetNodes].sort((a, b) => {
    const ya = a.year_start || extractNumericYear(a.epoch);
    const yb = b.year_start || extractNumericYear(b.epoch);
    return ya - yb;
  });

  const CARD_WIDTH = 270;
  const CARD_HEIGHT = 76;
  const HORIZ_GAP = 60;
  const VERT_GAP = 130;

  // Asignar generaciones (0, 1, 2, 3...)
  const generationBuckets = new Map<number, BentoNode[]>();
  let minYear = sorted.length > 0 ? (sorted[0].year_start || extractNumericYear(sorted[0].epoch)) : 1500;

  sorted.forEach((n) => {
    const yr = n.year_start || extractNumericYear(n.epoch);
    const genIndex = Math.max(0, Math.floor((yr - minYear) / 45));
    const list = generationBuckets.get(genIndex) || [];
    list.push(n);
    generationBuckets.set(genIndex, list);
  });

  let currentY = 80;
  const genKeys = Array.from(generationBuckets.keys()).sort((a, b) => a - b);

  genKeys.forEach((gIdx) => {
    const bucket = generationBuckets.get(gIdx) || [];
    const totalRowWidth = bucket.length * CARD_WIDTH + (bucket.length - 1) * HORIZ_GAP;
    let startX = Math.max(80, 700 - totalRowWidth / 2);

    bucket.forEach((n, colIdx) => {
      const nx = startX + colIdx * (CARD_WIDTH + HORIZ_GAP);
      const vNode: VisualNode = {
        id: n.id,
        label: n.label,
        type: n.type,
        epoch: n.epoch,
        summary: n.summary,
        imageUrl: n.primary_image_url,
        x: nx,
        y: currentY,
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        hasChildren: false,
        isCollapsed: false,
        hubId: n.hub_ids?.[0],
        rawNode: n
      };
      visualNodes.push(vNode);
    });

    currentY += CARD_HEIGHT + VERT_GAP;
  });

  // Conexiones ortogonales en ángulo recto (MyHeritage Elbow Connectors)
  const visualMap = new Map<string, VisualNode>();
  visualNodes.forEach((vn) => visualMap.set(vn.id, vn));

  edges.forEach((edge) => {
    const src = visualMap.get(edge.source_id);
    const tgt = visualMap.get(edge.target_id);
    if (!src || !tgt) return;

    // Salida por la base (si baja) o por el tope (si sube, ej. DERIVA_DE Posterior -> Origen)
    const goingUp = src.y > tgt.y;
    const sx = src.x + src.width / 2;
    const sy = goingUp ? src.y : src.y + src.height;
    const tx = tgt.x + tgt.width / 2;
    const ty = goingUp ? tgt.y + tgt.height : tgt.y;
    const midY = (sy + ty) / 2;

    visualEdges.push({
      id: edge.id,
      sourceId: edge.source_id,
      targetId: edge.target_id,
      sourceX: sx,
      sourceY: sy,
      targetX: tx,
      targetY: ty,
      path: `M ${sx} ${sy} V ${midY} H ${tx} V ${ty}`,
      midX: (sx + tx) / 2,
      midY: midY,
      label: edge.relation_label,
      bookTitle: edge.book_or_source_title,
      bookImageUrl: edge.edge_image_url,
      evidenceNote: edge.evidence_note,
      rawEdge: edge
    });
  });

  return { visualNodes, visualEdges };
}

