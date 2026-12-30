/**
 * src/components/bento-graph/layouts/mindmapLayout.ts
 * Layout Híbrido 2027 para Mapa Mental / Red Conceptual:
 * - 'compact' (Árbol Compacto): si un eje tiene >6 hijos, los distribuye en grilla de 2 o 3 columnas sin solapamiento.
 * - 'radial' (Radial por Clúster): ejes en anillo alrededor del centro con hijos en abanico compacto.
 * - 'bento' (Grilla Bento): contenedores modulares balanceados en 2–3 columnas con mínima altura total.
 * Devuelve además `clusterContainers` (bounding boxes sutiles con etiqueta de época).
 */

import type { BentoHub, BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';

export type MindmapSubLayout = 'compact' | 'radial' | 'bento';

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

export interface ClusterContainer {
  id: string;
  title: string;
  era?: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  count: number;
}

const CLUSTER_PALETTE = [
  '#A8C7FA',
  '#E5C158',
  '#2DD4BF',
  '#C084FC',
  '#F472B6',
  '#FB923C',
  '#60A5FA',
  '#34D399'
];

const PERIOD_CHRONO_MAP: Array<[RegExp, number]> = [
  [/paleol[ií]tic/i, -12000],
  [/neol[ií]tic/i, -6000],
  [/predin[aá]stic/i, -3200],
  [/bronce\s+antiguo|bronce\s+temprano/i, -2400],
  [/dinast[ií]a\s+shang/i, -1400],
  [/egipto\s+fara[oó]nico|reino\s+nuevo/i, -1350],
  [/sanxingdui/i, -1200],
  [/bronce\s+tard[ií]o|bronce\s+final/i, -1100],
  [/edad\s+del\s+bronce/i, -2000],
  [/edad\s+del\s+hierro/i, -750],
  [/woodland|hopewell/i, -200],
  [/antig[uü]edad|cl[aá]sic/i, -300],
  [/edad\s+media|medieval/i, 1100],
  [/renacimiento/i, 1500],
  [/barroco/i, 1650],
  [/ilustraci[oó]n/i, 1760],
  [/thule|edad\s+moderna/i, 1550],
  [/siglo\s+xix/i, 1850],
  [/siglo\s+xx\b/i, 1950],
  [/siglo\s+xxi|contempor[aá]ne|presente/i, 2025]
];

/**
 * Clave de orden cronológico ascendente (más antiguo → más reciente):
 * Prioriza la historia editorial (obra ancla) sobre el año de nacimiento:
 * 1) `anio_obra_ancla` si viene enriquecido, o `year_start` numérico (en D1 guarda el año de la obra ancla).
 * 2) Año dentro de paréntesis en `epoch` (ej. "(Worlds in Collision, 1950)" -> 1950).
 * 3) Primer año numérico de `epoch` (soporta a. C. / BCE como negativo).
 * 4) Período textual histórico ("Presente" -> 2025).
 * 5) Sin fecha ni período reconocible -> 99999 (orden alfabético al final).
 */
export function extractChronoSortKey(node: BentoNode): number {
  const obraAncla = (node as any).anio_obra_ancla;
  if (typeof obraAncla === 'number' && Number.isFinite(obraAncla)) {
    return obraAncla;
  }
  if (typeof node.year_start === 'number' && Number.isFinite(node.year_start)) {
    return node.year_start;
  }
  const ep = String(node.epoch || '').trim();
  if (ep) {
    const parenMatch = ep.match(/\([^)]*?(\d{3,4})[^)]*\)/);
    if (parenMatch) return parseInt(parenMatch[1], 10);
    const bceMatch = ep.match(/(-?\d{1,4})\s*(a\.?\s*c\.?|bce)/i);
    if (bceMatch) return -Math.abs(parseInt(bceMatch[1], 10));
    const firstYearMatch = ep.match(/\b(\d{3,4})\b/);
    if (firstYearMatch) return parseInt(firstYearMatch[1], 10);
    for (const [rx, approx] of PERIOD_CHRONO_MAP) {
      if (rx.test(ep)) return approx;
    }
  }
  return 99999;
}

