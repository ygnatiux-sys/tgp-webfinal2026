// src/components/atlas/lenses/FlowsintTimelineBar.tsx
// Barra horizontal flotante y plegable en la base centrada del lienzo (paleta Material You).

import React, { useMemo, useState } from 'react';
import type { AtlasEntityNode } from '../../../lib/atlasGraphAdapter';

export interface TimeRangeSelection {
  start: number;
  end: number;
}

interface FlowsintTimelineBarProps {
  cards: AtlasEntityNode[];
  range: TimeRangeSelection | null;
  includeUndated: boolean;
  onChangeRange: (next: TimeRangeSelection | null) => void;
  onToggleUndated: () => void;
}

export const FlowsintTimelineBar: React.FC<FlowsintTimelineBarProps> = ({
  cards,
  range,
  includeUndated,
  onChangeRange,
  onToggleUndated
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [pendingStart, setPendingStart] = useState<number | null>(null);

  const { years, hasUndatedNodes } = useMemo(() => {
    const yearSet = new Set<number>();
    let undated = false;

    cards.forEach((c) => {
      const start = c.yearStart ?? (c.year && c.year !== 0 ? c.year : null);
      const end = c.yearEnd ?? null;
      if (start !== null) yearSet.add(start);
      if (end !== null && end !== start) yearSet.add(end);
      if (start === null && end === null) undated = true;
    });

    return {
      years: Array.from(yearSet).sort((a, b) => a - b),
      hasUndatedNodes: undated
    };
  }, [cards]);

  if (years.length < 2) {
    return null;
  }

  const handleYearClick = (yr: number) => {
    if (pendingStart === null) {
      if (range && range.start === yr && range.end === yr) {
        onChangeRange(null);
        return;
      }
      setPendingStart(yr);
      onChangeRange({ start: yr, end: yr });
      return;
    }

    const start = Math.min(pendingStart, yr);
    const end = Math.max(pendingStart, yr);
    setPendingStart(null);
    onChangeRange({ start, end });
  };

  const handleClear = () => {
    setPendingStart(null);
    onChangeRange(null);
  };

  if (collapsed) {
    return (
      <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-20 font-['Plus_Jakarta_Sans',sans-serif]">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--atlas-surface-glass)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)] text-[11px] text-[var(--atlas-text)] backdrop-blur-md cursor-pointer transition-colors"
          style={{ boxShadow: 'var(--atlas-shadow)' }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--atlas-accent)]" />
          <span>Línea de tiempo ({years[0]}–{years[years.length - 1]})</span>
          {range && (
            <span className="text-[var(--atlas-accent)] font-semibold">
              · {range.start === range.end ? range.start : `${range.start}–${range.end}`}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-250px)] min-w-[280px] rounded-2xl bg-[var(--atlas-surface-glass)] border border-[color:var(--atlas-border)] backdrop-blur-xl px-3.5 py-2 font-['Plus_Jakarta_Sans',sans-serif]"
      style={{ boxShadow: 'var(--atlas-shadow)' }}
    >
      <div className="flex items-center justify-between gap-3 mb-1.5">
        <div className="flex items-center gap-2 text-[10.5px]">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--atlas-accent)]" />
          <span className="uppercase tracking-[0.16em] text-[var(--atlas-accent)] font-semibold">
            Línea de tiempo
          </span>
          <span className="text-[var(--atlas-muted)] hidden sm:inline">
            {pendingStart !== null
              ? `Desde ${pendingStart} · elegí otro año para cerrar tramo`
              : range
                ? `Tramo activo: ${range.start === range.end ? range.start : `${range.start}–${range.end}`}`
                : 'Elegí un año o dos para filtrar tramo'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasUndatedNodes && (
            <button
              type="button"
              onClick={onToggleUndated}
              className={`px-2 py-0.5 rounded-full text-[10px] border cursor-pointer transition-colors ${
                includeUndated
                  ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)]'
                  : 'bg-transparent text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)]'
              }`}
              title="Mantener visibles lugares o entidades sin año asignado"
            >
              Incluir sin fecha
            </button>
          )}
          {range && (
            <button
              type="button"
              onClick={handleClear}
              className="px-2 py-0.5 rounded-full bg-[var(--atlas-surface-hover)] hover:bg-[var(--atlas-accent)] text-[var(--atlas-accent)] hover:text-[var(--atlas-accent-ink)] border border-[color:var(--atlas-accent-border)] text-[10px] font-medium cursor-pointer transition-colors"
            >
              Limpiar rango
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Plegar línea de tiempo"
            title="Plegar"
            className="w-5 h-5 rounded-full bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] text-[10px] flex items-center justify-center cursor-pointer"
          >
            ▾
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
        {years.map((yr) => {
          const inRange = range ? yr >= range.start && yr <= range.end : false;
          const isEdge = range ? yr === range.start || yr === range.end : false;
          return (
            <button
              key={yr}
              type="button"
              onClick={() => handleYearClick(yr)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 border cursor-pointer transition-colors ${
                isEdge
                  ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] border-[color:var(--atlas-accent)] font-semibold'
                  : inRange
                    ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)]'
                    : 'bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)] hover:border-[color:var(--atlas-accent-border)]'
              }`}
            >
              {yr}
            </button>
          );
        })}
      </div>
    </div>
  );
};
