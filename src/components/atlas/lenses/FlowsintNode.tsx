// src/components/atlas/lenses/FlowsintNode.tsx
// Nodo React Flow para el lente "Expediente forense (Flowsint)" en paleta Material You (Noche + Día pastel).

import React from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { AtlasEntityNode } from '../../../lib/atlasGraphAdapter';

export interface FlowsintNodeData extends Record<string, unknown> {
  card: AtlasEntityNode;
  isDimmed: boolean;
  isSelected: boolean;
  isNeighbor: boolean;
}

const ENTITY_THEME: Record<string, { color: string; bg: string; label: string }> = {
  Persona: { color: 'var(--atlas-accent)', bg: 'var(--atlas-pastel-blue)', label: 'Persona' },
  Lugar: { color: 'var(--atlas-sage)', bg: 'var(--atlas-sage-soft)', label: 'Lugar' },
  Obra: { color: 'var(--atlas-lavender)', bg: 'var(--atlas-lavender-soft)', label: 'Obra' },
  Institución: { color: 'var(--atlas-sand)', bg: 'var(--atlas-sand-soft)', label: 'Institución' },
  Hito: { color: 'var(--atlas-sand)', bg: 'var(--atlas-sand-soft)', label: 'Hito' },
  Causa: { color: 'var(--atlas-accent)', bg: 'var(--atlas-pastel-blue)', label: 'Causa' },
  Consecuencia: { color: 'var(--atlas-sage)', bg: 'var(--atlas-sage-soft)', label: 'Consecuencia' },
  Concepto: { color: 'var(--atlas-lavender)', bg: 'var(--atlas-lavender-soft)', label: 'Concepto' }
};

function EntityTypeIcon({ type, color }: { type: string; color: string }) {
  const t = type.toLowerCase();
  if (t.includes('persona') || t.includes('autor')) {
    return (
      <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="4" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </svg>
    );
  }
  if (t.includes('lugar') || t.includes('sitio')) {
    return (
      <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z" />
        <circle cx="12" cy="11" r="2" />
      </svg>
    );
  }
  if (t.includes('obra')) {
    return (
      <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      </svg>
    );
  }
  if (t.includes('instituc')) {
    return (
      <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M2 18h20M12 3l9 7H3l9-7z" />
      </svg>
    );
  }
  return (
    <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 15 9 22 9 16.5 14 18.5 21 12 17 5.5 21 7.5 14 2 9 9 9 12 2" />
    </svg>
  );
}

function formatChronology(card: AtlasEntityNode): string | null {
  const start = card.yearStart ?? (card.year && card.year !== 0 ? card.year : null);
  const end = card.yearEnd ?? null;
  if (start === null && end === null) return null;
  if (start !== null && end !== null && end !== start) return `${start}–${end}`;
  return String(start ?? end);
}

export const FlowsintNode: React.FC<NodeProps<Node<FlowsintNodeData>>> = ({ data }) => {
  const { card, isDimmed, isSelected, isNeighbor } = data;
  const entityType = card.entityType || 'Entidad';
  const theme = ENTITY_THEME[entityType] || {
    color: 'var(--atlas-accent)',
    bg: 'var(--atlas-accent-soft)',
    label: entityType
  };
  const chrono = formatChronology(card);
  const linksCount = card.degree ?? 0;

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 select-none font-['Plus_Jakarta_Sans',sans-serif] overflow-hidden ${
        isSelected
          ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)] ring-2 ring-[var(--atlas-accent-soft)]'
          : isNeighbor
            ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent-border)]'
            : 'bg-[var(--atlas-surface)] border-[color:var(--atlas-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-accent-border)]'
      }`}
      style={{
        width: 264,
        opacity: isDimmed ? 0.16 : 1,
        boxShadow: 'var(--atlas-shadow)'
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: 'var(--atlas-accent)', width: 8, height: 8, border: 0 }}
      />

      <div
        className="px-3 py-1.5 flex items-center justify-between gap-2 border-b border-[color:var(--atlas-border)]"
        style={{ backgroundColor: theme.bg }}
      >
        <span
          className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em]"
          style={{ color: theme.color }}
        >
          <EntityTypeIcon type={entityType} color={theme.color} />
          <span>{theme.label}</span>
        </span>
        {card.city && (
          <span className="text-[10px] text-[var(--atlas-muted)] truncate max-w-[115px]">{card.city}</span>
        )}
      </div>

      <div className="p-3 space-y-2.5">
        <div className="flex items-start gap-2.5">
          {card.thumbnail && (
            <img
              src={card.thumbnail}
              alt={card.title}
              loading="lazy"
              className="w-11 h-11 rounded-xl object-cover object-[50%_18%] border border-[color:var(--atlas-border)] shrink-0 bg-[var(--atlas-bg-elevated)]"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-[var(--atlas-text-strong)] leading-snug line-clamp-2">
              {card.title}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[color:var(--atlas-border)] flex items-center justify-between gap-2 text-[10.5px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {chrono && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] border border-[color:var(--atlas-accent-border)] text-[var(--atlas-accent)] font-medium shrink-0">
                {chrono}
              </span>
            )}
            {card.wikidataQid && (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--atlas-bg-elevated)] border border-[color:var(--atlas-border)] text-[var(--atlas-muted)] truncate">
                {card.wikidataQid}
              </span>
            )}
          </div>

          <span className="text-[var(--atlas-muted)] font-medium shrink-0">
            {linksCount} {linksCount === 1 ? 'vínculo' : 'vínculos'}
          </span>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        style={{ background: 'var(--atlas-accent)', width: 8, height: 8, border: 0 }}
      />
    </div>
  );
};
