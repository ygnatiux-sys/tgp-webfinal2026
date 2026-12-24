/**
 * src/components/atlas/lenses/SchemaTableNode.tsx
 * Lente 3 — "Esquema de atributos (ChartDB)":
 * Tarjeta-tabla editorial con cabecera tonal por tipo de entidad, título en Gloock,
 * filas estructuradas en Inter, plegado individual sin saltos y soporte Noche/Día.
 */
import React from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { AtlasEntityNode } from '../../../lib/atlasGraphAdapter';
import {
  extractPrimaryKeyFact,
  formatSchemaEpoch,
  formatSchemaTerritory,
  formatSchemaYears,
  type InOutDegree
} from './schemaLayout';

export interface SchemaTableNodeData extends Record<string, unknown> {
  card: AtlasEntityNode;
  degreeInfo: InOutDegree;
  isCollapsed: boolean;
  isElevated: boolean;
  isDimmed: boolean;
  isSelected: boolean;
  isNeighbor: boolean;
  isLight: boolean;
  onToggleCollapse: (nodeId: string) => void;
}

type EntityVisualKind = 'persona' | 'obra' | 'institucion' | 'lugar' | 'hito' | 'concepto';

function classifyEntity(card: AtlasEntityNode): EntityVisualKind {
  const raw = `${card.entityType || ''} ${card.subtype || ''}`.toLowerCase();
  if (/persona|autor|compositor|fil[oó]sofo|poeta|m[uú]sico|te[oó]logo|actor/.test(raw)) {
    return 'persona';
  }
  if (/obra|texto|libro|tratado|manuscrito|c[oó]dice|composici[oó]n|tango|evangelio|poema/.test(raw)) {
    return 'obra';
  }
  if (/instituci[oó]n|escuela|orquesta|editorial|orden|academia|iglesia|gremio|imperio|corona/.test(raw)) {
    return 'institucion';
  }
  if (/lugar|ciudad|puerto|regi[oó]n|pa[ií]s|territorio|sitio/.test(raw)) {
    return 'lugar';
  }
  if (/hito|evento|causa|consecuencia|guerra|tratado|concilio|batalla|crisis/.test(raw)) {
    return 'hito';
  }
  return 'concepto';
}

const KIND_STYLE: Record<EntityVisualKind, { label: string; bg: string; fg: string }> = {
  persona: { label: 'Persona', bg: 'var(--atlas-pastel-blue)', fg: 'var(--atlas-accent)' },
  obra: { label: 'Obra', bg: 'var(--atlas-lavender-soft)', fg: 'var(--atlas-lavender)' },
  institucion: { label: 'Institución', bg: 'var(--atlas-sand-soft)', fg: 'var(--atlas-sand)' },
  lugar: { label: 'Lugar', bg: 'var(--atlas-sage-soft)', fg: 'var(--atlas-sage)' },
  hito: { label: 'Hito', bg: 'var(--atlas-sand-soft)', fg: 'var(--atlas-sand)' },
  concepto: { label: 'Concepto', bg: 'var(--atlas-lavender-soft)', fg: 'var(--atlas-lavender)' }
};

