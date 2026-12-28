// src/components/bento-graph/canvas/BentoFiltersPopover.tsx
// Menú flotante compacto ("Filtros ▼") en la barra inferior de bento-hubs.
// - Sin duplicar TIPOS DE VÍNCULO (eso vive únicamente en Conexiones ▼).
// - Cabecera fija (con resumen compacto de filtros activos) + cuerpo con scroll + pie fijo con "Limpiar filtros".
// - Épocas agrupadas cronológicamente y Regiones normalizadas con buscador y "Otras regiones (N)".

import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface RoomFilterState {
  selectionBehavior: 'dim' | 'hide';
  hideEdgeLabelsAtRest: boolean;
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
  epochs: Array<{ label: string; count: number; sortKey: number }>;
  regions: Array<{ label: string; count: number }>;
  otherRegionLabels: string[];
}

export const OTHER_REGIONS_KEY = '__OTHER_REGIONS__';

interface BentoFiltersPopoverProps {
  isOpen: boolean;
  setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  filters: RoomFilterState;
  setFilters: React.Dispatch<React.SetStateAction<RoomFilterState>>;
  facets: DynamicRoomFacets;
  activeCount: number;
  isolatedCount?: number;
  onClearAll: () => void;
}

export const BentoFiltersPopover: React.FC<BentoFiltersPopoverProps> = ({
  isOpen,
  setIsOpen,
  filters,
  setFilters,
  facets,
  activeCount,
  isolatedCount = 0,
  onClearAll
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [regionQuery, setRegionQuery] = useState('');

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

  const toggleArrayItem = (key: 'selectedEpochs' | 'selectedRegions', value: string) => {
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

  const activeSummary = useMemo(() => {
    const items: string[] = [];
    if (filters.selectionBehavior === 'hide') items.push('Ocultar resto');
    if (filters.hideEdgeLabelsAtRest) items.push('Sin etiquetas');
    if (filters.minWeight !== null) items.push(`Peso ≥ ${filters.minWeight.toFixed(1)}`);
    if (filters.onlyBridgeOrCentral) items.push('Puentes');
    if (filters.selectedEpochs.length > 0) items.push(`${filters.selectedEpochs.length} época(s)`);
    if (filters.selectedRegions.length > 0) items.push(`${filters.selectedRegions.length} región(es)`);
    if (filters.onlyWithImage) items.push('Con imagen');
    if (filters.onlyWithCitation) items.push('Con cita');
    if (isolatedCount > 0) items.push(`Grupo aislado (${isolatedCount})`);
    return items;
  }, [filters, isolatedCount]);

  const filteredRegions = useMemo(() => {
    const q = regionQuery.trim().toLowerCase();
    if (!q) return facets.regions;
    return facets.regions.filter((r) => r.label.toLowerCase().includes(q));
  }, [facets.regions, regionQuery]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs cursor-pointer transition border focus:outline-none ${
          activeCount > 0 || isOpen
            ? 'bg-[#8BB4E0]/18 border-[#8BB4E0]/45 text-white font-semibold'
            : 'border-transparent text-[#9AA0A6] hover:bg-white/[0.06] hover:text-white'
        }`}
        title="Filtros dinámicos de sala y limpieza visual"
      >
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 transition ${
            activeCount > 0 ? 'bg-[#8BB4E0]' : 'bg-white/25'
          }`}
        />
        <span>{activeCount > 0 ? `Filtros (${activeCount})` : 'Filtros'}</span>
        <span className="text-[9px] opacity-65">{isOpen ? '▲' : '▼'}</span>
      </button>

      {isOpen && (
        <div
          data-grafo-surface="popover"
          className="absolute bottom-full mb-2.5 left-0 sm:left-auto sm:right-0 w-[min(360px,calc(100vw-2rem))] max-h-[72vh] flex flex-col bg-[#18191C]/98 backdrop-blur-xl border border-white/[0.14] rounded-2xl shadow-2xl z-50 text-left overflow-hidden"
        >
          {/* CABECERA FIJA */}
          <div className="px-3.5 py-2.5 border-b border-white/[0.08] shrink-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                Filtros de sala{activeCount > 0 ? ` · ${activeCount} activo${activeCount > 1 ? 's' : ''}` : ''}
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-[11px] text-[#9AA0A6] hover:text-white cursor-pointer px-1.5 py-0.5 rounded-md focus:outline-none"
                title="Cerrar (Esc)"
              >
                ✕
              </button>
            </div>
            {activeSummary.length > 0 && (
              <div className="text-[10.5px] text-[#8BB4E0] truncate">
                Activos: {activeSummary.join(' · ')}
              </div>
            )}
          </div>

          {/* CUERPO INTERNO CON SCROLL */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3.5">
            {/* 1. Comportamiento al seleccionar: Atenuar resto / Ocultar resto */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
                Al seleccionar o filtrar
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
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition focus:outline-none ${
                      filters.selectionBehavior === opt.id
                        ? 'bg-[#B3D9FF] text-[#0C2340] font-semibold'
                        : 'text-[#C4C7CE] hover:bg-white/[0.06]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Limpieza de líneas + 3. Solo nodos puente / centrales */}
            <div className="space-y-1">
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
                    className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer transition border focus:outline-none ${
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
                      className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer transition border focus:outline-none ${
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

            {/* 5. Época / período (agrupado cronológicamente) */}
            {facets.epochs.length > 0 && (
              <div className="space-y-1.5 border-t border-white/[0.08] pt-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
                  Época / período ({facets.epochs.length})
                </div>
                <div className="space-y-1">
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

            {/* 6. Región / ámbito geográfico (normalizado + Otras regiones + buscador si >6) */}
            {(facets.regions.length > 0 || facets.otherRegionLabels.length > 0) && (
              <div className="space-y-1.5 border-t border-white/[0.08] pt-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
                  Región / ámbito ({facets.regions.length + (facets.otherRegionLabels.length > 0 ? 1 : 0)})
                </div>
                {facets.regions.length > 6 && (
                  <input
                    type="text"
                    value={regionQuery}
                    onChange={(e) => setRegionQuery(e.target.value)}
                    placeholder="Filtrar región..."
                    className="w-full px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/12 text-xs text-white placeholder-[#9AA0A6] outline-none"
                  />
                )}
                <div className={`space-y-1 ${filteredRegions.length > 6 ? 'max-h-36 overflow-y-auto pr-1' : ''}`}>
                  {filteredRegions.map((rg) => (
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
                  {!regionQuery.trim() && facets.otherRegionLabels.length > 0 && (
                    <label className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-white/[0.04] cursor-pointer text-xs text-[#C4C7CE]">
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={filters.selectedRegions.includes(OTHER_REGIONS_KEY)}
                          onChange={() => toggleArrayItem('selectedRegions', OTHER_REGIONS_KEY)}
                          className="accent-[#8BB4E0] w-3.5 h-3.5 cursor-pointer shrink-0"
                        />
                        <span className="truncate">Otras regiones</span>
                      </span>
                      <span className="text-[10px] text-[#9AA0A6] shrink-0">
                        ({facets.otherRegionLabels.length})
                      </span>
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* 7. Auditoría editorial */}
            <div className="space-y-1 border-t border-white/[0.08] pt-2.5">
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

          {/* PIE FIJO SIEMPRE VISIBLE SIN SCROLL */}
          <div className="px-3.5 py-2.5 border-t border-white/[0.08] shrink-0 flex items-center justify-between gap-2 bg-black/15">
            <button
              type="button"
              disabled={activeCount === 0}
              onClick={onClearAll}
              className="px-3 py-1.5 rounded-full bg-[#B3D9FF] hover:bg-[#96CAFF] disabled:opacity-35 text-[#0C2340] text-[11px] font-semibold cursor-pointer disabled:cursor-not-allowed transition focus:outline-none"
            >
              Limpiar filtros{activeCount > 0 ? ` (${activeCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] text-[#E3E3E3] text-[11px] font-medium cursor-pointer transition focus:outline-none"
            >
              Listo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
