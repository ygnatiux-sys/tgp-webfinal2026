/**
 * src/components/atlas/lenses/ImpactNode.tsx
 * Lente 4 — "Fuerzas e impacto (DoubleLoop)":
 * Jerarquía visual graduada por centralidad real (Hito bisagra vs Impulso intermedio / Satélite)
 * con cadena causal en dos tonos (Antecedentes en azul acero · Consecuencias en verde salvia).
 */
import React from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { AtlasEntityNode } from '../../../lib/atlasGraphAdapter';
import type { ImpactMetric } from './impactLayout';

export type ImpactChainRole = 'none' | 'selected' | 'upstream' | 'downstream';

export interface ImpactNodeData extends Record<string, unknown> {
  card: AtlasEntityNode;
  metric: ImpactMetric;
  chainRole: ImpactChainRole;
  isDimmed: boolean;
  isLight: boolean;
}

function formatShortYear(card: AtlasEntityNode): string {
  const y =
    typeof card.yearStart === 'number' && !Number.isNaN(card.yearStart)
      ? card.yearStart
      : card.year && card.year !== 0
        ? card.year
        : null;
  if (y === null) return '';
  return y < 0 ? `${Math.abs(y)} a. C.` : String(y);
}

export const ImpactNode: React.FC<NodeProps<Node<ImpactNodeData>>> = ({ data }) => {
  const { card, metric, chainRole, isDimmed, isLight } = data;
  const isHinge = metric.tier === 'hinge';
  const yearLabel = formatShortYear(card);
  const intensityPct = Math.max(14, Math.round(metric.intensity * 100));

  const roleStyle =
    chainRole === 'selected'
      ? {
          cardClass:
            'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)] ring-2 ring-[var(--atlas-accent-soft)]',
          barColor: 'var(--atlas-accent)',
          handleColor: 'var(--atlas-accent)',
          bandBg: 'var(--atlas-pastel-blue)',
          bandFg: 'var(--atlas-accent)',
          rolePill: 'FOCO ACTUAL'
        }
      : chainRole === 'upstream'
        ? {
            cardClass:
              'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)]',
            barColor: 'var(--atlas-accent)',
            handleColor: 'var(--atlas-accent)',
            bandBg: 'var(--atlas-pastel-blue)',
            bandFg: 'var(--atlas-accent)',
            rolePill: '← ANTECEDENTE'
          }
        : chainRole === 'downstream'
          ? {
              cardClass:
                'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-sage)]',
              barColor: 'var(--atlas-sage)',
              handleColor: 'var(--atlas-sage)',
              bandBg: 'var(--atlas-sage-soft)',
              bandFg: 'var(--atlas-sage)',
              rolePill: 'EFECTO →'
            }
          : {
              cardClass: isHinge
                ? 'bg-[var(--atlas-surface)] border-[color:var(--atlas-accent-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-accent)]'
                : 'bg-[var(--atlas-surface)] border-[color:var(--atlas-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-accent-border)]',
              barColor: isHinge ? 'var(--atlas-sand)' : 'var(--atlas-accent)',
              handleColor: isHinge ? 'var(--atlas-sand)' : 'var(--atlas-accent)',
              bandBg: isHinge ? 'var(--atlas-sand-soft)' : 'var(--atlas-bg-elevated)',
              bandFg: isHinge ? 'var(--atlas-sand)' : 'var(--atlas-muted)',
              rolePill: isHinge ? 'HITO BISAGRA' : ''
            };

  if (isHinge) {
    return (
      <div
        className={`rounded-2xl border transition-all duration-200 select-none overflow-hidden font-['Plus_Jakarta_Sans',sans-serif] ${roleStyle.cardClass}`}
        style={{
          width: 296,
          opacity: isDimmed ? (isLight ? 0.34 : 0.22) : 1,
          boxShadow: 'var(--atlas-shadow)'
        }}
      >
        <Handle
          type="target"
          position={Position.Left}
          style={{ background: roleStyle.handleColor, width: 9, height: 9, border: 0 }}
        />

        {/* Banda superior protagónica */}
        <div
          className="px-3.5 py-1.5 flex items-center justify-between gap-2 font-inter text-[10px] font-semibold uppercase tracking-[0.12em] border-b border-[color:var(--atlas-border)]"
          style={{ backgroundColor: roleStyle.bandBg, color: roleStyle.bandFg }}
        >
          <span className="truncate">{roleStyle.rolePill || 'HITO BISAGRA'}</span>
          {yearLabel && <span className="shrink-0 opacity-90">{yearLabel}</span>}
        </div>

        <div className="px-4 py-3 space-y-2.5">
          <div className="text-[16px] font-['Gloock',serif] text-[var(--atlas-text-strong)] leading-snug line-clamp-2">
            {card.title}
          </div>

          {/* Barra fina de intensidad proporcional a su centralidad */}
          <div className="w-full h-1.5 rounded-full bg-[var(--atlas-bg-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${intensityPct}%`, backgroundColor: roleStyle.barColor }}
            />
          </div>

          {/* Balance explícito de fuerzas */}
          <div className="flex items-center justify-between gap-2 font-inter text-[10.5px]">
            <span className="text-[var(--atlas-accent)] font-semibold">
              ← {metric.inDegree} {metric.inDegree === 1 ? 'causa' : 'causas'}
            </span>
            <span className="text-[var(--atlas-muted)]">·</span>
            <span className="text-[var(--atlas-sage)] font-semibold">
              {metric.outDegree} {metric.outDegree === 1 ? 'efecto' : 'efectos'} →
            </span>
          </div>
        </div>

        <Handle
          type="source"
          position={Position.Right}
          style={{ background: roleStyle.handleColor, width: 9, height: 9, border: 0 }}
        />
      </div>
    );
  }

  // Cápsula compacta para nodos intermedios y satélites
  return (
    <div
      className={`rounded-xl border transition-all duration-200 select-none overflow-hidden font-['Plus_Jakarta_Sans',sans-serif] ${roleStyle.cardClass}`}
      style={{
        width: 228,
        opacity: isDimmed ? (isLight ? 0.34 : 0.2) : 1,
        boxShadow: 'var(--atlas-shadow)'
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: roleStyle.handleColor, width: 7, height: 7, border: 0 }}
      />

      <div className="px-3 py-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2 font-inter text-[9.5px] uppercase tracking-[0.1em]">
          <span
            className="font-semibold truncate"
            style={{ color: chainRole !== 'none' ? roleStyle.bandFg : 'var(--atlas-muted)' }}
          >
            {roleStyle.rolePill || yearLabel || (metric.tier === 'bridge' ? 'Impulso' : 'Satélite')}
          </span>
          <span className="text-[var(--atlas-muted)] shrink-0">
            ← {metric.inDegree} · {metric.outDegree} →
          </span>
        </div>

        <div className="text-[13px] font-['Gloock',serif] text-[var(--atlas-text-strong)] leading-snug line-clamp-2">
          {card.title}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        style={{ background: roleStyle.handleColor, width: 7, height: 7, border: 0 }}
      />
    </div>
  );
};
