// src/components/atlas/lenses/GalleryNode.tsx
// Lámina fotográfica de museo para el lente "Galería visual (brober)".
// - Marco fijo aspect-[4/5], encuadre superior object-[50%_18%], B&W editorial en reposo -> color en hover (500ms) o en Visita guiada.
// - Sin foto: placa tipográfica curatorial con año o monograma en Gloock + banda pastel mineral.
// - Hover interno en franja degradada inferior sin modificar altura ni tapar el rostro.

import React from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { AtlasEntityNode } from '../../../lib/atlasGraphAdapter';

export interface GalleryNodeData extends Record<string, unknown> {
  card: AtlasEntityNode;
  zoomLevel: 'far' | 'mid' | 'near';
  isDimmed: boolean;
  isSelected: boolean;
  isNeighbor: boolean;
  isLight: boolean;
  forceColor?: boolean;
}

const ENTITY_PASTEL: Record<string, { bg: string; color: string; label: string }> = {
  Persona: { bg: 'var(--atlas-pastel-blue)', color: 'var(--atlas-accent)', label: 'Persona' },
  Lugar: { bg: 'var(--atlas-sage-soft)', color: 'var(--atlas-sage)', label: 'Lugar' },
  Obra: { bg: 'var(--atlas-lavender-soft)', color: 'var(--atlas-lavender)', label: 'Obra' },
  Institución: { bg: 'var(--atlas-sand-soft)', color: 'var(--atlas-sand)', label: 'Institución' },
  Hito: { bg: 'var(--atlas-sand-soft)', color: 'var(--atlas-sand)', label: 'Hito' },
  Causa: { bg: 'var(--atlas-pastel-blue)', color: 'var(--atlas-accent)', label: 'Causa' },
  Consecuencia: { bg: 'var(--atlas-sage-soft)', color: 'var(--atlas-sage)', label: 'Consecuencia' },
  Concepto: { bg: 'var(--atlas-lavender-soft)', color: 'var(--atlas-lavender)', label: 'Concepto' }
};

function formatYear(card: AtlasEntityNode): string {
  const start = card.yearStart ?? (card.year && card.year !== 0 ? card.year : null);
  const end = card.yearEnd ?? null;
  if (start === null && end === null) return '';
  if (start !== null && end !== null && end !== start) return `${start}–${end}`;
  return String(start ?? end);
}

