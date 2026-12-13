/**
 * src/components/bento-graph/layouts/mindmapLayout.ts
 * Layout de Mapa Mental Plegable (estilo Gemini Notebook):
 * Jerarquía horizontal (izq -> der): Raíz TGP -> Hipernodos (Hubs) -> Nodos -> Derivados.
 * Calcula posiciones (x, y) y curvas cúbicas horizontales.
 */

import type { BentoHub, BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';

export interface VisualNode {
  id: string;
  label: string;
  type: 'root' | 'hub' | 'autor' | 'obra' | 'concepto' | 'acontecimiento';
  epoch?: string;
  summary?: string;
  imageUrl?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasChildren: boolean;
  isCollapsed: boolean;
  hubId?: string;
  rawNode?: BentoNode;
  rawHub?: BentoHub;
}

export interface VisualEdge {
  id: string;
  sourceId: string;
  targetId: string;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  path: string;
  midX: number;
  midY: number;
  label: string;
  bookTitle?: string;
  bookImageUrl?: string;
  evidenceNote?: string;
  rawEdge?: BentoEdge;
}

export function computeMindmapLayout(
  hubs: BentoHub[],
  nodes: BentoNode[],
  edges: BentoEdge[],
  collapsedIds: Set<string>,
  activeHubId?: string
): { visualNodes: VisualNode[]; visualEdges: VisualEdge[] } {
  const visualNodes: VisualNode[] = [];
  const visualEdges: VisualEdge[] = [];

  const targetHubs = activeHubId ? hubs.filter((h) => h.id === activeHubId) : hubs;

  // Nodo Raíz Central
  const rootId = 'root-tgp';
  const rootNode: VisualNode = {
    id: rootId,
    label: activeHubId ? targetHubs[0]?.title || 'Cosmos TGP' : 'Cosmos TGP',
    type: 'root',
    epoch: 'Red Conceptual',
    summary: 'Archivo y Ontología de The Great Puzzle Project',
    x: 80,
    y: 0, // Se centrará dinámicamente
    width: 220,
    height: 60,
    hasChildren: targetHubs.length > 0,
    isCollapsed: collapsedIds.has(rootId)
  };

  const isRootCollapsed = collapsedIds.has(rootId);
  const HUB_X_OFFSET = 380;
  const NODE_X_OFFSET = 740;
  const Y_SPACING = 90;

  let currentY = 50;

  targetHubs.forEach((hub) => {
    const hubY = currentY;
    const isHubCollapsed = collapsedIds.has(hub.id) || isRootCollapsed;

    const hubVisualNode: VisualNode = {
      id: hub.id,
      label: hub.title,
      type: 'hub',
      epoch: hub.era,
      summary: hub.description,
      imageUrl: hub.cover_image_url,
      x: HUB_X_OFFSET,
      y: hubY,
      width: 240,
      height: 68,
      hasChildren: true,
      isCollapsed: isHubCollapsed,
      rawHub: hub
    };

    if (!isRootCollapsed) {
      visualNodes.push(hubVisualNode);

      // Conexión Raíz -> Hub
      const sx = rootNode.x + rootNode.width;
      const sy = rootNode.y + rootNode.height / 2;
      const tx = hubVisualNode.x;
      const ty = hubVisualNode.y + hubVisualNode.height / 2;
      const midX = (sx + tx) / 2;
      const midY = (sy + ty) / 2;

      visualEdges.push({
        id: `edge-${rootId}-${hub.id}`,
        sourceId: rootId,
        targetId: hub.id,
        sourceX: sx,
        sourceY: sy,
        targetX: tx,
        targetY: ty,
        path: `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ty}, ${tx} ${ty}`,
        midX,
        midY,
        label: 'Hipernodo'
      });
    }

    // Nodos hijos de este Hub
    const hubChildNodes = nodes.filter((n) => n.hub_ids?.includes(hub.id));
    hubVisualNode.hasChildren = hubChildNodes.length > 0;

    if (!isHubCollapsed && !isRootCollapsed) {
      let nodeStartY = hubY;
      hubChildNodes.forEach((n, idx) => {
        const ny = nodeStartY + idx * Y_SPACING;
        const vNode: VisualNode = {
          id: n.id,
          label: n.label,
          type: n.type,
          epoch: n.epoch,
          summary: n.summary,
          imageUrl: n.primary_image_url,
          x: NODE_X_OFFSET,
          y: ny,
          width: 260,
          height: 64,
          hasChildren: false,
          isCollapsed: false,
          hubId: hub.id,
          rawNode: n
        };
        visualNodes.push(vNode);

        // Curva Hub -> Nodo
        const sx = hubVisualNode.x + hubVisualNode.width;
        const sy = hubVisualNode.y + hubVisualNode.height / 2;
        const tx = vNode.x;
        const ty = vNode.y + vNode.height / 2;
        const midX = (sx + tx) / 2;
        const midY = (sy + ty) / 2;

        visualEdges.push({
          id: `edge-${hub.id}-${n.id}`,
          sourceId: hub.id,
          targetId: n.id,
          sourceX: sx,
          sourceY: sy,
          targetX: tx,
          targetY: ty,
          path: `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ty}, ${tx} ${ty}`,
          midX,
          midY,
          label: 'Contiene'
        });
      });

      const span = Math.max(hubChildNodes.length * Y_SPACING, Y_SPACING);
      currentY += span + 40;
    } else {
      currentY += Y_SPACING + 40;
    }
  });

  // Centrar la raíz verticalmente en base al total de altura
  rootNode.y = currentY / 2 - rootNode.height / 2;
  visualNodes.unshift(rootNode);

  // Aristas documentadas entre Nodos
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
    const midY = (sy + ty) / 2;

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
      midY,
      label: edge.relation_label,
      bookTitle: edge.book_or_source_title,
      bookImageUrl: edge.edge_image_url,
      evidenceNote: edge.evidence_note,
      rawEdge: edge
    });
  });

  return { visualNodes, visualEdges };
}