function makeCurve(sx: number, sy: number, tx: number, ty: number): { path: string; midX: number; midY: number } {
  const midX = (sx + tx) / 2;
  const midY = (sy + ty) / 2;
  return {
    path: `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ty}, ${tx} ${ty}`,
    midX,
    midY
  };
}

export function computeMindmapLayout(
  hubs: BentoHub[],
  nodes: BentoNode[],
  edges: BentoEdge[],
  collapsedIds: Set<string>,
  activeHubId?: string,
  subLayout: MindmapSubLayout = 'compact',
  options?: { hideEmptyHubs?: boolean; hasActiveFilters?: boolean }
): { visualNodes: VisualNode[]; visualEdges: VisualEdge[]; clusterContainers: ClusterContainer[] } {
  const visualNodes: VisualNode[] = [];
  const visualEdges: VisualEdge[] = [];
  const clusterContainers: ClusterContainer[] = [];

  const targetHubs = activeHubId ? hubs.filter((h) => h.id === activeHubId) : hubs;
  const rootId = 'root-tgp';
  const isRootCollapsed = collapsedIds.has(rootId);

  const NODE_W = 248;
  const NODE_H = 66;
  const HUB_W = 244;
  const HUB_H = 66;
  const COL_GAP = 32;
  const ROW_GAP = 38;

  // Mapear hijos por hub (soporta tanto hub_id directo como relación M:N en hub_ids)
  // Orden cronológico ascendente dentro de cada grupo (más antiguo arriba/izquierda → más reciente abajo/derecha)
  const hubNodesMap = new Map<string, BentoNode[]>();
  const assignedIds = new Set<string>();
  for (const h of targetHubs) {
    const matched = nodes
      .filter(
        (n) =>
          !assignedIds.has(n.id) &&
          (n.hub_id === h.id || (Array.isArray(n.hub_ids) && n.hub_ids.includes(h.id)))
      )
      .sort((a, b) => {
        const ka = extractChronoSortKey(a);
        const kb = extractChronoSortKey(b);
        if (ka !== kb) return ka - kb;
        return a.label.localeCompare(b.label, 'es');
      });
    matched.forEach((n) => assignedIds.add(n.id));
    hubNodesMap.set(h.id, matched);
  }

  // Si hay filtros activos y el usuario eligió ocultar resto, omitir hubs con 0 nodos visibles
  const visibleHubs =
    options?.hasActiveFilters && options?.hideEmptyHubs
      ? targetHubs.filter((h) => (hubNodesMap.get(h.id)?.length || 0) > 0)
      : targetHubs;

  // Nodos huérfanos o sin hub coincidente
  const orphanNodes = nodes.filter((n) => !assignedIds.has(n.id));

  const rootNode: VisualNode = {
    id: rootId,
    label: activeHubId ? targetHubs[0]?.title || 'Cosmos TGP' : 'Cosmos TGP',
    type: 'root',
    epoch: `${nodes.length} nodos · ${targetHubs.length} ejes`,
    summary: 'Archivo y Ontología de The Great Puzzle Project',
    x: 60,
    y: 0,
    width: 224,
    height: 62,
    hasChildren: targetHubs.length > 0,
    isCollapsed: isRootCollapsed
  };

  if (subLayout === 'bento') {
    // ── LAYOUT GRILLA BENTO: Contenedores modulares en 2 columnas balanceadas ──
    const CONTAINER_PAD = 22;
    const HEADER_H = 54;
    const BENTO_COLS = visibleHubs.length <= 2 ? 1 : 2;
    const colY = new Array(BENTO_COLS).fill(40);
    const colWidth = NODE_W * 2 + COL_GAP + CONTAINER_PAD * 2 + 24;

    visibleHubs.forEach((hub, hIdx) => {
      const color = CLUSTER_PALETTE[hIdx % CLUSTER_PALETTE.length];
      const children = hubNodesMap.get(hub.id) || [];
      const isCollapsed = collapsedIds.has(hub.id);
      const col = colY.indexOf(Math.min(...colY));
      const boxX = 40 + col * (colWidth + 36);
      const boxY = colY[col];

      const hubVn: VisualNode = {
        id: hub.id,
        label: hub.title,
        type: 'hub',
        epoch: hub.era,
        summary: hub.description,
        imageUrl: hub.cover_image_url,
        x: boxX + CONTAINER_PAD,
        y: boxY + CONTAINER_PAD,
        width: colWidth - CONTAINER_PAD * 2,
        height: 54,
        hasChildren: children.length > 0,
        isCollapsed,
        rawHub: hub
      };
      visualNodes.push(hubVn);

      let boxH = CONTAINER_PAD * 2 + 54;
      if (!isCollapsed && children.length > 0) {
        const innerCols = children.length > 10 ? 3 : 2;
        const cardW = Math.floor((colWidth - CONTAINER_PAD * 2 - COL_GAP * (innerCols - 1)) / innerCols);
        const rows = Math.ceil(children.length / innerCols);
        children.forEach((n, i) => {
          const r = Math.floor(i / innerCols);
          const c = i % innerCols;
          const nx = boxX + CONTAINER_PAD + c * (cardW + COL_GAP);
          const ny = boxY + CONTAINER_PAD + HEADER_H + 14 + r * (NODE_H + ROW_GAP);
          visualNodes.push({
            id: n.id,
            label: n.label,
            type: (n.type as any) || 'autor',
            epoch: n.epoch,
            summary: n.summary,
            imageUrl: n.primary_image_url,
            x: nx,
            y: ny,
            width: cardW,
            height: NODE_H,
            hasChildren: false,
            isCollapsed: false,
            hubId: hub.id,
            rawNode: n
          });
        });
        boxH = CONTAINER_PAD * 2 + HEADER_H + 14 + rows * (NODE_H + ROW_GAP) - ROW_GAP;
      }

      clusterContainers.push({
        id: `cluster-${hub.id}`,
        title: hub.title,
        era: hub.era,
        color,
        x: boxX,
        y: boxY,
        width: colWidth,
        height: boxH,
        count: children.length
      });

      colY[col] += boxH + 34;
    });
  } else if (subLayout === 'radial') {
    // ── LAYOUT RADIAL POR CLÚSTER: Ejes en corona + abanico compacto ──
    const cx = 900;
    const cy = 650;
    rootNode.x = cx - rootNode.width / 2;
    rootNode.y = cy - rootNode.height / 2;
    visualNodes.push(rootNode);

    if (!isRootCollapsed) {
      const hubRadius = targetHubs.length <= 3 ? 320 : 440;
      targetHubs.forEach((hub, hIdx) => {
        const color = CLUSTER_PALETTE[hIdx % CLUSTER_PALETTE.length];
        const angle = (2 * Math.PI * hIdx) / Math.max(1, targetHubs.length) - Math.PI / 2;
        const hx = cx + Math.cos(angle) * hubRadius - HUB_W / 2;
        const hy = cy + Math.sin(angle) * hubRadius - HUB_H / 2;
        const children = hubNodesMap.get(hub.id) || [];
        const isCollapsed = collapsedIds.has(hub.id);

        const hubVn: VisualNode = {
          id: hub.id,
          label: hub.title,
          type: 'hub',
          epoch: hub.era,
          summary: hub.description,
          imageUrl: hub.cover_image_url,
          x: hx,
          y: hy,
          width: HUB_W,
          height: HUB_H,
          hasChildren: children.length > 0,
          isCollapsed,
          rawHub: hub
        };
        visualNodes.push(hubVn);

        const rCurve = makeCurve(cx, cy, hx + HUB_W / 2, hy + HUB_H / 2);
        visualEdges.push({
          id: `edge-${rootId}-${hub.id}`,
          sourceId: rootId,
          targetId: hub.id,
          sourceX: cx,
          sourceY: cy,
          targetX: hx + HUB_W / 2,
          targetY: hy + HUB_H / 2,
          ...rCurve,
          label: hub.era || 'Eje'
        });

        if (!isCollapsed && children.length > 0) {
          const cols = children.length > 6 ? 2 : 1;
          const rows = Math.ceil(children.length / cols);
          const dirX = Math.cos(angle) >= 0 ? 1 : -1;
          const baseX = dirX > 0 ? hx + HUB_W + 64 : hx - 64 - (cols * NODE_W + (cols - 1) * COL_GAP);
          const totalH = rows * NODE_H + (rows - 1) * ROW_GAP;
          const baseY = hy + HUB_H / 2 - totalH / 2;

          let minX = Math.min(hx, baseX);
          let minY = Math.min(hy, baseY);
          let maxX = Math.max(hx + HUB_W, baseX + cols * NODE_W + (cols - 1) * COL_GAP);
          let maxY = Math.max(hy + HUB_H, baseY + totalH);

          children.forEach((n, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const nx = baseX + c * (NODE_W + COL_GAP);
            const ny = baseY + r * (NODE_H + ROW_GAP);
            visualNodes.push({
              id: n.id,
              label: n.label,
              type: (n.type as any) || 'autor',
              epoch: n.epoch,
              summary: n.summary,
              imageUrl: n.primary_image_url,
              x: nx,
              y: ny,
              width: NODE_W,
              height: NODE_H,
              hasChildren: false,
              isCollapsed: false,
              hubId: hub.id,
              rawNode: n
            });
            const sx = dirX > 0 ? hx + HUB_W : hx;
            const sy = hy + HUB_H / 2;
            const tx = dirX > 0 ? nx : nx + NODE_W;
            const ty = ny + NODE_H / 2;
            visualEdges.push({
              id: `edge-${hub.id}-${n.id}`,
              sourceId: hub.id,
              targetId: n.id,
              sourceX: sx,
              sourceY: sy,
              targetX: tx,
              targetY: ty,
              ...makeCurve(sx, sy, tx, ty),
              label: ''
            });
          });

          clusterContainers.push({
            id: `cluster-${hub.id}`,
            title: hub.title,
            era: hub.era,
            color,
            x: minX - 18,
            y: minY - 34,
            width: maxX - minX + 36,
            height: maxY - minY + 52,
            count: children.length
          });
        }
      });
    }
  } else {
    // ── LAYOUT ÁRBOL COMPACTO (Híbrido: multi-columna 2–3 cols si >6 hijos + contenedor de clúster) ──
    const HUB_X = 350;
    const CHILD_X = 660;
    let cursorY = 48;
    const hubCenters: number[] = [];

    if (!isRootCollapsed) {
      targetHubs.forEach((hub, hIdx) => {
        const color = CLUSTER_PALETTE[hIdx % CLUSTER_PALETTE.length];
        const children = hubNodesMap.get(hub.id) || [];
        const isCollapsed = collapsedIds.has(hub.id);

        // Si tiene >6 hijos -> grilla de 2 columnas (o 3 si >14) para eliminar columnas interminables
        const cols = isCollapsed || children.length === 0 ? 0 : children.length > 14 ? 3 : children.length > 6 ? 2 : 1;
        const rows = cols > 0 ? Math.ceil(children.length / cols) : 1;
        const blockH = Math.max(HUB_H, rows * NODE_H + Math.max(0, rows - 1) * ROW_GAP);

        const blockTop = cursorY;
        const hubY = blockTop + (blockH - HUB_H) / 2;
        hubCenters.push(hubY + HUB_H / 2);

        const hubVn: VisualNode = {
          id: hub.id,
          label: hub.title,
          type: 'hub',
          epoch: hub.era,
          summary: hub.description,
          imageUrl: hub.cover_image_url,
          x: HUB_X,
          y: hubY,
          width: HUB_W,
          height: HUB_H,
          hasChildren: children.length > 0,
          isCollapsed,
          rawHub: hub
        };
        visualNodes.push(hubVn);

        if (!isCollapsed && children.length > 0) {
          children.forEach((n, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const nx = CHILD_X + c * (NODE_W + COL_GAP);
            const ny = blockTop + r * (NODE_H + ROW_GAP);
            visualNodes.push({
              id: n.id,
              label: n.label,
              type: (n.type as any) || 'autor',
              epoch: n.epoch,
              summary: n.summary,
              imageUrl: n.primary_image_url,
              x: nx,
              y: ny,
              width: NODE_W,
              height: NODE_H,
              hasChildren: false,
              isCollapsed: false,
              hubId: hub.id,
              rawNode: n
            });

            // Solo trazamos arista directa al padre en la 1ra columna (o todas si 1 col) para reducir ruido visual
            if (c === 0) {
              const sx = hubVn.x + hubVn.width;
              const sy = hubVn.y + hubVn.height / 2;
              const tx = nx;
              const ty = ny + NODE_H / 2;
              visualEdges.push({
                id: `edge-${hub.id}-${n.id}`,
                sourceId: hub.id,
                targetId: n.id,
                sourceX: sx,
                sourceY: sy,
                targetX: tx,
                targetY: ty,
                ...makeCurve(sx, sy, tx, ty),
                label: ''
              });
            }
          });

          const containerW = CHILD_X + cols * NODE_W + (cols - 1) * COL_GAP - HUB_X + 36;
          clusterContainers.push({
            id: `cluster-${hub.id}`,
            title: hub.title,
            era: hub.era,
            color,
            x: HUB_X - 18,
            y: blockTop - 32,
            width: containerW,
            height: blockH + 48,
            count: children.length
          });
        }

        cursorY += blockH + (isCollapsed ? 28 : 74);
      });
    }

    // Centrar verticalmente la Raíz respecto a los Hubs visibles
    rootNode.y =
      hubCenters.length > 0
        ? (Math.min(...hubCenters) + Math.max(...hubCenters)) / 2 - rootNode.height / 2
        : 120;
    visualNodes.unshift(rootNode);

    // Conectar Raíz -> cada Hub visible
    if (!isRootCollapsed) {
      for (const vn of visualNodes) {
        if (vn.type !== 'hub') continue;
        const sx = rootNode.x + rootNode.width;
        const sy = rootNode.y + rootNode.height / 2;
        const tx = vn.x;
        const ty = vn.y + vn.height / 2;
        visualEdges.push({
          id: `edge-${rootId}-${vn.id}`,
          sourceId: rootId,
          targetId: vn.id,
          sourceX: sx,
          sourceY: sy,
          targetX: tx,
          targetY: ty,
          ...makeCurve(sx, sy, tx, ty),
          label: vn.epoch || ''
        });
      }
    }
  }

  // Enlaces historiográficos reales entre nodos visibles
  const nodePosMap = new Map<string, VisualNode>();
  for (const vn of visualNodes) nodePosMap.set(vn.id, vn);

  for (const e of edges) {
    if (e.source_id === e.target_id) continue;
    const src = nodePosMap.get(e.source_id);
    const dst = nodePosMap.get(e.target_id);
    if (!src || !dst) continue;
    const sx = src.x + src.width / 2;
    const sy = src.y + src.height / 2;
    const tx = dst.x + dst.width / 2;
    const ty = dst.y + dst.height / 2;
    visualEdges.push({
      id: e.id,
      sourceId: e.source_id,
      targetId: e.target_id,
      sourceX: sx,
      sourceY: sy,
      targetX: tx,
      targetY: ty,
      ...makeCurve(sx, sy, tx, ty),
      label: e.relation_label,
      bookTitle: e.book_or_source_title,
      bookImageUrl: e.edge_image_url,
      evidenceNote: e.evidence_note,
      rawEdge: e
    });
  }

  // Si hubiera nodos huérfanos en vista global sin hub asignado, los colocamos ordenados abajo
  if (orphanNodes.length > 0 && !isRootCollapsed && subLayout === 'compact') {
    const maxY = visualNodes.reduce((m, n) => Math.max(m, n.y + n.height), 120) + 60;
    orphanNodes.forEach((n, i) => {
      const c = i % 3;
      const r = Math.floor(i / 3);
      visualNodes.push({
        id: n.id,
        label: n.label,
        type: (n.type as any) || 'autor',
        epoch: n.epoch,
        summary: n.summary,
        imageUrl: n.primary_image_url,
        x: 660 + c * (NODE_W + COL_GAP),
        y: maxY + r * (NODE_H + ROW_GAP),
        width: NODE_W,
        height: NODE_H,
        hasChildren: false,
        isCollapsed: false,
        rawNode: n
      });
    });
  }

  return { visualNodes, visualEdges, clusterContainers };
}
