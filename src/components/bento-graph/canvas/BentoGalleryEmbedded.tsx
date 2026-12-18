// src/components/bento-graph/canvas/BentoGalleryEmbedded.tsx
// Paso 2: Índice Bento por Fases Temáticas (sin líneas cruzadas, sin décadas vacías ni siglos rígidos)
// - Agrupa por fases naturales con rango de años
// - Cada tarjeta muestra solo 4 piezas: retrato + nombre/año, frase clave, chips de vínculo (← / →) clickeables y "Leer ficha" (abre Full-Bleed)
// - Riel horizontal inferior de salto rápido entre autores clave

import React, { useMemo, useState } from 'react';
import type { BentoHub, BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';

interface Props {
  hubs: BentoHub[];
  nodes: BentoNode[];
  edges: BentoEdge[];
  onSelectNode: (node: BentoNode, openFullBleed?: boolean) => void;
}

function extractSortYear(n: BentoNode): number {
  if (typeof n.year_start === 'number' && Number.isFinite(n.year_start)) return n.year_start;
  const m = String(n.epoch || '').match(/-?\d{3,4}/);
  return m ? Number(m[0]) : 1600;
}

interface PhaseGroup {
  id: string;
  title: string;
  rangeLabel: string;
  subtitle: string;
  nodes: BentoNode[];
}

function buildThematicPhases(nodes: BentoNode[]): PhaseGroup[] {
  const sorted = [...nodes].sort((a, b) => extractSortYear(a) - extractSortYear(b));
  const buckets: { id: string; title: string; subtitle: string; test: (y: number) => boolean }[] = [
    {
      id: 'fase-antigua',
      title: 'Bloque 1 · Raíces Medievales y Posclásico',
      subtitle: 'Traductores, cortes eruditas y confederaciones territoriales previas a la imprenta',
      test: (y) => y < 1450
    },
    {
      id: 'fase-renacimiento',
      title: 'Bloque 2 · Genealogías Bíblicas, Hermetismo y Diluvio',
      subtitle: 'Síntesis humanistas, polimatía barroca y primeras cartografías comparadas',
      test: (y) => y >= 1450 && y <= 1680
    },
    {
      id: 'fase-ilustracion',
      title: 'Bloque 3 · Etnografía Comparada e Ilustración',
      subtitle: 'Secularización de las cronologías, astronomía histórica y filología temprana',
      test: (y) => y >= 1681 && y <= 1794
    },
    {
      id: 'fase-difusionismo',
      title: 'Bloque 4 · Difusionismo, Filología y Ocultismo',
      subtitle: 'Síntesis decimonónicas entre estratigrafía, mito atlante y teosofía',
      test: (y) => y >= 1795 && y <= 1920
    },
    {
      id: 'fase-siglo-xx',
      title: 'Bloque 5 · Catastrofismo y Arqueología Heterodoxa S. XX',
      subtitle: 'Controversias contemporáneas sobre anomalías cronológicas y memoria geológica',
      test: (y) => y > 1920
    }
  ];

  const groups: PhaseGroup[] = [];
  for (const b of buckets) {
    const items = sorted.filter((n) => b.test(extractSortYear(n)));
    if (!items.length) continue;
    const minY = extractSortYear(items[0]);
    const maxY = extractSortYear(items[items.length - 1]);
    groups.push({
      id: b.id,
      title: b.title,
      rangeLabel: minY === maxY ? `${minY}` : `${minY}–${maxY}`,
      subtitle: b.subtitle,
      nodes: items
    });
  }
  return groups;
}

export const BentoGalleryEmbedded: React.FC<Props> = ({ nodes, edges, onSelectNode }) => {
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const phases = useMemo(() => buildThematicPhases(nodes), [nodes]);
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
    <div className="w-full h-full flex flex-col bg-[#141518] text-[#E6E1D6] select-text">
      {/* Cuerpo desplazable agrupado por fases temáticas */}
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-7xl mx-auto space-y-10 pb-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E6E1D6]/10 pb-3">
            <div>
              <div className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
                Índice Editorial Bento por Fases Temáticas
              </div>
              <p className="text-xs text-[#ABA69B] mt-1">
                Ordenado por bloques históricos naturales sin líneas cruzadas · Tocá un vínculo para saltar o «Leer ficha» para lectura full-bleed.
              </p>
            </div>
            <span className="text-xs font-mono text-[#8A857B]">
              {phases.length} fases · {nodes.length} fichas
            </span>
          </div>

          {phases.map((phase) => (
            <section key={phase.id} className="space-y-4">
              <header className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-lg font-serif text-[#F2EDE4]">{phase.title}</h2>
                  <span className="text-xs font-mono text-[#DFBE82] px-2.5 py-0.5 rounded-full bg-[#1B1C20] border border-[#DFBE82]/25">
                    {phase.rangeLabel} · {phase.nodes.length}
                  </span>
                </div>
                <p className="text-xs text-[#8A857B]">{phase.subtitle}</p>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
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
                      className={`rounded-2xl bg-[#1B1C20] border p-4 flex flex-col justify-between gap-3.5 transition ${
                        isHighlighted
                          ? 'border-[#DFBE82] shadow-[0_0_0_2px_rgba(223,190,130,0.3)]'
                          : 'border-[#E6E1D6]/10 hover:border-[#DFBE82]/40'
                      }`}
                    >
                      {/* 1. Retrato + Nombre + Año */}
                      <div className="flex items-start gap-3">
                        {n.primary_image_url && (
                          <img
                            src={n.primary_image_url}
                            alt={n.label}
                            loading="lazy"
                            className="w-16 h-16 rounded-xl object-cover object-top border border-white/10 bg-[#0E0F12] shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-mono text-[#DFBE82]">
                            {n.epoch || year}
                          </div>
                          <h3 className="text-[15px] font-serif text-[#F2EDE4] leading-snug mt-0.5">
                            {n.label}
                          </h3>
                        </div>
                      </div>

                      {/* 2. Frase corta de qué pieza aporta */}
                      {n.summary && (
                        <p className="text-xs text-[#ABA69B] leading-relaxed line-clamp-2">
                          {n.summary}
                        </p>
                      )}

                      {/* 3. Etiquetas de vínculo calificado en vez de flechas cruzadas */}
                      {nodeEdges.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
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
                                className="px-2 py-0.5 rounded-md bg-[#141518] hover:bg-[#262932] border border-[#E6E1D6]/12 hover:border-[#DFBE82]/45 text-[10.5px] font-mono text-[#CFC9BD] hover:text-[#DFBE82] cursor-pointer transition max-w-full truncate"
                                title={`${e.relation_type}: ${other.label}`}
                              >
                                {isSource ? '→' : '←'} {other.label.split(' ').slice(-1)[0]}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* 4. Enlace discreto Leer ficha (abre Lector Full-Bleed) */}
                      <div className="pt-2.5 border-t border-[#E6E1D6]/8 flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => onSelectNode(n, false)}
                          className="text-[11px] font-mono text-[#8A857B] hover:text-[#F2EDE4] cursor-pointer transition"
                        >
                          Panel lateral
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectNode(n, true)}
                          className="text-xs font-medium text-[#DFBE82] hover:underline cursor-pointer"
                        >
                          Leer ficha →
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* Riel horizontal inferior de salto rápido cronológico */}
      {sortedChrono.length > 0 && (
        <nav
          aria-label="Riel cronológico de salto rápido"
          className="shrink-0 bg-[#18191D] border-t border-[#E6E1D6]/10 px-4 py-2.5 flex items-center gap-2 overflow-x-auto"
        >
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#8A857B] shrink-0 mr-1">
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
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono shrink-0 cursor-pointer transition border ${
                  active
                    ? 'bg-[#DFBE82] text-[#141518] border-[#DFBE82] font-semibold'
                    : 'bg-[#141518] text-[#ABA69B] border-[#E6E1D6]/10 hover:text-[#F2EDE4] hover:border-[#DFBE82]/40'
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
