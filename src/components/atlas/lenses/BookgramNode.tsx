/**
 * src/components/atlas/lenses/BookgramNode.tsx
 * Lente 6 — "Lecturas y fuentes (Clay Read Bookgram)":
 * Ficha vertical con estética de lomo/catálogo bibliográfico:
 * franja lateral de acento, portada/placa tipográfica, título en Gloock y aparato crítico en Inter.
 */
import React from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { AtlasEntityNode } from '../../../lib/atlasGraphAdapter';
import type { BookgramNodeMeta } from './bookgramLayout';

export interface BookgramNodeData extends Record<string, unknown> {
  card: AtlasEntityNode;
  meta: BookgramNodeMeta;
  isDimmed: boolean;
  isSelected: boolean;
  isSourceMatch: boolean;
  isLight: boolean;
}

function formatYear(card: AtlasEntityNode): string {
  const y =
    typeof card.yearStart === 'number' && !Number.isNaN(card.yearStart)
      ? card.yearStart
      : card.year && card.year !== 0
        ? card.year
        : null;
  if (y === null) return '';
  return y < 0 ? `${Math.abs(y)} a. C.` : String(y);
}

export const BookgramNode: React.FC<NodeProps<Node<BookgramNodeData>>> = ({ data }) => {
  const { card, meta, isDimmed, isSelected, isSourceMatch, isLight } = data;
  const yearLabel = formatYear(card);
  const subtitle = (card.city || card.region || card.entityType || '').trim();

  const spineColor = meta.isPrimaryWork
    ? 'var(--atlas-sand)'
    : isSourceMatch || meta.citationCount > 0
      ? 'var(--atlas-accent)'
      : 'var(--atlas-border-strong)';

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 select-none overflow-hidden flex font-['Plus_Jakarta_Sans',sans-serif] ${
        isSelected
          ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)] ring-2 ring-[var(--atlas-accent-soft)]'
          : isSourceMatch
            ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)]'
            : meta.isPrimaryWork
              ? 'bg-[var(--atlas-surface)] border-[color:var(--atlas-sand)] hover:bg-[var(--atlas-surface-hover)]'
              : 'bg-[var(--atlas-surface)] border-[color:var(--atlas-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-accent-border)]'
      }`}
      style={{
        width: 248,
        opacity: isDimmed ? (isLight ? 0.34 : 0.22) : 1,
        boxShadow: 'var(--atlas-shadow)'
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: spineColor, width: 8, height: 8, border: 0 }}
      />

      {/* Lomo lateral fino */}
      <div className="w-1.5 shrink-0" style={{ backgroundColor: spineColor }} />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Portada compacta B&W o placa tipográfica */}
        {card.thumbnail ? (
          <div className="relative h-24 w-full overflow-hidden border-b border-[color:var(--atlas-border)] bg-[var(--atlas-bg-elevated)]">
            <img
              src={card.thumbnail}
              alt={card.title}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-[50%_20%] grayscale contrast-105"
            />
            {meta.isPrimaryWork && (
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full font-inter text-[9px] font-semibold uppercase tracking-[0.12em] bg-[var(--atlas-surface-glass)] text-[var(--atlas-sand)] border border-[color:var(--atlas-border)] backdrop-blur-sm">
                Obra primaria
              </span>
            )}
            {yearLabel && (
              <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded font-inter text-[9.5px] font-medium bg-[var(--atlas-surface-glass)] text-[var(--atlas-text-strong)] border border-[color:var(--atlas-border)] backdrop-blur-sm">
                {yearLabel}
              </span>
            )}
          </div>
        ) : (
          <div
            className="h-16 px-3.5 py-2 flex items-center justify-between gap-2 border-b border-[color:var(--atlas-border)]"
            style={{
              backgroundColor: meta.isPrimaryWork
                ? 'var(--atlas-sand-soft)'
                : 'var(--atlas-bg-elevated)'
            }}
          >
            <span
              className="font-inter text-[9.5px] font-semibold uppercase tracking-[0.13em] truncate"
              style={{
                color: meta.isPrimaryWork ? 'var(--atlas-sand)' : 'var(--atlas-muted)'
              }}
            >
              {meta.isPrimaryWork ? 'Obra primaria' : card.entityType || 'Referencia'}
            </span>
            <span className="font-['Gloock',serif] text-xl text-[var(--atlas-text-strong)] opacity-35 shrink-0">
              {yearLabel || card.title.slice(0, 2).toUpperCase()}
            </span>
          </div>
        )}

        {/* Cuerpo editorial */}
        <div className="px-3.5 py-2.5 flex-1 flex flex-col justify-between gap-2">
          <div className="space-y-1">
            <div className="text-[14.5px] font-['Gloock',serif] text-[var(--atlas-text-strong)] leading-snug line-clamp-2">
              {card.title}
            </div>
            {subtitle && (
              <div className="font-inter text-[10.5px] text-[var(--atlas-muted)] truncate">
                {subtitle}
              </div>
            )}
          </div>

          {/* Pie bibliográfico en Inter */}
          <div className="pt-2 border-t border-[color:var(--atlas-border)] flex items-center justify-between gap-2 font-inter text-[10px]">
            <span
              className="text-[var(--atlas-muted)] truncate"
              title={meta.topSource || 'Sin cita bibliográfica asignada'}
            >
              {meta.topSource ? `Fuente: ${meta.topSource}` : 'Sin cita directa'}
            </span>
            {meta.citationCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] font-semibold shrink-0">
                {meta.citationCount} {meta.citationCount === 1 ? 'cita' : 'citas'}
              </span>
            )}
          </div>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        style={{ background: spineColor, width: 8, height: 8, border: 0 }}
      />
    </div>
  );
};
