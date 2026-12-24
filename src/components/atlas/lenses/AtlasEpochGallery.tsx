/**
 * src/components/atlas/lenses/AtlasEpochGallery.tsx
 * Modo de lectura ligero «Galería Epocal» para atlas.* (sin React Flow ni líneas cruzadas).
 * - Reutiliza `buildEpochPhases` (src/lib/epochPhases.ts): cronología neutra por siglos/eras
 *   para todas las salas generales, preservando bloques autorales solo en la red fundacional.
 * - Respeta Material You (Modo Noche grafito + Modo Día pergamino/pasteles) con variables
 *   semánticas explícitas de Tailwind v4.
 * - Respeta filtros activos de perspectiva y facetas Ranganathan (incluyendo Canon TGP).
 */
import React, { useMemo, useState } from 'react';
import type { AtlasEntityEdge, AtlasEntityNode } from '../../../lib/atlasGraphAdapter';
import {
  buildEpochPhases,
  extractNodeSortYear,
  formatEpochYear
} from '../../../lib/epochPhases';
import {
  matchesFacetFilter,
  type FacetFilterState
} from './facetFilters';

interface AtlasEpochGalleryProps {
  salaSlug: string;
  salaTitle: string;
  cards: AtlasEntityNode[];
  edges: AtlasEntityEdge[];
  perspective: string;
  facetFilter?: FacetFilterState;
  selectedId: string | null;
  onSelectCard: (card: AtlasEntityNode) => void;
}

