// src/components/atlas/lenses/FlowsintTimelineBar.tsx
// Barra horizontal flotante y plegable en la base centrada del lienzo (lente Expediente forense).
// - Se oculta automáticamente si la sala tiene menos de 2 años distintos.
// - Permite seleccionar un año o tramo desde–hasta con evaluación por cruce de rangos.
// - Incluye toggle discreto "Incluir sin fecha" y botón rápido "Limpiar rango".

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

  // Si la sala no tiene fechas suficientes, ocultar automáticamente
  if (years.length < 2) {
    return null;
  }

  const handleYearClick = (yr: number) => {
    if (pendingStart === null) {
      if (range && range.start === yr && range.end === yr) {
        // Segundo clic sobre el mismo año aislado: limpiar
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
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#16171A]/95 hover:bg-[#1E2024] border border-white/[0.1] hover:border-[#D4A359]/45 text-[11px] text-[#ECE8DF] shadow-xl backdrop-blur-md cursor-pointer transition-colors"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#D4A359]" />
          <span>Línea de tiempo ({years[0]}–{years[years.length - 1]})</span>
          {range && (
            <span className="text-[#E0B066] font-semibold">
              · {range.start === range.end ? range.start : `${range.start}–${range.end}`}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-250px)] min-w-[280px] rounded-2xl bg-[#16171A]/95 border border-white/[0.1] shadow-[0_18px_45px_rgba(0,0,0,0.75)] backdrop-blur-xl px-3.5 py-2 font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="flex items-center justify-between gap-3 mb-1.5">
        <div className="flex items-center gap-2 text-[10.5px]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#D4A359]" />
          <span className="uppercase tracking-[0.16em] text-[#E0B066] font-semibold">
            Línea de tiempo
          </span>
          <span className="text-white/40 hidden sm:inline">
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
                  ? 'bg-[#D4A359]/14 text-[#E0B066] border-[#D4A359]/35'
                  : 'bg-transparent text-white/45 border-white/[0.08] hover:text-white/80'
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
              className="px-2 py-0.5 rounded-full bg-[#1E2024] hover:bg-[#D4A359] text-[#E0B066] hover:text-[#0D0E10] border border-[#D4A359]/40 text-[10px] font-medium cursor-pointer transition-colors"
            >
              Limpiar rango
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Plegar línea de tiempo"
            title="Plegar"
            className="w-5 h-5 rounded-full bg-white/[0.04] hover:bg-white/[0.1] text-white/55 hover:text-white text-[10px] flex items-center justify-center cursor-pointer"
          >
            ▾
          </button>
        </div>
      </div>

      {/* Pista horizontal de años */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
        {years.map((yr) => {
          const inRange = range ? yr >= range.start && yr <= range.end : false;
          const isEdge = range ? yr === range.start || yr === range.end : false;
          return (
            <button
              key={yr}
              type="button"
              onClick={() => handleYearClick(yr)}
              className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                isEdge
                  ? 'bg-[#D4A359] text-[#0D0E10] border-[#D4A359] font-semibold'
                  : inRange
                    ? 'bg-[#D4A359]/22 text-[#E0B066] border-[#D4A359]/45'
                    : 'bg-[#0D0E10]/80 text-white/65 border-white/[0.08] hover:border-[#D4A359]/40 hover:text-white'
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
