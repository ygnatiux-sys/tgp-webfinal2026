/**
 * src/components/bento-graph/layouts/timelineLayout.ts
 * Layout de Timeline por Décadas/Siglos:
 * Distribuye las entidades en bandas cronológicas horizontales (1490s, 1500s, 1510s, 1520s...)
 * para recorrer la evolución del pensamiento y la historia de izquierda a derecha.
 */

import type { BentoHub, BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';
import type { VisualNode, VisualEdge } from './mindmapLayout';

function extractNumericYear(epochText?: string): number {
  if (!epochText) return 1600;
  const match = epochText.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
  return match ? parseInt(match[1], 10) : 1600;
}

export function computeTimelineLayout(
  hubs: BentoHub[],
  nodes: BentoNode[],
  edges: BentoEdge[],
  activeHubId?: string
): { visualNodes: VisualNode[]; visualEdges: VisualEdge[]; timelineDecades: { decade: string; x: number }[] } {
  const visualNodes: VisualNode[] = [];
  const visualEdges: VisualEdge[] = [];
  const timelineDecades: { decade: string; x: number }[] = [];

  const targetNodes = activeHubId
    ? nodes.filter((n) => n.hub_ids?.includes(activeHubId))
    : nodes;

  const decadeBuckets = new Map<string, BentoNode[]>();

  targetNodes.forEach((n) => {
    const yr = n.year_start || extractNumericYear(n.epoch);
    const decadeNum = Math.floor(yr / 10) * 10;
    const decadeKey = `${decadeNum}s`;
    const list = decadeBuckets.get(decadeKey) || [];
    list.push(n);
    decadeBuckets.set(decadeKey, list);
  });

  const sortedDecades = Array.from(decadeBuckets.keys()).sort((a, b) => parseInt(a) - parseInt(b));

  const DECADE_WIDTH = 340;
  const START_X = 120;
  const BASE_Y = 160;
  const CARD_HEIGHT = 80;
  const Y_GAP = 28;

  sortedDecades.forEach((decade, dIdx) => {
    const colX = START_X + dIdx * DECADE_WIDTH;
    timelineDecades.push({ decade, x: colX });

    const bucket = decadeBuckets.get(decade) || [];
    bucket.forEach((n, rowIdx) => {
      const ny = BASE_Y + rowIdx * (CARD_HEIGHT + Y_GAP);
      visualNodes.push({
        id: n.id,
        label: n.label,
        type: n.type,
        epoch: n.epoch,
        summary: n.summary,
        imageUrl: n.primary_image_url,
        x: colX,
        y: ny,
        width: 280,
        height: CARD_HEIGHT,
        hasChildren: false,
        isCollapsed: false,
        hubId: n.hub_ids?.[0],
        rawNode: n
      });
    });
  });

  // Conexiones diacrónicas (de izquierda a derecha entre décadas)
  const visualMap = new Map<string, VisualNode>();
  visualNodes.forEach((vn) => visualMap.set(vn.id, vn));

  edges.forEach((edge) => {
    const src = visualMap.get(edge.source_id);
    const tgt = visualMap.get(edge.target_id);
    if (!src || !tgt) return;

    const sx = src.x + src.width;
    const sy = src.y + src.height / 2;
    const tx = tgt.x;
    const ty = tgt.y + tgt.height / 2;
    const midX = (sx + tx) / 2;

    visualEdges.push({
      id: edge.id,
      sourceId: edge.source_id,
      targetId: edge.target_id,
      sourceX: sx,
      sourceY: sy,
      targetX: tx,
      targetY: ty,
      path: `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ty}, ${tx} ${ty}`,
      midX,
      midY: (sy + ty) / 2,
      label: edge.relation_label,
      bookTitle: edge.book_or_source_title,
      bookImageUrl: edge.edge_image_url,
      evidenceNote: edge.evidence_note,
      rawEdge: edge
    });
  });

  return { visualNodes, visualEdges, timelineDecades };
}

