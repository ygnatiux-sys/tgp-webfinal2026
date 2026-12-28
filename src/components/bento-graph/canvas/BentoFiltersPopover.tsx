// src/components/bento-graph/canvas/BentoFiltersPopover.tsx
// Menú flotante compacto ("Filtros ▼") en la barra inferior de bento-hubs.
// Cero pills sueltas en pantalla: 8 interruptores/filtros dinámicos derivados de los datos reales de la sala.

import React, { useEffect, useRef } from 'react';

export interface RoomFilterState {
  selectionBehavior: 'dim' | 'hide';
  hideEdgeLabelsAtRest: boolean;
  selectedRelationTypes: string[];
  minWeight: number | null;
  onlyBridgeOrCentral: boolean;
  selectedEpochs: string[];
  selectedRegions: string[];
  onlyWithImage: boolean;
  onlyWithCitation: boolean;
}

export const DEFAULT_ROOM_FILTERS: RoomFilterState = {
  selectionBehavior: 'dim',
  hideEdgeLabelsAtRest: false,
  selectedRelationTypes: [],
  minWeight: null,
  onlyBridgeOrCentral: false,
  selectedEpochs: [],
  selectedRegions: [],
  onlyWithImage: false,
  onlyWithCitation: false
};

export interface DynamicRoomFacets {
  relationTypes: Array<{ code: string; count: number }>;
  uniqueWeights: number[];
  epochs: Array<{ label: string; count: number }>;
  regions: Array<{ label: string; count: number }>;
}

interface BentoFiltersPopoverProps {
  isOpen: boolean;
  setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  filters: RoomFilterState;
  setFilters: React.Dispatch<React.SetStateAction<RoomFilterState>>;
  facets: DynamicRoomFacets;
  activeCount: number;
  onClearAll: () => void;
  onOpenRelationScene: (relationCode: string) => void;
}