const KindIcon: React.FC<{ kind: EntityVisualKind }> = ({ kind }) => {
  switch (kind) {
    case 'persona':
      return (
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
          <circle cx="8" cy="5.2" r="2.6" />
          <path d="M3.2 13.4c.7-2.4 2.5-3.6 4.8-3.6s4.1 1.2 4.8 3.6" strokeLinecap="round" />
        </svg>
      );
    case 'obra':
      return (
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M3.5 2.8h6.4l2.6 2.6v7.8H3.5V2.8z" strokeLinejoin="round" />
          <path d="M6 7.4h4.2M6 10h3.2" strokeLinecap="round" />
        </svg>
      );
    case 'institucion':
      return (
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M2.5 6.2L8 3l5.5 3.2M3.8 6.8v5.2M8 6.8v5.2M12.2 6.8v5.2M2.5 12.8h11" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'lugar':
      return (
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M8 13.8s4.2-3.6 4.2-7a4.2 4.2 0 10-8.4 0c0 3.4 4.2 7 4.2 7z" />
          <circle cx="8" cy="6.8" r="1.4" />
        </svg>
      );
    case 'hito':
      return (
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M8 2.5l4.8 5.5L8 13.5 3.2 8 8 2.5z" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
          <circle cx="8" cy="8" r="4.8" />
          <circle cx="8" cy="8" r="1.5" />
        </svg>
      );
  }
};

export const SchemaTableNode: React.FC<NodeProps<Node<SchemaTableNodeData>>> = ({ data }) => {
  const {
    card,
    degreeInfo,
    isCollapsed,
    isElevated,
    isDimmed,
    isSelected,
    isNeighbor,
    isLight,
    onToggleCollapse
  } = data;

  const kind = classifyEntity(card);
  const styleMeta = KIND_STYLE[kind];
  const yearsText = formatSchemaYears(card);
  const epochText = formatSchemaEpoch(card);
  const territoryText = formatSchemaTerritory(card);
  const keyFact = extractPrimaryKeyFact(card);
  const linksSummary = `← ${degreeInfo.inCount} · ${degreeInfo.outCount} →`;
  const linksDetailed = `← ${degreeInfo.inCount} entrantes · ${degreeInfo.outCount} salientes →`;

  const rows: Array<{ key: string; label: string; value: string; accent?: boolean }> = [];
  if (yearsText) rows.push({ key: 'years', label: 'Cronología', value: yearsText });
  if (epochText) rows.push({ key: 'epoch', label: 'Época', value: epochText });
  if (territoryText) rows.push({ key: 'territory', label: 'Territorio', value: territoryText });
  rows.push({ key: 'links', label: 'Vínculos', value: linksDetailed, accent: true });
  if (keyFact) rows.push({ key: 'fact', label: keyFact.label, value: keyFact.value });

  const elevatedShadow = isElevated
    ? isLight
      ? '0 22px 46px rgba(48, 40, 28, 0.20)'
      : '0 24px 54px rgba(0, 0, 0, 0.62)'
    : 'var(--atlas-shadow)';

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 select-none overflow-hidden font-['Plus_Jakarta_Sans',sans-serif] ${
        isSelected
          ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)] ring-2 ring-[var(--atlas-accent-soft)]'
          : isNeighbor
            ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent-border)]'
            : 'bg-[var(--atlas-surface)] border-[color:var(--atlas-border)] hover:bg-[var(--atlas-surface-hover)] hover:border-[color:var(--atlas-accent-border)]'
      }`}
      style={{
        width: 288,
        opacity: isDimmed ? (isLight ? 0.38 : 0.25) : 1,
        boxShadow: elevatedShadow
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: 'var(--atlas-accent)', width: 8, height: 8, border: 0 }}
      />

      {/* Cabecera tonal por tipo de entidad */}
      <div
        className="px-3 py-1.5 flex items-center justify-between gap-2 border-b border-[color:var(--atlas-border)]"
        style={{ backgroundColor: styleMeta.bg, color: styleMeta.fg }}
      >
        <div className="flex items-center gap-1.5 min-w-0 font-inter text-[10px] font-semibold uppercase tracking-[0.12em]">
          <KindIcon kind={kind} />
          <span className="truncate">{card.entityType || styleMeta.label}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {card.wikidataQid && (
            <span className="font-inter text-[9.5px] font-medium px-1.5 py-0.5 rounded bg-[var(--atlas-surface)]/80 text-[var(--atlas-muted)] border border-[color:var(--atlas-border)]">
              {card.wikidataQid}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(card.id);
            }}
            className="w-5 h-5 rounded-md flex items-center justify-center text-[11px] bg-[var(--atlas-surface)]/75 text-[var(--atlas-text-strong)] border border-[color:var(--atlas-border)] hover:bg-[var(--atlas-surface)] cursor-pointer transition-colors"
            title={isCollapsed ? 'Desplegar filas' : 'Plegar filas'}
            aria-label={isCollapsed ? 'Desplegar filas' : 'Plegar filas'}
          >
            {isCollapsed ? '▸' : '▾'}
          </button>
        </div>
      </div>

      {/* Título editorial en Gloock */}
      <div className="px-3.5 pt-2.5 pb-2 border-b border-[color:var(--atlas-border)]">
        <div className="text-[14.5px] font-['Gloock',serif] text-[var(--atlas-text-strong)] leading-snug line-clamp-2">
          {card.title}
        </div>
      </div>

      {/* Cuerpo: micro-fila compacta o tabla estructurada de atributos en Inter */}
      {isCollapsed ? (
        <div className="px-3.5 py-1.5 flex items-center justify-between gap-2 font-inter text-[10.5px] bg-[var(--atlas-bg-elevated)]/45">
          <span className="text-[var(--atlas-muted)] truncate">
            {yearsText || epochText || territoryText || 'Sin cronología'}
          </span>
          <span className="font-semibold text-[var(--atlas-accent)] shrink-0">{linksSummary}</span>
        </div>
      ) : (
        <div className="font-inter text-[11px]">
          {rows.map((row) => (
            <div
              key={row.key}
              className="px-3.5 py-1.5 flex items-baseline justify-between gap-3 border-t border-[color:var(--atlas-border)] first:border-t-0"
            >
              <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--atlas-muted)] shrink-0">
                {row.label}
              </span>
              <span
                className={`text-right truncate ${
                  row.accent
                    ? 'font-semibold text-[var(--atlas-accent)]'
                    : 'text-[var(--atlas-text)] font-medium'
                }`}
                title={row.value}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        style={{ background: 'var(--atlas-accent)', width: 8, height: 8, border: 0 }}
      />
    </div>
  );
};
