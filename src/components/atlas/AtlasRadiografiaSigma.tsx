// src/components/atlas/AtlasRadiografiaSigma.tsx
// Vista 5 — Radiografía Panorámica Multi-Mapa en Sigma.js + Graphology
// Combina Mapa #8 + Mapa #9 + 3 nodos puente de grafo.thegreatpuzzleproject.com
// y calcula centralidad real para destacar visualmente las bisagras históricas (1453, 1492, 1494).

import React, { useEffect, useRef, useMemo } from 'react';
import Graph from 'graphology';
import Sigma from 'sigma';
import type { AtlasCardNode, AtlasCausalEdge } from '../visual-core/CausalFlowCanvas';

const GRAFO_BRIDGES = [
  { id: 'bridge-toledo', label: 'Grafo · Escuela de Toledo (s. XIII)', target: 'carabela-astrolabio', color: '#A8C7FA' },
  { id: 'bridge-mayapan', label: 'Grafo · Liga de Mayapán (Yucatán)', target: 'imperio-mexica', color: '#58B99D' },
  { id: 'bridge-utopias', label: 'Grafo · Utopías y Hermetismo (s. XVI)', target: 'tratado-tordesillas-1494', color: '#C084FC' }
];

interface Props {
  cards: AtlasCardNode[];
  edges: AtlasCausalEdge[];
}

export const AtlasRadiografiaSigma: React.FC<Props> = ({ cards, edges }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  const ranking = useMemo(() => {
    const g = new Graph();
    cards.forEach((c) => g.addNode(c.id, { label: `${c.year} · ${c.title}` }));
    GRAFO_BRIDGES.forEach((b) => g.addNode(b.id, { label: b.label }));
    edges.forEach((e) => {
      if (g.hasNode(e.source) && g.hasNode(e.target) && !g.hasEdge(e.source, e.target)) {
        g.addEdge(e.source, e.target);
      }
    });
    GRAFO_BRIDGES.forEach((b) => {
      if (g.hasNode(b.id) && g.hasNode(b.target) && !g.hasEdge(b.id, b.target)) {
        g.addEdge(b.id, b.target);
      }
    });
    return g
      .nodes()
      .map((id) => ({ id, label: String(g.getNodeAttribute(id, 'label')), degree: g.degree(id) }))
      .sort((a, b) => b.degree - a.degree)
      .slice(0, 6);
  }, [cards, edges]);

  useEffect(() => {
    if (!hostRef.current) return;
    const g = new Graph();
    const total = cards.length + GRAFO_BRIDGES.length;

    cards.forEach((c, idx) => {
      const angle = (idx / total) * Math.PI * 2;
      const radius = c.phase === 'hito' ? 0.55 : 1.15;
      g.addNode(c.id, {
        label: `${c.year} · ${c.title}`,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        size: 8,
        color: c.phase === 'hito' ? '#DFBE82' : c.track === 'america' ? '#58B99D' : '#A8C7FA'
      });
    });

    GRAFO_BRIDGES.forEach((b, i) => {
      const angle = ((cards.length + i) / total) * Math.PI * 2;
      g.addNode(b.id, {
        label: b.label,
        x: Math.cos(angle) * 1.55,
        y: Math.sin(angle) * 1.55,
        size: 9,
        color: b.color
      });
    });

    edges.forEach((e) => {
      if (g.hasNode(e.source) && g.hasNode(e.target) && !g.hasEdge(e.source, e.target)) {
        g.addEdge(e.source, e.target, { color: 'rgba(223,190,130,0.32)', size: 1.4 });
      }
    });
    GRAFO_BRIDGES.forEach((b) => {
      if (g.hasNode(b.id) && g.hasNode(b.target) && !g.hasEdge(b.id, b.target)) {
        g.addEdge(b.id, b.target, { color: 'rgba(168,199,250,0.45)', size: 1.6 });
      }
    });

    // Escalar tamaño visual por centralidad de grado real
    g.forEachNode((id) => {
      const deg = g.degree(id);
      g.setNodeAttribute(id, 'size', Math.min(24, 6 + deg * 3.2));
    });

    const renderer = new Sigma(g, hostRef.current, {
      renderLabels: true,
      labelColor: { color: '#E6E1D6' },
      labelSize: 11,
      defaultEdgeColor: 'rgba(223,190,130,0.3)'
    });

    return () => renderer.kill();
  }, [cards, edges]);

  return (
    <div className="w-full h-full overflow-y-auto bg-[#141518] text-[#E6E1D6] p-6">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl bg-[#1B1C20] border border-[#E6E1D6]/10 p-5 space-y-3">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[#DFBE82]">
            Vista 5 · Sigma.js + Graphology · Radiografía Panorámica (Mapa #8 + #9 + 3 Puentes Grafo)
          </div>
          <div ref={hostRef} className="w-full h-[460px] rounded-xl bg-[#111216] border border-white/6" />
        </div>

        <div className="rounded-2xl bg-[#1B1C20] border border-[#E6E1D6]/10 p-5 space-y-4">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[#DFBE82]">
            Nodos Bisagra por Centralidad Real
          </div>
          <p className="text-xs text-[#ABA69B] leading-relaxed">
            Cuanto mayor el grado de conexión, más decisivo es ese hito como bisagra entre tradiciones y mapas.
          </p>
          <ol className="space-y-2">
            {ranking.map((item, idx) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#141518] border border-white/8 text-xs"
              >
                <span className="truncate text-[#F2EDE4]">
                  <span className="font-mono text-[#DFBE82] mr-1.5">#{idx + 1}</span>
                  {item.label}
                </span>
                <span className="font-mono text-[10.5px] text-[#DFBE82] shrink-0">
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
