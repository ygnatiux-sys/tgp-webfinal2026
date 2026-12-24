/**
 * src/components/atlas/lenses/TensionNode.tsx
 * Lente 5 — "Tensiones y tesis (Ameliorate)":
 * Tarjeta argumentativa sobria con título en Gloock, tesis en 2 líneas,
 * balance de rupturas/continuidades/resonancias e insignia de fuentes verificadas.
 */
import React from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { AtlasEntityNode } from '../../../lib/atlasGraphAdapter';
import type { TensionNodeMetric } from './tensionLayout';

export interface TensionNodeData extends Record<string, unknown> {
  card: AtlasEntityNode;
  metric: TensionNodeMetric;
  isDimmed: boolean;
  isSelected: boolean;
  isNeighbor: boolean;
  isLight: boolean;
}

const DOMINANT_BAND: Record<
  TensionNodeMetric['dominant'],
  { label: string; bg: string; fg: string; handle: string }
> = {
  rupture: {
    label: 'Foco de ruptura',
    bg: 'var(--atlas-terracotta-soft)',
    fg: 'var(--atlas-terracotta)',
    handle: 'var(--atlas-terracotta)'
  },
  continuity: {
    label: 'Línea de continuidad',
    bg: 'var(--atlas-pastel-blue)',
    fg: 'var(--atlas-accent)',
    handle: 'var(--atlas-accent)'
  },
  resonance: {
    label: 'Resonancia / hipótesis',
    bg: 'var(--atlas-lavender-soft)',
    fg: 'var(--atlas-lavender)',
    handle: 'var(--atlas-lavender)'
  },
  neutral: {
    label: 'Tesis / entidad',
    bg: 'var(--atlas-bg-elevated)',
    fg: 'var(--atlas-muted)',
    handle: 'var(--atlas-accent)'
  }
};

export const TensionNode: React.FC<NodeProps<Node<TensionNodeData>>> = ({ data }) => {
  const { card, metric, isDimmed, isSelected, isNeighbor, isLight } = data;
  const band = DOMINANT_BAND[metric.dominant];
  const yearLabel =
    typeof card.yearStart === 'number' && !Number.isNaN(card.yearStart)
      ? card.yearStart < 0
        ? `${Math.abs(card.yearStart)} a. C.`
        : String(card.yearStart)
      : card.year && card.year !== 0
        ? card.year < 0
          ? `${Math.abs(card.year)} a. C.`
          : String(card.year)
        : '';

  const thesisText = (card.summary || card.extracto || '').trim();

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 select-none overflow-hidden font-['Plus_Jakarta_Sans',sans-serif] ${
        isSelected
          ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)] ring-2 ring-[var(--atlas-accent-soft)]'
          : isNeighbor
            ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent-border)]'
            : metric.ruptures > 0
              ? 'bg-[var(--atlas-surface)] border-[color:var(--atlas-border-strong)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-terracotta)]'
              : 'bg-[var(--atlas-surface)] border-[color:var(--atlas-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-accent-border)]'
      }`}
      style={{
        width: 286,
        opacity: isDimmed ? (isLight ? 0.34 : 0.22) : 1,
        boxShadow: 'var(--atlas-shadow)'
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: band.handle, width: 8, height: 8, border: 0 }}
      />

      {/* Cabecera de tensión dominante + año */}
      <div
        className="px-3.5 py-1.5 flex items-center justify-between gap-2 font-inter text-[10px] font-semibold uppercase tracking-[0.11em] border-b border-[color:var(--atlas-border)]"
        style={{ backgroundColor: band.bg, color: band.fg }}
      >
        <span className="truncate">{band.label}</span>
        {yearLabel && <span className="shrink-0 opacity-90">{yearLabel}</span>}
      </div>

      {/* Cuerpo argumentativo */}
      <div className="px-3.5 py-2.5 space-y-2">
        <div className="text-[14.5px] font-['Gloock',serif] text-[var(--atlas-text-strong)] leading-snug line-clamp-1">
          {card.title}
        </div>

        {thesisText && (
          <p className="text-[11px] text-[var(--atlas-muted)] leading-relaxed line-clamp-2">
            {thesisText}
          </p>
        )}

        {/* Balance de tensión + chip de evidencia verificada */}
        <div className="pt-1.5 border-t border-[color:var(--atlas-border)] flex items-center justify-between gap-2 font-inter text-[10px]">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {metric.ruptures > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--atlas-terracotta-soft)] text-[var(--atlas-terracotta)] font-semibold">
                {metric.ruptures} {metric.ruptures === 1 ? 'ruptura' : 'rupturas'}
              </span>
            )}
            {metric.continuities > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--atlas-pastel-blue)] text-[var(--atlas-accent)] font-medium">
                {metric.continuities} cont.
              </span>
            )}
            {metric.resonances > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--atlas-lavender-soft)] text-[var(--atlas-lavender)] font-medium">
                {metric.resonances} res.
              </span>
            )}
          </div>

          {metric.sourceCount > 0 && (
            <span
              className="px-1.5 py-0.5 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border border-[color:var(--atlas-border)] shrink-0"
              title={`${metric.sourceCount} fuentes bibliográficas verificadas en vínculos`}
            >
              {metric.sourceCount} {metric.sourceCount === 1 ? 'fuente' : 'fuentes'}
            </span>
          )}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        style={{ background: band.handle, width: 8, height: 8, border: 0 }}
      />
    </div>
  );
};