export const BentoFiltersPopover: React.FC<BentoFiltersPopoverProps> = ({
  isOpen,
  setIsOpen,
  filters,
  setFilters,
  facets,
  activeCount,
  onClearAll,
  onOpenRelationScene
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, setIsOpen]);

  const toggleArrayItem = (key: 'selectedRelationTypes' | 'selectedEpochs' | 'selectedRegions', value: string) => {
    setFilters((prev) => {
      const list = prev[key];
      return {
        ...prev,
        [key]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
      };
    });
  };

  const allSameWeight = facets.uniqueWeights.length <= 1;
  const uniformWeight = facets.uniqueWeights[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs cursor-pointer transition ${
          activeCount > 0 || isOpen
            ? 'bg-white/[0.10] text-white font-medium'
            : 'text-[#C4C7CE] hover:bg-white/[0.06] hover:text-white'
        }`}
        title="Filtros dinámicos de sala y limpieza visual"
      >
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 transition ${
            activeCount > 0 ? 'bg-[#8BB4E0]' : 'bg-white/25'
          }`}
        />
        <span>{activeCount > 0 ? `Filtros (${activeCount})` : 'Filtros'}</span>
        <span className="text-[9px] opacity-60">{isOpen ? '▲' : '▼'}</span>
      </button>

      {isOpen && (
        <div
          data-grafo-surface="popover"
          className="absolute bottom-full mb-2.5 left-0 sm:left-auto sm:right-0 w-[min(360px,calc(100vw-2rem))] max-h-[72vh] overflow-y-auto bg-[#18191C]/98 backdrop-blur-xl border border-white/[0.14] rounded-2xl p-3.5 shadow-2xl z-50 space-y-3.5 text-left"
        >
          {/* Cabecera */}
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <span className="text-xs font-semibold text-white">Filtros de sala</span>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-[11px] font-medium text-[#8BB4E0] hover:underline cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          {/* 1. Comportamiento al seleccionar: Atenuar resto / Ocultar resto */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
              Al seleccionar un nodo o vínculo
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
              {([
                { id: 'dim' as const, label: 'Atenuar resto' },
                { id: 'hide' as const, label: 'Ocultar resto' }
              ]).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilters((p) => ({ ...p, selectionBehavior: opt.id }))}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition ${
                    filters.selectionBehavior === opt.id
                      ? 'bg-[#B3D9FF] text-[#0C2340]'
                      : 'text-[#C4C7CE] hover:bg-white/[0.06]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Limpieza de líneas + 5. Solo nodos puente / centrales */}
          <div className="space-y-1.5">
            <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-white/[0.04] cursor-pointer text-xs text-[#E3E3E3]">
              <span>Ocultar etiquetas en reposo</span>
              <input
                type="checkbox"
                checked={filters.hideEdgeLabelsAtRest}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, hideEdgeLabelsAtRest: e.target.checked }))
                }
                className="accent-[#8BB4E0] w-3.5 h-3.5 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-white/[0.04] cursor-pointer text-xs text-[#E3E3E3]">
              <span>Solo nodos puente / centrales</span>
              <input
                type="checkbox"
                checked={filters.onlyBridgeOrCentral}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, onlyBridgeOrCentral: e.target.checked }))
                }
                className="accent-[#8BB4E0] w-3.5 h-3.5 cursor-pointer"
              />
            </label>
          </div>

          {/* 3. Tipos de vínculo (con conteo real + botón Escena) */}
          {facets.relationTypes.length > 0 && (
            <div className="space-y-1.5 border-t border-white/[0.08] pt-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
                Tipos de vínculo
              </div>
              <div className="space-y-1">
                {facets.relationTypes.map((rt) => {
                  const checked = filters.selectedRelationTypes.includes(rt.code);
                  return (
                    <div
                      key={rt.code}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded-xl hover:bg-white/[0.04]"
                    >
                      <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer text-xs text-[#E3E3E3]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleArrayItem('selectedRelationTypes', rt.code)}
                          className="accent-[#8BB4E0] w-3.5 h-3.5 cursor-pointer shrink-0"
                        />
                        <span className="truncate font-mono text-[11px]">{rt.code}</span>
                        <span className="text-[10px] text-[#9AA0A6] shrink-0">({rt.count})</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onOpenRelationScene(rt.code);
                        }}
                        className="px-2 py-0.5 rounded-full bg-white/[0.07] hover:bg-[#B3D9FF] hover:text-[#0C2340] text-[10px] font-medium text-[#A8C7FA] cursor-pointer transition shrink-0"
                        title={`Abrir escena para ${rt.code}`}
                      >
                        Escena
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Fuerza mínima del vínculo (peso) */}
          <div className="space-y-1.5 border-t border-white/[0.08] pt-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
              Fuerza mínima del vínculo
            </div>
            {allSameWeight ? (
              <p className="text-[11px] text-[#9AA0A6] px-2 py-1 rounded-lg bg-white/[0.03]">
                Todos los vínculos comparten peso {(uniformWeight ?? 1).toFixed(1)} en esta sala.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilters((p) => ({ ...p, minWeight: null }))}
                  className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer transition border ${
                    filters.minWeight === null
                      ? 'bg-[#B3D9FF] text-[#0C2340] border-transparent font-semibold'
                      : 'border-white/12 text-[#C4C7CE] hover:bg-white/[0.06]'
                  }`}
                >
                  Todas
                </button>
                {facets.uniqueWeights.slice(1, 5).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setFilters((p) => ({ ...p, minWeight: w }))}
                    className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer transition border ${
                      filters.minWeight === w
                        ? 'bg-[#B3D9FF] text-[#0C2340] border-transparent font-semibold'
                        : 'border-white/12 text-[#C4C7CE] hover:bg-white/[0.06]'
                    }`}
                  >
                    ≥ {w.toFixed(1)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 6. Época / período (dinámico) */}
          {facets.epochs.length > 0 && (
            <div className="space-y-1.5 border-t border-white/[0.08] pt-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
                Época / período ({facets.epochs.length})
              </div>
              <div className={`space-y-1 ${facets.epochs.length > 6 ? 'max-h-36 overflow-y-auto pr-1' : ''}`}>
                {facets.epochs.map((ep) => (
                  <label
                    key={ep.label}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-white/[0.04] cursor-pointer text-xs text-[#E3E3E3]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={filters.selectedEpochs.includes(ep.label)}
                        onChange={() => toggleArrayItem('selectedEpochs', ep.label)}
                        className="accent-[#8BB4E0] w-3.5 h-3.5 cursor-pointer shrink-0"
                      />
                      <span className="truncate">{ep.label}</span>
                    </span>
                    <span className="text-[10px] text-[#9AA0A6] shrink-0">({ep.count})</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* 7. Región / ámbito geográfico (dinámico, con scroll si > 6) */}
          {facets.regions.length > 0 && (
            <div className="space-y-1.5 border-t border-white/[0.08] pt-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
                Región / ámbito ({facets.regions.length})
              </div>
              <div className={`space-y-1 ${facets.regions.length > 6 ? 'max-h-36 overflow-y-auto pr-1' : ''}`}>
                {facets.regions.map((rg) => (
                  <label
                    key={rg.label}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-white/[0.04] cursor-pointer text-xs text-[#E3E3E3]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={filters.selectedRegions.includes(rg.label)}
                        onChange={() => toggleArrayItem('selectedRegions', rg.label)}
                        className="accent-[#8BB4E0] w-3.5 h-3.5 cursor-pointer shrink-0"
                      />
                      <span className="truncate">{rg.label}</span>
                    </span>
                    <span className="text-[10px] text-[#9AA0A6] shrink-0">({rg.count})</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* 8. Auditoría editorial (calidad de sala) */}
          <div className="space-y-1.5 border-t border-white/[0.08] pt-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
              Auditoría editorial
            </div>
            <label className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-white/[0.04] cursor-pointer text-xs text-[#E3E3E3]">
              <span>Solo con imagen</span>
              <input
                type="checkbox"
                checked={filters.onlyWithImage}
                onChange={(e) => setFilters((p) => ({ ...p, onlyWithImage: e.target.checked }))}
                className="accent-[#8BB4E0] w-3.5 h-3.5 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-white/[0.04] cursor-pointer text-xs text-[#E3E3E3]">
              <span>Solo con fuente / cita</span>
              <input
                type="checkbox"
                checked={filters.onlyWithCitation}
                onChange={(e) => setFilters((p) => ({ ...p, onlyWithCitation: e.target.checked }))}
                className="accent-[#8BB4E0] w-3.5 h-3.5 cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
