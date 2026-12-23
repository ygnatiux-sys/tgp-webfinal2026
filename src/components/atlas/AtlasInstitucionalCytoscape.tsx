// src/components/atlas/AtlasInstitucionalCytoscape.tsx
// Vista 4 — Cytoscape.js:
// (a) Árbol institucional colonial (Corona -> Consejo/Casa -> Virreinatos -> Audiencias -> Intendencias)
// (b) Ruta causal más corta (Dijkstra) entre dos hitos del Mapa #8/#9

import React, { useEffect, useRef, useState } from 'react';
import cytoscape from 'cytoscape';
import type { AtlasCardNode, AtlasCausalEdge } from '../visual-core/CausalFlowCanvas';
import { ATLAS_THEME_EVENT, getAtlasTheme, type AtlasTheme } from '../../lib/atlasTheme';

const INSTITUTIONAL_ELEMENTS = [
  { data: { id: 'corona', label: 'Corona de Castilla' } },
  { data: { id: 'consejo', label: 'Consejo de Indias (1524)' } },
  { data: { id: 'casa', label: 'Casa de Contratación (1503)' } },
  { data: { id: 'ne', label: 'Virreinato de Nueva España (1535)' } },
  { data: { id: 'peru', label: 'Virreinato del Perú (1542)' } },
  { data: { id: 'audiencias', label: 'Reales Audiencias (Charcas, Lima, México)' } },
  { data: { id: 'riodelaplata', label: 'Virreinato del Río de la Plata (1776)' } },
  { data: { id: 'intendencias', label: 'Intendencias Borbónicas (1782)' } },
  { data: { source: 'corona', target: 'consejo' } },
  { data: { source: 'corona', target: 'casa' } },
  { data: { source: 'consejo', target: 'ne' } },
  { data: { source: 'consejo', target: 'peru' } },
  { data: { source: 'peru', target: 'audiencias' } },
  { data: { source: 'peru', target: 'riodelaplata' } },
  { data: { source: 'riodelaplata', target: 'intendencias' } }
];

interface Props {
  cards: AtlasCardNode[];
  edges: AtlasCausalEdge[];
}

