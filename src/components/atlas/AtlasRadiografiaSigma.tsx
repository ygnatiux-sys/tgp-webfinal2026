// src/components/atlas/AtlasRadiografiaSigma.tsx
// Red panorámica de vínculos y centralidad histórica en SVG puro + Graphology (cero WebGL).
// Paleta Material oscuro (#0D0E10 / #16171A) + acento ámbar (#D4A359).

import React, { useMemo, useState } from 'react';
import Graph from 'graphology';
import type { AtlasCardNode, AtlasCausalEdge } from '../visual-core/CausalFlowCanvas';

interface Props {
  cards: AtlasCardNode[];
  edges: AtlasCausalEdge[];
}

interface PositionedNode {
  id: string;
  label: string;
  shortLabel: string;
  yearLabel: string;
  degree: number;
  x: number;
  y: number;
  r: number;
  color: string;
  isHub: boolean;
}

const SVG_W = 640;
const SVG_H = 460;
const CX = SVG_W / 2;
const CY = SVG_H / 2;

export const AtlasRadiografiaSigma: React.FC<Props> = ({ cards, edges }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activeId = hoveredId || selectedId;

  const { nodes, links, ranking, neighborMap } = useMemo(() => {
    const g = new Graph({ multi: false, allowSelfLoops: false });
    cards.forEach((c) => {
      if (!g.hasNode(c.id)) {
        g.addNode(c.id, { card: c });
      }
    });
    edges.forEach((e) => {
      if (g.hasNode(e.source) && g.hasNode(e.target) && e.source !== e.target && !g.hasEdge(e.source, e.target)) {
        g.addEdge(e.source, e.target, { label: e.label });
      }
    });

    const nMap = new Map<string, Set<string>>();
    g.forEachNode((id) => {
      nMap.set(id, new Set(g.neighbors(id)));
    });

    const scored = cards
      .map((c) => ({
        card: c,
        degree: g.hasNode(c.id) ? g.degree(c.id) : 0
      }))
      .sort((a, b) => b.degree - a.degree);

    const maxDeg = Math.max(1, ...scored.map((s) => s.degree));
    const innerCount = Math.min(Math.max(3, Math.ceil(scored.length * 0.28)), 8, scored.length);
    const innerGroup = scored.slice(0, innerCount);
    const outerGroup = scored.slice(innerCount);

    const posMap = new Map<string, PositionedNode>();

    const placeRing = (group: typeof scored, radiusX: number, radiusY: number, isHubRing: boolean) => {
      const len = Math.max(group.length, 1);
      group.forEach(({ card, degree }, idx) => {
        const angle = (idx / len) * Math.PI * 2 - Math.PI / 2;
        const x = CX + Math.cos(angle) * radiusX;
        const y = CY + Math.sin(angle) * radiusY;
        const r = 6 + (degree / maxDeg) * 11;
        const color = isHubRing
          ? 'var(--atlas-accent)'
          : card.track === 'america'
            ? 'var(--atlas-sage)'
            : 'var(--atlas-lavender)';
        const yearLabel = card.year && card.year !== 0 ? String(card.year) : '';
        const cleanTitle = card.title.length > 26 ? `${card.title.slice(0, 24)}…` : card.title;
        posMap.set(card.id, {
          id: card.id,
          label: yearLabel ? `${yearLabel} · ${card.title}` : card.title,
          shortLabel: cleanTitle,
          yearLabel,
          degree,
          x,
          y,
          r,
          color,
          isHub: isHubRing
        });
      });
    };

    placeRing(innerGroup, outerGroup.length > 0 ? 115 : 155, outerGroup.length > 0 ? 88 : 125, true);
    if (outerGroup.length > 0) {
      placeRing(outerGroup, 245, 185, false);
    }

    const validLinks = edges
      .map((e, idx) => {
        const s = posMap.get(e.source);
        const t = posMap.get(e.target);
        if (!s || !t) return null;
        return { id: `svg-e-${idx}`, source: s, target: t, label: e.label };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const topRanking = scored.slice(0, 6).map(({ card, degree }) => ({
      id: card.id,
      label: card.year && card.year !== 0 ? `${card.year} · ${card.title}` : card.title,
      degree
    }));

    return {
      nodes: Array.from(posMap.values()),
      links: validLinks,
      ranking: topRanking,
      neighborMap: nMap
    };
  }, [cards, edges]);

  const activeNode = useMemo(
    () => nodes.find((n) => n.id === activeId) || null,
    [nodes, activeId]
  );

  const isHighlightedNode = (id: string) => {
    if (!activeId) return true;
    if (id === activeId) return true;
    return neighborMap.get(activeId)?.has(id) || false;
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-[var(--atlas-bg)] text-[var(--atlas-text)] font-['Plus_Jakarta_Sans',sans-serif] pt-16 sm:pt-18 px-5 sm:px-6 pb-6">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Lienzo SVG puro (cero WebGL, cero bloque sólido) */}
        <div className="lg:col-span-2 rounded-[22px] bg-[var(--atlas-surface)] border border-[var(--atlas-border)] p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] uppercase tracking-[0.18em] text-[var(--atlas-accent)] font-semibold">
              Red panorámica de vínculos
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[var(--atlas-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--atlas-accent)]" />
                Nodos bisagra
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--atlas-lavender)]" />
                Actores / Eje A
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--atlas-sage)]" />
                Obras / Eje B
              </span>
            </div>
          </div>

          <div
            className="relative w-full h-[460px] rounded-2xl bg-[var(--atlas-bg-elevated)] border border-[var(--atlas-border)] overflow-hidden select-none"
            onClick={() => setSelectedId(null)}
          >
            {nodes.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-xs text-[var(--atlas-muted)]">
                Esta sala aún no tiene vínculos cargados para graficar.
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                className="w-full h-full"
                role="img"
                aria-label="Red panorámica de vínculos históricos"
              >
                <ellipse
                  cx={CX}
                  cy={CY}
                  rx={115}
                  ry={88}
                  fill="none"
                  stroke="var(--atlas-border)"
                  strokeDasharray="3 5"
                />
                <ellipse
                  cx={CX}
                  cy={CY}
                  rx={245}
                  ry={185}
                  fill="none"
                  stroke="var(--atlas-border)"
                  strokeDasharray="3 6"
                />

                <g>
                  {links.map((lnk) => {
                    const touchesActive =
                      !activeId || lnk.source.id === activeId || lnk.target.id === activeId;
                    const mx = (lnk.source.x + lnk.target.x) / 2;
                    const my = (lnk.source.y + lnk.target.y) / 2;
                    const qx = mx + (CX - mx) * 0.14;
                    const qy = my + (CY - my) * 0.14;
                    return (
                      <path
                        key={lnk.id}
                        d={`M ${lnk.source.x} ${lnk.source.y} Q ${qx} ${qy} ${lnk.target.x} ${lnk.target.y}`}
                        fill="none"
                        stroke={activeId && touchesActive ? 'var(--atlas-accent)' : 'var(--atlas-muted)'}
                        strokeOpacity={!activeId ? 0.3 : touchesActive ? 0.85 : 0.1}
                        strokeWidth={activeId && touchesActive ? 1.8 : 1.1}
                        className="transition-all duration-200"
                      />
                    );
                  })}
                </g>

                <g>
                  {nodes.map((node) => {
                    const lit = isHighlightedNode(node.id);
                    const isFocused = activeId === node.id;
                    const showStaticLabel = node.isHub || isFocused || (activeId && lit);
                    return (
                      <g
                        key={node.id}
                        transform={`translate(${node.x}, ${node.y})`}
                        className="cursor-pointer transition-opacity duration-200"
                        style={{ opacity: lit ? 1 : 0.2 }}
                        onMouseEnter={() => setHoveredId(node.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId((prev) => (prev === node.id ? null : node.id));
                        }}
                      >
                        {isFocused && (
                          <circle
                            r={node.r + 6}
                            fill="none"
                            stroke="var(--atlas-accent)"
                            strokeOpacity={0.6}
                            strokeWidth={1.5}
                          />
                        )}
                        <circle
                          r={node.r}
                          fill={node.color}
                          fillOpacity={isFocused ? 1 : 0.9}
                          stroke="var(--atlas-bg-elevated)"
                          strokeWidth={1.8}
                        />
                        {showStaticLabel && (
                          <text
                            y={node.r + 13}
                            textAnchor="middle"
                            fill={isFocused ? 'var(--atlas-text-strong)' : 'var(--atlas-text)'}
                            fontSize={isFocused ? '11.5' : '10'}
                            fontWeight={isFocused ? '600' : '500'}
                            style={{ pointerEvents: 'none' }}
                          >
                            {node.shortLabel}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              </svg>
            )}

            {activeNode && (
              <div
                className="pointer-events-none absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-md px-3.5 py-2 rounded-xl bg-[var(--atlas-surface-glass)] border border-[var(--atlas-accent-border)] backdrop-blur-md flex items-center justify-between gap-3"
                style={{ boxShadow: 'var(--atlas-shadow)' }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-['Gloock',serif] text-[var(--atlas-text-strong)] truncate">
                    {activeNode.label}
                  </div>
                  <div className="text-[11px] text-[var(--atlas-muted)]">
                    {activeNode.degree} {activeNode.degree === 1 ? 'vínculo directo' : 'vínculos directos'} en esta sala
                  </div>
                </div>
                <span className="shrink-0 w-2.5 h-2.5 rounded-full" style={{ backgroundColor: activeNode.color }} />
              </div>
            )}
          </div>
        </div>

        {/* Ranking lateral de centralidad */}
        <div className="rounded-[22px] bg-[var(--atlas-surface)] border border-[var(--atlas-border)] p-5 space-y-4">
          <div className="text-[11px] uppercase tracking-[0.18em] text-[var(--atlas-accent)] font-semibold">
            Nodos bisagra por centralidad
          </div>
          <p className="text-xs text-[var(--atlas-muted)] leading-relaxed">
            Cuanto mayor el número de vínculos directos, más decisivo es ese hito como punto de articulación de la sala. Pasá el cursor o hacé clic para resaltarlo.
          </p>
          <ol className="space-y-2">
            {ranking.map((item, idx) => {
              const isSelected = activeId === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredId(item.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => setSelectedId((prev) => (prev === item.id ? null : item.id))}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs text-left cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[var(--atlas-accent-soft)] border-[var(--atlas-accent-border)] text-[var(--atlas-text-strong)]'
                        : 'bg-[var(--atlas-bg-elevated)] border-[var(--atlas-border)] text-[var(--atlas-text)] hover:border-[var(--atlas-border-strong)]'
                    }`}
                  >
                    <span className="truncate">
                      <span className="text-[var(--atlas-accent)] font-semibold mr-1.5">#{idx + 1}</span>
                      {item.label}
                    </span>
                    <span className="text-[11px] text-[var(--atlas-accent)] font-medium shrink-0">
                      {item.degree} vínculos
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
};
