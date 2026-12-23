// src/components/atlas/AtlasLocalEntityPlate.tsx
// Ficha editorial propia dentro de atlas.* para nodos locales sin registro en D1 (ej. Mapa #8 La expansión ultramarina).
// Reutiliza la estética grafito/pergamino + Gloock (H1) + Plus Jakarta Sans (cuerpo) + Inter (metadatos),
// retrato B&W encuadrado arriba (object-[50%_18%]), tríada de conexiones entrantes/salientes y Wikipedia solo como chip secundario.

import React, { useMemo } from 'react';
import type { AtlasEntityNode, AtlasEntityEdge } from '../../lib/atlasGraphAdapter';

interface AtlasLocalEntityPlateProps {
  node: AtlasEntityNode;
  allNodes: AtlasEntityNode[];
  allEdges: AtlasEntityEdge[];
  salaTitle: string;
  onClose: () => void;
  onSelectNode: (next: AtlasEntityNode) => void;
}

export const AtlasLocalEntityPlate: React.FC<AtlasLocalEntityPlateProps> = ({
  node,
  allNodes,
  allEdges,
  salaTitle,
  onClose,
  onSelectNode
}) => {
  const { outgoing, incoming } = useMemo(() => {
    const byId = new Map(allNodes.map((n) => [n.id, n]));
    const out: Array<{ edge: AtlasEntityEdge; other: AtlasEntityNode }> = [];
    const inc: Array<{ edge: AtlasEntityEdge; other: AtlasEntityNode }> = [];

    for (const edge of allEdges) {
      if (edge.source === node.id) {
        const other = byId.get(edge.target);
        if (other) out.push({ edge, other });
      } else if (edge.target === node.id) {
        const other = byId.get(edge.source);
        if (other) inc.push({ edge, other });
      }
    }
    return { outgoing: out, incoming: inc };
  }, [node.id, allNodes, allEdges]);

  const chronology = node.year && node.year !== 0 ? String(node.year) : 'Sin fecha cerrada';
  const monogram = String(node.title || 'TG')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase();

  const renderSection = (
    title: string,
    sub: string,
    items: Array<{ edge: AtlasEntityEdge; other: AtlasEntityNode }>,
    arrow: '→' | '←'
  ) => {
    if (items.length === 0) return null;
    return (
      <section className="pt-8 border-t border-[var(--atlas-border)] space-y-4">
        <div>
          <h2 className="font-inter text-xs font-semibold uppercase tracking-[0.16em] text-[var(--atlas-accent)]">
            {title} ({items.length})
          </h2>
          <p className="text-xs text-[var(--atlas-muted)] mt-1">{sub}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map(({ edge, other }, idx) => (
            <button
              key={`${edge.source}-${edge.target}-${idx}`}
              type="button"
              onClick={() => onSelectNode(other)}
              className="group text-left rounded-[18px] bg-[var(--atlas-surface)] hover:bg-[var(--atlas-surface-hover)] border border-[var(--atlas-border)] hover:border-[var(--atlas-accent-border)] overflow-hidden transition-all cursor-pointer flex flex-col"
              style={{ boxShadow: 'var(--atlas-shadow)' }}
            >
              <div className="relative h-40 w-full bg-[var(--atlas-bg-elevated)] overflow-hidden flex items-center justify-center">
                {other.thumbnail ? (
                  <img
                    src={other.thumbnail}
                    alt={other.title}
                    loading="lazy"
                    className="w-full h-full object-cover object-[50%_18%] grayscale contrast-[1.06] brightness-[0.94] group-hover:grayscale-[30%] group-hover:scale-[1.03] transition-all duration-300"
                  />
                ) : (
                  <span className="font-['Gloock',serif] text-3xl text-[var(--atlas-muted)] opacity-35">
                    {other.title.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(20,21,25,0.22) 0%, transparent 45%, rgba(20,21,25,0.82) 100%)'
                  }}
                />
                <span className="absolute top-2.5 left-2.5 max-w-[72%] truncate px-2.5 py-0.5 rounded-full bg-[var(--atlas-surface-glass)] border border-[var(--atlas-accent-border)] font-inter text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[var(--atlas-accent)] backdrop-blur-md">
                  {edge.relationLabel || edge.label}
                </span>
                {other.year ? (
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-[#1B1C20]/80 border border-white/15 font-inter text-[10px] font-semibold text-white/90">
                    {other.year}
                  </span>
                ) : null}
              </div>

              <div className="p-4 flex-1 flex flex-col gap-1.5">
                <div className="font-inter text-[10px] uppercase tracking-[0.13em] text-[var(--atlas-muted)]">
                  {arrow} {other.block || other.entityType}
                </div>
                <h3 className="font-['Gloock',serif] text-lg text-[var(--atlas-text-strong)] leading-snug">
                  {other.title}
                </h3>
                {other.summary && (
                  <p className="text-xs text-[var(--atlas-muted)] line-clamp-2 leading-relaxed mt-0.5">
                    {other.summary}
                  </p>
                )}
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha editorial: ${node.title}`}
      className="fixed inset-0 z-50 overflow-y-auto bg-[var(--atlas-bg)] text-[var(--atlas-text)] font-['Plus_Jakarta_Sans',sans-serif]"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-7 py-6 sm:py-9 space-y-8">
        {/* Barra superior de retorno a la sala */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--atlas-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--atlas-surface)] hover:bg-[var(--atlas-surface-hover)] border border-[var(--atlas-border)] hover:border-[var(--atlas-accent-border)] font-inter text-xs font-medium text-[var(--atlas-text-strong)] hover:text-[var(--atlas-accent)] transition-colors cursor-pointer"
            >
              <span aria-hidden="true">←</span>
              <span>Volver a la sala</span>
            </button>
            <span className="font-inter text-[11px] uppercase tracking-[0.16em] text-[var(--atlas-muted)] truncate">
              {salaTitle}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha"
            className="w-8 h-8 rounded-full bg-[var(--atlas-surface)] hover:bg-[var(--atlas-surface-hover)] border border-[var(--atlas-border)] text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] text-xs flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </header>

        {/* Placa principal estilo EditorialBioPlate */}
        <article
          className="grid grid-cols-1 md:grid-cols-[320px_1fr] rounded-[26px] bg-[var(--atlas-surface)] border border-[var(--atlas-border)] overflow-hidden"
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          <div className="p-6 sm:p-7 border-b md:border-b-0 md:border-r border-[var(--atlas-border)] bg-[var(--atlas-bg-elevated)] flex flex-col gap-3 justify-center">
            <div className="relative w-full aspect-[4/5] max-h-[380px] rounded-2xl overflow-hidden border border-[var(--atlas-border)] bg-[var(--atlas-bg)] flex items-center justify-center">
              {node.thumbnail ? (
                <img
                  src={node.thumbnail}
                  alt={node.title}
                  className="w-full h-full object-cover object-[50%_18%] grayscale contrast-[1.07] brightness-[0.96]"
                />
              ) : (
                <span className="font-['Gloock',serif] text-5xl text-[var(--atlas-muted)] opacity-25">
                  {monogram}
                </span>
              )}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 42%, transparent 44%, rgba(16,17,21,0.42) 82%, rgba(16,17,21,0.75) 100%)'
                }}
              />
            </div>
            <p className="font-inter text-[11px] text-[var(--atlas-muted)]">
              {node.imageLicense || 'Archivo visual · Dominio público / Wikimedia Commons'}
            </p>
          </div>

          <div className="p-6 sm:p-9 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 font-inter text-[11px] uppercase tracking-[0.15em] text-[var(--atlas-accent)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--atlas-accent)]" />
                <span>{node.block || node.entityType}</span>
                <span>·</span>
                <span>{chronology}</span>
              </div>

              <h1 className="font-['Gloock',serif] text-3xl sm:text-4xl text-[var(--atlas-text-strong)] leading-[1.08] font-normal">
                {node.title}
              </h1>

              <p className="text-[15px] text-[var(--atlas-text)] leading-relaxed">
                {node.summary}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-4 border-y border-[var(--atlas-border)]">
                <div>
                  <div className="font-inter text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--atlas-muted)] mb-1">
                    Cronología
                  </div>
                  <div className="font-inter text-sm text-[var(--atlas-text-strong)] font-medium">
                    {chronology}
                  </div>
                </div>
                <div>
                  <div className="font-inter text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--atlas-muted)] mb-1">
                    Territorio
                  </div>
                  <div className="font-inter text-sm text-[var(--atlas-text-strong)] font-medium">
                    {node.portName || 'Transversal'}
                  </div>
                </div>
                <div>
                  <div className="font-inter text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--atlas-muted)] mb-1">
                    Vínculos en sala
                  </div>
                  <div className="font-inter text-sm text-[var(--atlas-accent)] font-semibold">
                    {outgoing.length + incoming.length} conexiones
                  </div>
                </div>
              </div>
            </div>

            {/* Referencias externas secundarias (Wikipedia solo como chip secundario) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {node.wikiUrl && (
                  <a
                    href={node.wikiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[var(--atlas-border)] hover:border-[var(--atlas-accent-border)] font-inter text-[11px] font-medium text-[var(--atlas-muted)] hover:text-[var(--atlas-accent)] transition-colors no-underline"
                  >
                    <span>Referencia externa · Wikipedia</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--atlas-accent)] hover:bg-[var(--atlas-accent-strong)] text-[var(--atlas-accent-ink)] font-inter text-xs font-semibold transition-colors cursor-pointer"
              >
                <span>← Volver a la sala</span>
              </button>
            </div>
          </div>
        </article>

        {/* Conexiones causales salientes y entrantes de la sala */}
        {renderSection(
          'Proyecciones y consecuencias salientes',
          'Procesos, rutas o hitos desencadenados desde este nodo en la sala',
          outgoing,
          '→'
        )}
        {renderSection(
          'Antecedentes e influencias entrantes',
          'Fuerzas y causas previas que convergen en este hito',
          incoming,
          '←'
        )}
      </div>
    </div>
  );
};