export const GalleryNode: React.FC<NodeProps<Node<GalleryNodeData>>> = ({ data }) => {
  const { card, zoomLevel, isDimmed, isSelected, isNeighbor, isLight, forceColor = false } = data;
  const entityType = card.entityType || 'Entidad';
  const pastel = ENTITY_PASTEL[entityType] || {
    bg: 'var(--atlas-pastel-blue)',
    color: 'var(--atlas-accent)',
    label: entityType
  };
  const yearLabel = formatYear(card);
  const territory = card.city || card.portName || '';
  const metaLine = [yearLabel, territory].filter(Boolean).join(' · ');
  const monogram = String(card.title || 'TG')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase();

  return (
    <div
      className={`group rounded-[22px] border transition-all duration-300 select-none overflow-hidden font-['Plus_Jakarta_Sans',sans-serif] ${
        isSelected || forceColor
          ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)] ring-2 ring-[var(--atlas-accent-soft)]'
          : isNeighbor
            ? 'bg-[var(--atlas-surface)] border-[color:var(--atlas-accent-border)]'
            : 'bg-[var(--atlas-surface)] border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)]'
      }`}
      style={{
        width: 236,
        opacity: isDimmed ? (isLight ? 0.55 : 0.45) : 1,
        boxShadow: 'var(--atlas-shadow)'
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: 'var(--atlas-accent)', width: 7, height: 7, border: 0, opacity: isSelected || isNeighbor || forceColor ? 0.95 : 0.35 }}
      />

      {/* MARCO FOTOGRÁFICO FIJO aspect-[4/5] (sin cambios de altura al hover) */}
      <div className="relative w-full aspect-[4/5] overflow-hidden bg-[var(--atlas-bg-elevated)]">
        {card.thumbnail ? (
          <>
            <img
              src={card.thumbnail}
              alt={card.title}
              loading="lazy"
              decoding="async"
              className={`w-full h-full object-cover object-[50%_18%] contrast-[1.06] transition-all duration-500 ease-out ${
                forceColor
                  ? 'grayscale-0 brightness-[1.02] scale-[1.02]'
                  : 'grayscale brightness-[0.95] group-hover:grayscale-0 group-hover:brightness-[1.02] group-hover:scale-[1.03]'
              }`}
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(16,17,21,0.06) 0%, transparent 45%, rgba(16,17,21,0.68) 100%)'
              }}
            />
            {zoomLevel !== 'far' && (
              <span className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 truncate font-inter text-[9.5px] tracking-wide text-white/75 opacity-85 group-hover:opacity-0 transition-opacity duration-300">
                {card.imageLicense || 'Archivo visual · Wikimedia'}
              </span>
            )}
          </>
        ) : (
          /* LÁMINA TIPOGRÁFICA DE RESPALDO CURATORIAL (mayor contraste en Modo Noche) */
          <div
            className="relative w-full h-full flex flex-col justify-between p-4"
            style={{ backgroundColor: pastel.bg }}
          >
            <span
              className="inline-flex self-start items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--atlas-surface-glass)] border border-[color:var(--atlas-border)] font-inter text-[9.5px] font-semibold uppercase tracking-[0.14em]"
              style={{ color: pastel.color }}
            >
              {pastel.label}
            </span>

            <div className="pointer-events-none flex-1 flex items-center justify-center">
              <span
                className="font-['Gloock',serif] text-[54px] leading-none tracking-tight select-none"
                style={{ color: pastel.color, opacity: isLight ? 0.3 : 0.38 }}
              >
                {yearLabel ? yearLabel.split('–')[0] : monogram}
              </span>
            </div>

            {zoomLevel !== 'far' && (
              <span className="font-inter text-[10px] uppercase tracking-[0.14em] text-[var(--atlas-muted)] truncate">
                {card.block || pastel.label}
              </span>
            )}
          </div>
        )}

        {/* FRANJA DEGRADADA INFERIOR INTERNA EN HOVER (nunca tapa rostros ni cambia altura) */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 p-3 pt-8 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col gap-1.5"
          style={{
            background:
              'linear-gradient(180deg, rgba(19,20,24,0) 0%, rgba(19,20,24,0.84) 42%, rgba(19,20,24,0.95) 100%)'
          }}
        >
          {card.summary && (
            <p className="text-[10.5px] leading-snug text-white/90 line-clamp-2">
              {card.summary}
            </p>
          )}
          <span className="inline-flex items-center gap-1 font-inter text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8BB4E0]">
            <span>Ver expediente · Doble clic: mesa de luz</span>
            <span aria-hidden="true">→</span>
          </span>
        </div>
      </div>

      {/* PIE MINIMALISTA: Título reforzado en Gloock (15px) + Año y territorio en Inter */}
      <div className="px-3.5 py-3 space-y-1 bg-[var(--atlas-surface)] border-t border-[color:var(--atlas-border)]">
        <div className="font-['Gloock',serif] text-[15px] text-[var(--atlas-text-strong)] leading-snug line-clamp-2">
          {card.title}
        </div>
        {zoomLevel !== 'far' && metaLine && (
          <div className="font-inter text-[11px] text-[var(--atlas-muted)] truncate">
            {metaLine}
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        style={{ background: 'var(--atlas-accent)', width: 7, height: 7, border: 0, opacity: isSelected || isNeighbor || forceColor ? 0.95 : 0.35 }}
      />
    </div>
  );
};