export const AtlasEpochGallery: React.FC<AtlasEpochGalleryProps> = ({
  salaSlug,
  salaTitle,
  cards,
  edges,
  perspective,
  facetFilter,
  selectedId,
  onSelectCard
}) => {
  const [highlightedId, setHighlightedId] = useState<string | null>(selectedId);

  const visibleCards = useMemo(() => {
    return cards.filter((c) => {
      if (perspective && perspective !== 'todos') {
        const groups = c.groups || [];
        if (groups.length > 0 && !groups.includes(perspective)) {
          return false;
        }
      }
      if (facetFilter && !matchesFacetFilter(c, facetFilter)) {
        return false;
      }
      return true;
    });
  }, [cards, perspective, facetFilter]);

  const cardById = useMemo(() => {
    const m = new Map<string, AtlasEntityNode>();
    visibleCards.forEach((c) => m.set(c.id, c));
    return m;
  }, [visibleCards]);

  const phases = useMemo(() => {
    const normalized = visibleCards.map((c) => ({
      ...c,
      year_start: c.yearStart ?? c.year ?? null
    }));
    return buildEpochPhases(normalized, salaSlug);
  }, [visibleCards, salaSlug]);

  const sortedChrono = useMemo(() => {
    return [...visibleCards].sort((a, b) => {
      const ya = extractNodeSortYear({ id: a.id, year_start: a.yearStart, year: a.year, epoch: a.epoch });
      const yb = extractNodeSortYear({ id: b.id, year_start: b.yearStart, year: b.year, epoch: b.epoch });
      return (ya ?? 9999) - (yb ?? 9999);
    });
  }, [visibleCards]);

  const jumpToCard = (nodeId: string) => {
    setHighlightedId(nodeId);
    const el = document.getElementById(`atlas-epoch-card-${nodeId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-[var(--atlas-bg)] text-[var(--atlas-text)] pt-[56px] pl-[52px]">
      <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-6">
        <div className="max-w-7xl mx-auto space-y-10 pb-12">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[color:var(--atlas-border)] pb-4">
            <div className="space-y-1">
              <div className="font-inter text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[var(--atlas-accent)]">
                Galería Epocal · Lectura cronológica limpia
              </div>
              <p className="text-xs sm:text-sm text-[var(--atlas-muted)] max-w-2xl">
                {salaTitle} ordenada por épocas reales sin líneas cruzadas. Tocá un vínculo para saltar o abrí la ficha en el expediente lateral.
              </p>
            </div>
            <span className="rounded-full border border-[color:var(--atlas-border)] bg-[var(--atlas-surface)] px-3 py-1 font-inter text-[11px] text-[var(--atlas-muted)]">
              {phases.length} {phases.length === 1 ? 'época' : 'épocas'} · {visibleCards.length} fichas
            </span>
          </div>

          {phases.length === 0 ? (
            <div className="py-16 text-center text-sm text-[var(--atlas-muted)]">
              Ninguna entidad coincide con los filtros actuales de perspectiva o facetas.
            </div>
          ) : (
            phases.map((phase) => (
              <section key={phase.id} className="space-y-4">
                <header className="space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h2 className="font-['Gloock',serif] text-xl sm:text-2xl tracking-tight text-[var(--atlas-text-strong)]">
                      {phase.title}
                    </h2>
                    <span className="rounded-full border border-[color:var(--atlas-accent-border)] bg-[var(--atlas-accent-soft)] px-3 py-0.5 font-inter text-[11px] font-medium text-[var(--atlas-accent)]">
                      {phase.rangeLabel} · {phase.nodes.length}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--atlas-muted)]">{phase.subtitle}</p>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {phase.nodes.map((card) => {
                    const nodeEdges = edges
                      .filter(
                        (e) =>
                          (e.source === card.id || e.target === card.id) &&
                          cardById.has(e.source) &&
                          cardById.has(e.target)
                      )
                      .slice(0, 3);
                    const sortYear = extractNodeSortYear({
                      id: card.id,
                      year_start: card.yearStart,
                      year: card.year,
                      epoch: card.epoch
                    });
                    const isSelected = selectedId === card.id || highlightedId === card.id;

                    return (
                      <article
                        key={card.id}
                        id={`atlas-epoch-card-${card.id}`}
                        className={`group relative flex flex-col overflow-hidden rounded-[22px] border bg-[var(--atlas-surface)] transition-colors duration-300 ${
                          isSelected
                            ? 'border-[color:var(--atlas-accent)] ring-1 ring-[var(--atlas-accent)]'
                            : 'border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)] hover:bg-[var(--atlas-surface-hover)]'
                        }`}
                        style={{ boxShadow: 'var(--atlas-shadow)' }}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setHighlightedId(card.id);
                            onSelectCard(card);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setHighlightedId(card.id);
                              onSelectCard(card);
                            }
                          }}
                          className="relative aspect-[4/3] w-full overflow-hidden border-b border-[color:var(--atlas-border)] bg-[var(--atlas-bg-elevated)] cursor-pointer"
                        >
                          {card.thumbnail ? (
                            <img
                              src={card.thumbnail}
                              alt={card.title}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover object-[50%_18%] grayscale-[85%] group-hover:grayscale-0 transition-all duration-500 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-[var(--atlas-bg-elevated)] px-4 text-center">
                              <span className="font-['Gloock',serif] text-4xl text-[var(--atlas-muted)] opacity-35">
                                {sortYear !== null ? formatEpochYear(sortYear) : card.title.slice(0, 2).toUpperCase()}
                              </span>
                              <span className="font-inter text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-muted)]">
                                {card.entityType || 'Entidad'}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-1 flex-col gap-2.5 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-inter text-[10.5px] uppercase tracking-[0.12em] text-[var(--atlas-accent)] font-medium">
                                {sortYear !== null ? formatEpochYear(sortYear) : card.epoch || 'Cronología abierta'}
                                {card.portName && card.portName !== 'Territorio' ? ` · ${card.portName}` : ''}
                              </div>
                              <h3 className="font-['Gloock',serif] text-[18px] leading-snug text-[var(--atlas-text-strong)] mt-0.5 line-clamp-2">
                                {card.title}
                              </h3>
                            </div>
                            {card.capaEditorial === 'canon_tgp' && (
                              <span className="shrink-0 rounded-full bg-[var(--atlas-sand-soft)] text-[var(--atlas-sand)] border border-[color:var(--atlas-sand)] px-2 py-0.5 font-inter text-[9.5px] font-semibold uppercase tracking-wider">
                                Canon TGP
                              </span>
                            )}
                          </div>

                          {card.summary && (
                            <p className="text-xs text-[var(--atlas-muted)] leading-relaxed line-clamp-3">
                              {card.summary}
                            </p>
                          )}

                          {nodeEdges.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {nodeEdges.map((edge) => {
                                const isOutgoing = edge.source === card.id;
                                const otherId = isOutgoing ? edge.target : edge.source;
                                const other = cardById.get(otherId);
                                if (!other) return null;
                                return (
                                  <button
                                    key={edge.id}
                                    type="button"
                                    onClick={() => jumpToCard(other.id)}
                                    title={`${isOutgoing ? 'Hacia' : 'Desde'} ${other.title}${edge.relationLabel ? ` (${edge.relationLabel})` : ''}`}
                                    className="inline-flex items-center gap-1 rounded-full bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-accent-soft)] border border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)] px-2.5 py-0.5 font-inter text-[10.5px] text-[var(--atlas-text)] hover:text-[var(--atlas-accent)] transition-colors cursor-pointer max-w-[190px]"
                                  >
                                    <span aria-hidden="true">{isOutgoing ? '→' : '←'}</span>
                                    <span className="truncate">{other.title}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="mt-auto pt-2 flex items-center justify-between gap-2 border-t border-[color:var(--atlas-border)]">
                            <span className="font-inter text-[10.5px] text-[var(--atlas-muted)]">
                              {card.entityType}
                              {card.wikidataQid ? ` · ${card.wikidataQid}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setHighlightedId(card.id);
                                onSelectCard(card);
                              }}
                              className="font-inter text-[11px] font-semibold text-[var(--atlas-accent)] hover:underline cursor-pointer"
                            >
                              Abrir expediente →
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      </div>

      {/* Riel horizontal inferior de salto rápido */}
      {sortedChrono.length > 1 && (
        <nav
          aria-label="Salto cronológico rápido"
          className="shrink-0 border-t border-[color:var(--atlas-border)] bg-[var(--atlas-surface-glass)] backdrop-blur-md px-5 py-2 overflow-x-auto"
        >
          <div className="flex items-center gap-1.5 min-w-max">
            <span className="font-inter text-[10px] uppercase tracking-[0.14em] text-[var(--atlas-muted)] mr-1">
              Índice rápido:
            </span>
            {sortedChrono.map((c) => {
              const y = extractNodeSortYear({ id: c.id, year_start: c.yearStart, year: c.year, epoch: c.epoch });
              const active = highlightedId === c.id || selectedId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => jumpToCard(c.id)}
                  className={`px-2.5 py-1 rounded-full font-inter text-[10.5px] border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] border-[color:var(--atlas-accent)] font-semibold'
                      : 'bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)] hover:border-[color:var(--atlas-accent-border)]'
                  }`}
                >
                  {y !== null ? `${formatEpochYear(y)} · ` : ''}
                  {c.title.length > 22 ? `${c.title.slice(0, 21)}…` : c.title}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
};
