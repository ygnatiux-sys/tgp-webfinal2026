/**
 * src/scripts/tesinas/miniGraph.ts
 * Visualización del subgrafo SVG y relaciones con codificación de colores canónicos
 */
import { escapeHtml } from './markdownParser';

export const CATEGORY_COLORS: Record<string, { color: string; dash?: string; label: string }> = {
  CRUCE_IA: { color: '#2DD4BF', dash: '5 3', label: '⚡ Cruce / Puente IA' },
  FILIACION: { color: '#E5C158', label: '🟡 Filiación' },
  TENSION: { color: '#F87171', label: '🔴 Tensión / Refutación' },
  RED_SOCIAL: { color: '#60A5FA', label: '🔵 Red Social' },
  PRODUCCION: { color: '#C084FC', label: '🟣 Producción / Síntesis' },
  ESTRUCTURAL: { color: '#8E939B', dash: '3 3', label: '⚪ Estructural' }
};

export function renderMiniGraph(
  svg: SVGSVGElement | null,
  tooltip: HTMLElement | null,
  state: any,
  onNodeClick: (nodeId: string, nodeObj?: any) => void
) {
  if (!svg) return;

  const width = svg.clientWidth || 380;
  const height = svg.clientHeight || 240;
  const nodes = (state.thesisNodes || []).slice(0, 20);
  if (nodes.length === 0) {
    svg.innerHTML = '';
    return;
  }

  const cx = width / 2;
  const cy = height / 2;
  const rx = Math.max(90, width / 2 - 48);
  const ry = Math.max(68, height / 2 - 34);

  const posMap = new Map<string, { x: number; y: number; node: any }>();
  nodes.forEach((n: any, idx: number) => {
    const angle = (idx / nodes.length) * Math.PI * 2 - Math.PI / 2;
    posMap.set(n.id, {
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
      node: n
    });
  });

  const edgesHtml = (state.thesisEdges || [])
    .map((e: any) => {
      const s = posMap.get(e.source_id);
      const t = posMap.get(e.target_id);
      if (!s || !t) return '';
      const catMeta = CATEGORY_COLORS[e.category] || CATEGORY_COLORS.FILIACION;
      const isCruce = e.category === 'CRUCE_IA';
      const dashAttr = catMeta.dash ? `stroke-dasharray="${catMeta.dash}"` : '';
      return `
        <line
          x1="${s.x.toFixed(1)}"
          y1="${s.y.toFixed(1)}"
          x2="${t.x.toFixed(1)}"
          y2="${t.y.toFixed(1)}"
          stroke="${catMeta.color}"
          stroke-width="${isCruce ? 2.4 : 1.4}"
          stroke-opacity="${isCruce ? 0.95 : 0.65}"
          ${dashAttr}
          data-edge-info="${escapeHtml(`${catMeta.label}: ${e.source_label} → ${e.target_label} (${e.relation_label || e.relation_type})`)}"
          class="mini-edge cursor-pointer"
        />
      `;
    })
    .join('');

  const nodesHtml = Array.from(posMap.entries())
    .map(([id, p]) => {
      const isSelected = state.selectedNodeFilter === id;
      const shortName = (p.node.label || id).split(' ').slice(-1)[0];
      return `
        <g data-mini-node="${id}" class="cursor-pointer">
          <circle
            cx="${p.x.toFixed(1)}"
            cy="${p.y.toFixed(1)}"
            r="${isSelected ? 9 : 6}"
            fill="${isSelected ? '#2DD4BF' : '#1E222A'}"
            stroke="${isSelected ? '#FFFFFF' : '#E5C158'}"
            stroke-width="1.8"
          />
          <text
            x="${p.x.toFixed(1)}"
            y="${(p.y + 15).toFixed(1)}"
            text-anchor="middle"
            fill="#E3E5E8"
            font-size="9"
          >${escapeHtml(shortName)}</text>
        </g>
      `;
    })
    .join('');

  svg.innerHTML = edgesHtml + nodesHtml;

  svg.querySelectorAll<SVGElement>('[data-mini-node]').forEach((el) => {
    el.addEventListener('click', () => {
      const nid = el.getAttribute('data-mini-node');
      if (!nid) return;
      const nObj = posMap.get(nid)?.node;
      onNodeClick(nid, nObj);
    });
  });

  svg.querySelectorAll<SVGLineElement>('.mini-edge').forEach((line) => {
    line.addEventListener('mouseenter', () => {
      const info = line.getAttribute('data-edge-info');
      if (tooltip && info) {
        tooltip.textContent = info;
        tooltip.classList.remove('hidden');
      }
    });
    line.addEventListener('mouseleave', () => {
      tooltip?.classList.add('hidden');
    });
  });
}

