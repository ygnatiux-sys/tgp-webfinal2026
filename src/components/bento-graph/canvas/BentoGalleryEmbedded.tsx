// src/components/bento-graph/canvas/BentoGalleryEmbedded.tsx
// Paso 2: Índice Bento por Fases Temáticas (sin líneas cruzadas, sin décadas vacías ni siglos rígidos)
// - Agrupa por fases naturales con rango de años
// - Cada tarjeta muestra solo 4 piezas: retrato + nombre/año, frase clave, chips de vínculo (← / →) clickeables y "Leer ficha" (abre Full-Bleed)
// - Riel horizontal inferior de salto rápido entre autores clave

import React, { useMemo, useState } from 'react';
import type { BentoHub, BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';
import { buildEpochPhases, extractNodeSortYear } from '../../../lib/epochPhases';

interface Props {
  hubs: BentoHub[];
  nodes: BentoNode[];
  edges: BentoEdge[];
  puzzleSlug?: string | null;
  onSelectNode: (node: BentoNode, openFullBleed?: boolean) => void;
}

function extractSortYear(n: BentoNode): number {
  const y = extractNodeSortYear(n);
  return y === null ? 9999 : y;
}

export const BentoGalleryEmbedded: React.FC<Props> = ({ nodes, edges, puzzleSlug, onSelectNode }) => {
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const phases = useMemo(() => buildEpochPhases(nodes, puzzleSlug), [nodes, puzzleSlug]);
  const sortedChrono = useMemo(
    () => [...nodes].sort((a, b) => extractSortYear(a) - extractSortYear(b)),
    [nodes]
  );

  const jumpToCard = (nodeId: string) => {
    setHighlightedId(nodeId);
    const el = document.getElementById(`bento-phase-card-${nodeId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#0b0c10] text-[#ece8df] select-text">
      {/* Cuerpo desplazable agrupado por fases temáticas (Estilo unificado Atlas TGP) */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-7">
        <div className="max-w-7xl mx-auto space-y-12 pb-10">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-5">
            <div className="space-y-1.5">
              <div className="font-inter text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#d4af37]">
                Índice Editorial Bento · Fases Temáticas
              </div>
              <p className="font-google-sans text-xs sm:text-sm text-white/60 max-w-2xl">
                Ordenado por bloques históricos naturales sin líneas cruzadas · Tocá un vínculo para saltar o «Leer ficha» para lectura inmersiva.
              </p>
            </div>
            <span className="rounded-full border border-white/10 bg-[#141519] px-3 py-1 font-inter text-[11px] text-white/60">
              {phases.length} fases · {nodes.length} fichas
            </span>
          </div>

          {phases.map((phase) => (
            <section key={phase.id} className="space-y-5">
              <header className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className="font-gloock text-2xl sm:text-[28px] tracking-tight text-white">
                    {phase.title}
                  </h2>
                  <span className="rounded-full border border-[#d4af37]/30 bg-[#18181c] px-3 py-1 font-inter text-[11px] font-medium text-[#f5d061]">
                    {phase.rangeLabel} · {phase.nodes.length}
                  </span>
                </div>
                <p className="font-google-sans text-xs sm:text-sm text-white/55">
                  {phase.subtitle}
                </p>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {phase.nodes.map((n) => {
                  const nodeEdges = edges
                    .filter((e) => e.source_id === n.id || e.target_id === n.id)
                    .slice(0, 3);
                  const year = extractSortYear(n);
                  const isHighlighted = highlightedId === n.id;

                  return (
                    <article
                      key={n.id}
                      id={`bento-phase-card-${n.id}`}
                      className={`group relative isolate flex flex-col overflow-hidden rounded-[24px] border bg-[#18181c] transition-[background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isHighlighted
                          ? 'border-[#d4af37]/80 shadow-[0_0_0_2px_rgba(212,175,55,0.28),0_20px_50px_rgba(0,0,0,0.65)]'
                          : 'border-white/10 hover:border-[#d4af37]/50 hover:bg-[#1d1d23] hover:shadow-[0_16px_40px_rgba(0,0,0,0.55)]'
                      }`}
                    >
                      {/* 1. Imagen protagonista aspect-[16/10] limpia (cero badges encima) + vignette cinemática artsy */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectNode(n, true)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectNode(n, true);
                          }
                        }}
                        className="relative aspect-[16/10] w-full overflow-hidden border-b border-white/8 bg-[#101014] cursor-pointer"
                      >
                        {n.primary_image_url ? (
                          <img
                            src={n.primary_image_url}
                            alt={n.label}
                            loading="lazy"
                            className="h-full w-full object-cover object-[50%_22%] grayscale-[12%] contrast-[1.06] brightness-[0.96] will-change-transform transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#20222b] to-[#111216] font-gloock text-4xl text-white/15">
                            {n.label.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div
                          className="tgp-card-scrim pointer-events-none absolute inset-0 transition-opacity duration-500 group-hover:opacity-80"
                          style={{
                            background:
                              'radial-gradient(ellipse at 50% 42%, transparent 40%, rgba(14,14,18,0.44) 78%, rgba(14,14,18,0.86) 100%)',
                          }}
                        />
                        <div className="tgp-card-scrim pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#18181c] via-[#18181c]/45 to-transparent" />
                      </div>

                      {/* 2. Cuerpo editorial: Inter metadata + Gloock título + Plus Jakarta Sans resumen */}
                      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-inter text-[10px] font-medium uppercase tracking-[0.16em]">
                            <span className="rounded-full border border-[#d4af37]/30 bg-[#d4af37]/10 px-2.5 py-0.5 text-[#f5d061]">
                              {n.epoch || year}
                            </span>
                            {n.type && (
                              <span className="text-white/45">{n.type}</span>
                            )}
                          </div>

                          <h3
                            onClick={() => onSelectNode(n, true)}
                            className="font-gloock text-xl sm:text-[22px] leading-snug text-white transition-colors duration-300 group-hover:text-[#f5d061] cursor-pointer"
                          >
                            {n.label}
                          </h3>

                          {n.summary && (
                            <p className="font-google-sans text-xs sm:text-[13px] leading-relaxed text-white/65 line-clamp-3 transition-colors duration-300 group-hover:text-white/85">
                              {n.summary}
                            </p>
                          )}

                          {/* 3. Chips de vínculo con Progressive Reveal sin solapamiento */}
                          {nodeEdges.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {nodeEdges.map((e) => {
                                const isSource = e.source_id === n.id;
                                const otherId = isSource ? e.target_id : e.source_id;
                                const other = nodes.find((x) => x.id === otherId);
                                if (!other) return null;
                                return (
                                  <button
                                    key={e.id}
                                    type="button"
                                    onClick={() => jumpToCard(otherId)}
                                    className="max-w-full truncate rounded-full border border-white/10 bg-[#121216] px-2.5 py-0.5 font-inter text-[10px] text-white/65 opacity-80 transition-[opacity,border-color,color,background-color] duration-300 hover:opacity-100 hover:border-[#d4af37]/50 hover:bg-white/[0.06] hover:text-[#f5d061] cursor-pointer"
                                    title={`${e.relation_type}: ${other.label}`}
                                  >
                                    {isSource ? '→' : '←'} {other.label.split(' ').slice(-1)[0]}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* 4. Pie con Progressive Reveal quirúrgico */}
                        <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-3.5 font-inter text-[11px] opacity-75 transition-opacity duration-300 group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => onSelectNode(n, false)}
                            className="text-white/50 transition-colors hover:text-white cursor-pointer"
                          >
                            Panel lateral
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectNode(n, true)}
                            className="inline-flex items-center gap-1 font-medium text-[#f5d061] transition-colors hover:text-white cursor-pointer"
                          >
                            <span>Leer ficha</span>
                            <span className="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5">
                              ›
                            </span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* Riel horizontal inferior de salto rápido cronológico (fade soft en reposo, hover lo despierta) */}
      {sortedChrono.length > 0 && (
        <nav
          aria-label="Riel cronológico de salto rápido"
          className="shrink-0 border-t border-white/10 bg-[#0d0e13]/95 px-5 py-2.5 backdrop-blur-md flex items-center gap-2 overflow-x-auto opacity-75 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-100 focus-within:opacity-100"
        >
          <span className="font-inter text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45 shrink-0 mr-1">
            Salto rápido:
          </span>
          {sortedChrono.map((n) => {
            const year = extractSortYear(n);
            const active = highlightedId === n.id;
            return (
              <button
                key={`rail-${n.id}`}
                type="button"
                onClick={() => jumpToCard(n.id)}
                className={`rounded-full border px-3 py-1 font-inter text-[11px] shrink-0 transition cursor-pointer ${
                  active
                    ? 'border-[#d4af37] bg-[#d4af37] font-semibold text-[#0b0c10]'
                    : 'border-white/10 bg-[#14151a] text-white/65 hover:border-[#d4af37]/45 hover:text-white'
                }`}
              >
                [{year}] {n.label.split(' ').slice(-1)[0]}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
};