export const AtlasInstitucionalCytoscape: React.FC<Props> = ({ cards, edges }) => {
  const treeRef = useRef<HTMLDivElement | null>(null);
  const [fromId, setFromId] = useState<string>('constantinopla-1453');
  const [toId, setToId] = useState<string>('corsarios-caribe');
  const [shortestPath, setShortestPath] = useState<string[]>([]);
  const [theme, setTheme] = useState<AtlasTheme>(() => getAtlasTheme());

  useEffect(() => {
    const onTheme = (e: Event) => {
      const next = (e as CustomEvent<AtlasTheme>).detail || getAtlasTheme();
      setTheme(next);
    };
    window.addEventListener(ATLAS_THEME_EVENT, onTheme);
    return () => window.removeEventListener(ATLAS_THEME_EVENT, onTheme);
  }, []);

  useEffect(() => {
    if (!treeRef.current) return;
    const isLight = theme === 'light';
    const cy = cytoscape({
      container: treeRef.current,
      elements: INSTITUTIONAL_ELEMENTS,
      style: [
        {
          selector: 'node',
          style: {
            'background-color': isLight ? '#FFFFFF' : '#1E1F20',
            'border-color': isLight ? '#3B6FD8' : '#A8C7FA',
            'border-width': 1.5,
            color: isLight ? '#1B1F23' : '#F1F3F4',
            label: 'data(label)',
            'text-valign': 'center',
            'text-halign': 'center',
            'font-size': 11,
            width: 175,
            height: 44,
            shape: 'round-rectangle',
            'text-wrap': 'wrap',
            'text-max-width': '160px'
          }
        },
        {
          selector: 'edge',
          style: {
            width: 1.6,
            'line-color': isLight ? 'rgba(59,111,216,0.52)' : 'rgba(168,199,250,0.55)',
            'target-arrow-color': isLight ? '#3B6FD8' : '#A8C7FA',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier'
          }
        }
      ],
      layout: {
        name: 'breadthfirst',
        directed: true,
        roots: '#corona',
        padding: 24,
        spacingFactor: 1.25
      }
    });
    return () => cy.destroy();
  }, [theme]);

  const computeShortestPath = () => {
    const cy = cytoscape({
      headless: true,
      elements: [
        ...cards.map((c) => ({ data: { id: c.id, label: c.title } })),
        ...edges.map((e, i) => ({ data: { id: `e${i}`, source: e.source, target: e.target, label: e.label } }))
      ]
    });
    const dijkstra = cy.elements().dijkstra(`#${fromId}`, () => 1, true);
    const pathNodes = dijkstra.pathTo(cy.$(`#${toId}`)).nodes().map((n) => n.data('label'));
    cy.destroy();
    setShortestPath(pathNodes.length > 1 ? pathNodes : []);
  };

  useEffect(() => {
    computeShortestPath();
  }, [fromId, toId]);

  return (
    <div className="w-full h-full overflow-y-auto bg-[var(--atlas-bg)] text-[var(--atlas-text)] pt-16 sm:pt-18 px-6 pb-6">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Árbol institucional colonial */}
        <div className="lg:col-span-2 rounded-2xl bg-[var(--atlas-surface)] border border-[var(--atlas-border)] p-5 flex flex-col gap-3">
          <div className="text-[11px] font-['Plus_Jakarta_Sans',sans-serif] uppercase tracking-[0.18em] text-[var(--atlas-accent)] font-semibold">
            Desdoblamiento institucional
          </div>
          <div ref={treeRef} className="w-full h-[460px] rounded-xl bg-[var(--atlas-bg-elevated)] border border-[var(--atlas-border)]" />
        </div>

        {/* Auditoría de ruta causal más corta */}
        <div className="rounded-2xl bg-[var(--atlas-surface)] border border-[var(--atlas-border)] p-5 space-y-4">
          <div className="text-[11px] font-['Plus_Jakarta_Sans',sans-serif] uppercase tracking-[0.18em] text-[var(--atlas-accent)] font-semibold">
            Cadena causal más corta
          </div>
          <p className="text-xs text-[var(--atlas-muted)] leading-relaxed">
            Calculá la cadena causal mínima entre dos hitos reales del Mapa #8 y Mapa #9.
          </p>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase text-[var(--atlas-muted)]">Hito origen</span>
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="w-full rounded-lg bg-[var(--atlas-bg-elevated)] border border-[var(--atlas-border-strong)] px-2.5 py-2 text-[var(--atlas-text-strong)]"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.year} · {c.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase text-[var(--atlas-muted)]">Hito destino</span>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="w-full rounded-lg bg-[var(--atlas-bg-elevated)] border border-[var(--atlas-border-strong)] px-2.5 py-2 text-[var(--atlas-text-strong)]"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.year} · {c.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="pt-3 border-t border-[var(--atlas-border)] space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--atlas-muted)]">
              Secuencia encontrada ({shortestPath.length ? `${shortestPath.length - 1} saltos` : 'Sin ruta dirigida'})
            </div>
            {shortestPath.length > 0 ? (
              <ol className="space-y-2">
                {shortestPath.map((step, idx) => (
                  <li
                    key={`${step}-${idx}`}
                    className="px-3 py-2 rounded-lg bg-[var(--atlas-bg-elevated)] border border-[var(--atlas-accent-border)] text-xs text-[var(--atlas-text-strong)]"
                  >
                    <span className="font-mono text-[var(--atlas-accent)] mr-2">0{idx + 1}.</span>
                    {step}
                  </li>
                ))}
              </ol>
            ) : (
              <div className="text-xs text-[var(--atlas-muted)]">
                No existe un camino causal dirigido en ese sentido (probá invertir origen y destino).
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
