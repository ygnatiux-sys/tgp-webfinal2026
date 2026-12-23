// src/components/atlas/AtlasRadiografiaSigma.tsx
// Red panorámica de vínculos y centralidad histórica de la sala.
// Aislada en atlas.* (sin nodos puente externos hacia grafo.*), paleta Material oscuro + ámbar.

import React, { useEffect, useRef, useMemo } from 'react';
import Graph from 'graphology';
import Sigma from 'sigma';
import type { AtlasCardNode, AtlasCausalEdge } from '../visual-core/CausalFlowCanvas';

interface Props {
  cards: AtlasCardNode[];
  edges: AtlasCausalEdge[];
}

export const AtlasRadiografiaSigma: React.FC<Props> = ({ cards, edges }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  const ranking = useMemo(() => {
    const g = new Graph();
    cards.forEach((c) => g.addNode(c.id, { label: `${c.year} · ${c.title}` }));
    edges.forEach((e) => {
      if (g.hasNode(e.source) && g.hasNode(e.target) && !g.hasEdge(e.source, e.target)) {
        g.addEdge(e.source, e.target);
      }
    });
    return g
      .nodes()
      .map((id) => ({ id, label: String(g.getNodeAttribute(id, 'label')), degree: g.degree(id) }))
      .sort((a, b) => b.degree - a.degree)
      .slice(0, 6);
  }, [cards, edges]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    // Limpiar contenedor antes de inicializar (evita capas duplicadas en React StrictMode)
    container.innerHTML = '';

    const g = new Graph({ multi: false, allowSelfLoops: false });
    const total = Math.max(cards.length, 1);

    cards.forEach((c, idx) => {
      const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
      const radius = c.phase === 'hito' ? 1.1 : 2.3;
      g.addNode(c.id, {
        label: `${c.year} · ${c.title}`,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        size: 8,
        color: c.phase === 'hito' ? '#D4A359' : c.track === 'america' ? '#58B99D' : '#8AB4F8'
      });
    });

    edges.forEach((e) => {
      if (g.hasNode(e.source) && g.hasNode(e.target) && !g.hasEdge(e.source, e.target)) {
        g.addEdge(e.source, e.target, { color: '#4A4336', size: 1.5 });
      }
    });

    // Escalar tamaño visual por centralidad de grado real
    g.forEachNode((id) => {
      const deg = g.degree(id);
      g.setNodeAttribute(id, 'size', Math.min(20, 7 + deg * 2.4));
    });

    const renderer = new Sigma(g, container, {
      renderLabels: true,
      labelColor: { color: '#ECE8DF' },
      labelSize: 12,
      labelFont: 'Plus Jakarta Sans, system-ui, sans-serif',
      defaultEdgeColor: '#4A4336',
      stagePadding: 42
    });

    const rafId = window.requestAnimationFrame(() => {
      renderer.refresh();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.kill();
    };
  }, [cards, edges]);

  return (
    <div className="w-full h-full overflow-y-auto bg-[#0D0E10] text-[#ECE8DF] font-['Plus_Jakarta_Sans',sans-serif] p-6">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-[22px] bg-[#16171A] border border-white/[0.08] p-5 space-y-3">
          <div className="text-[11px] uppercase tracking-[0.18em] text-[#D4A359] font-semibold">
            Red panorámica de vínculos
          </div>
          <div
            ref={hostRef}
            className="relative w-full h-[460px] rounded-2xl bg-[#0D0E10] border border-white/[0.08] overflow-hidden"
          />
        </div>

        <div className="rounded-[22px] bg-[#16171A] border border-white/[0.08] p-5 space-y-4">
          <div className="text-[11px] uppercase tracking-[0.18em] text-[#D4A359] font-semibold">
            Nodos bisagra por centralidad
          </div>
          <p className="text-xs text-[#A5A39D] leading-relaxed">
            Cuanto mayor el número de vínculos directos, más decisivo es ese hito como punto de articulación de la sala.
          </p>
          <ol className="space-y-2">
            {ranking.map((item, idx) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0D0E10] border border-white/[0.08] text-xs"
              >
                <span className="truncate text-[#F5F2EB]">
                  <span className="text-[#D4A359] font-semibold mr-1.5">#{idx + 1}</span>
                  {item.label}
                </span>
                <span className="text-[11px] text-[#E0B066] font-medium shrink-0">
                  {item.degree} vínculos
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
};
