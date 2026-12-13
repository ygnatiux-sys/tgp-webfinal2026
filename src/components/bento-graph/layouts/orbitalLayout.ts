/**
 * src/components/bento-graph/layouts/orbitalLayout.ts
 * Layout de Red Orbital (estilo Kumu.io Systems Map):
 * Los Hipernodos (Hubs) se ubican como núcleos centrales y los Nodos como medallones circulares
 * distribuidos en órbitas concéntricas, con arcos SVG curvos dirigidos.
 */

import type { BentoHub, BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';
import type { VisualNode, VisualEdge } from './mindmapLayout';

export function computeOrbitalLayout(
  hubs: BentoHub[],
  nodes: BentoNode[],
  edges: BentoEdge[],
  activeHubId?: string
): { visualNodes: VisualNode[]; visualEdges: VisualEdge[] } {
  const visualNodes: VisualNode[] = [];
  const visualEdges: VisualEdge[] = [];

  const targetHubs = activeHubId ? hubs.filter((h) => h.id === activeHubId) : hubs;
  const HUB_SPACING = 680;

  targetHubs.forEach((hub, hIdx) => {
    // Posición del Núcleo Hub
    const cols = Math.ceil(Math.sqrt(targetHubs.length));
    const hCol = hIdx % cols;
    const hRow = Math.floor(hIdx / cols);
    const hCenterX = 450 + hCol * HUB_SPACING;
    const hCenterY = 400 + hRow * HUB_SPACING;

    const hubVisualNode: VisualNode = {
      id: hub.id,
      label: hub.title,
      type: 'hub',
      epoch: hub.era,
      summary: hub.description,
      imageUrl: hub.cover_image_url,
      x: hCenterX - 75,
      y: hCenterY - 75,
      width: 150,
      height: 150,
      hasChildren: true,
      isCollapsed: false,
      rawHub: hub
    };
    visualNodes.push(hubVisualNode);

    // Nodos en órbita alrededor de este Hub
    const hubNodes = nodes.filter((n) => n.hub_ids?.includes(hub.id));
    const ORBIT_RADIUS = 240;
    const count = hubNodes.length;

    hubNodes.forEach((n, nIdx) => {
      // Si ya fue posicionado por otro Hub (nodo puente), no duplicar su VisualNode
      if (visualNodes.some((vn) => vn.id === n.id)) {
        // Conectar arco hacia el nodo ya existente
        const existing = visualNodes.find((vn) => vn.id === n.id)!;
        const sx = hCenterX;
        const sy = hCenterY;
        const tx = existing.x + existing.width / 2;
        const ty = existing.y + existing.height / 2;
        const mx = (sx + tx) / 2 - 30;
        const my = (sy + ty) / 2 - 30;

        visualEdges.push({
          id: `orbital-${hub.id}-${n.id}`,
          sourceId: hub.id,
          targetId: n.id,
          sourceX: sx,
          sourceY: sy,
          targetX: tx,
          targetY: ty,
          path: `M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`,
          midX: mx,
          midY: my,
          label: 'Nexo Puente'
        });
        return;
      }

      const angle = (2 * Math.PI * nIdx) / Math.max(count, 1);
      const nx = hCenterX + ORBIT_RADIUS * Math.cos(angle) - 45;
      const ny = hCenterY + ORBIT_RADIUS * Math.sin(angle) - 45;

      const vNode: VisualNode = {
        id: n.id,
        label: n.label,
        type: n.type,
        epoch: n.epoch,
        summary: n.summary,
        imageUrl: n.primary_image_url,
        x: nx,
        y: ny,
        width: 90,
        height: 90,
        hasChildren: false,
        isCollapsed: false,
        hubId: hub.id,
        rawNode: n
      };
      visualNodes.push(vNode);

      // Arco suave Hub -> Nodo
      const sx = hCenterX;
      const sy = hCenterY;
      const tx = nx + 45;
      const ty = ny + 45;
      const mx = (sx + tx) / 2 + (Math.sin(angle) * 20);
      const my = (sy + ty) / 2 - (Math.cos(angle) * 20);

      visualEdges.push({
        id: `orbital-${hub.id}-${n.id}`,
        sourceId: hub.id,
        targetId: n.id,
        sourceX: sx,
        sourceY: sy,
        targetX: tx,
        targetY: ty,
        path: `M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`,
        midX: mx,
        midY: my,
        label: 'Miembro'
      });
    });
  });

  // Conexiones documentadas entre Nodos
  const visualMap = new Map<string, VisualNode>();
  visualNodes.forEach((vn) => visualMap.set(vn.id, vn));

  edges.forEach((edge) => {
    const src = visualMap.get(edge.source_id);
    const tgt = visualMap.get(edge.target_id);
    if (!src || !tgt) return;

    const sx = src.x + src.width / 2;
    const sy = src.y + src.height / 2;
    const tx = tgt.x + tgt.width / 2;
    const ty = tgt.y + tgt.height / 2;
    const dx = tx - sx;
    const dy = ty - sy;
    // Curva cuadrática con desplazamiento ortogonal para no superponerse
    const mx = (sx + tx) / 2 - dy * 0.2;
    const my = (sy + ty) / 2 + dx * 0.2;

    visualEdges.push({
      id: edge.id,
      sourceId: edge.source_id,
      targetId: edge.target_id,
      sourceX: sx,
      sourceY: sy,
      targetX: tx,
      targetY: ty,
      path: `M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`,
      midX: mx,
      midY: my,
      label: edge.relation_label,
      bookTitle: edge.book_or_source_title,
      bookImageUrl: edge.edge_image_url,
      evidenceNote: edge.evidence_note,
      rawEdge: edge
    });
  });

  return { visualNodes, visualEdges };
}

