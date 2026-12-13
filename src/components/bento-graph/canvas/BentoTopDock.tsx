// src/components/bento-graph/canvas/BentoTopDock.tsx
import React from 'react';
import type { BentoHub } from '../../../lib/bentoGraphDb';
import type { CanvasViewMode } from '../BentoGraphCanvas';

interface BentoTopDockProps {
  viewMode: CanvasViewMode;
  setViewMode: (mode: CanvasViewMode) => void;
  currentHubId?: string;
  onSelectHub: (hubId?: string) => void;
  hubs: BentoHub[];
  nodesCount: number;
  availableTopics: { topic: string; count: number }[];
  selectedTopics: string[];
  toggleTopicPill: (topic: string) => void;
  onClearTopics: () => void;
  isTopicsMenuOpen: boolean;
  setIsTopicsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  topicsMenuRef: React.RefObject<HTMLDivElement | null>;
  hubScopedNodesCount: number;
  filteredNodesCount: number;
  clustersCount: number;
  showGeoBackdrop: boolean;
  setShowGeoBackdrop: React.Dispatch<React.SetStateAction<boolean>>;
}

export const BentoTopDock: React.FC<BentoTopDockProps> = ({
  viewMode,
  setViewMode,
  currentHubId,
  onSelectHub,
  hubs,
  nodesCount,
  availableTopics,
  selectedTopics,
  toggleTopicPill,
  onClearTopics,
  isTopicsMenuOpen,
  setIsTopicsMenuOpen,
  topicsMenuRef,
  hubScopedNodesCount,
  filteredNodesCount,
  clustersCount,
  showGeoBackdrop,
  setShowGeoBackdrop
}) => {
  return (
    <div className="absolute top-3 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-2.5 pointer-events-auto">
      {/* GRUPO IZQUIERDO: SELECTOR DE MODO + UNIVERSO / HUB */}
      <div className="flex flex-wrap items-center gap-2 bg-[#1E2024]/92 backdrop-blur-md p-1.5 rounded-[10px] border border-white/10 shadow-lg">
        {/* Selector de Modo */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-light text-[#9AA0A6] pl-1">Modo:</span>
          <select
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value as CanvasViewMode)}
            className="bg-[#141619] border border-white/12 rounded-lg px-2.5 py-1 text-xs font-normal text-white outline-none focus:border-[#A8C7FA] cursor-pointer"
          >
            <option value="mindmap">🧠 Mapa Mental (Notebook)</option>
            <option value="orbital">🪐 Red Orbital (Kumu)</option>
            <option value="lineage">🌳 Árbol de Linaje (MyHeritage)</option>
            <option value="timeline">⏳ Timeline por Décadas</option>
            <option value="map">🗺️ Mapa Geográfico 1:1 (Leaflet)</option>
            <option value="cytoscape">🔮 Red Cytoscape (Retratos + Semillas)</option>
          </select>
        </div>

        <span className="text-white/15 mx-0.5">|</span>

        {/* Selector de Universo / Hub Histórico */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wider text-[#9AA0A6]">Universo:</span>
          <select
            value={currentHubId || ''}
            onChange={(e) => onSelectHub(e.target.value || undefined)}
            className="bg-[#141619] border border-white/12 rounded-lg px-2.5 py-1 text-xs font-light text-white outline-none focus:border-[#A8C7FA] cursor-pointer max-w-56 sm:max-w-72 truncate"
          >
            <option value="">🌐 Red Global TGP ({nodesCount} nodos)</option>
            {hubs.map((h) => (
              <option key={h.id} value={h.id}>
                🏛️ {h.title} {h.era ? `(${h.era})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* GRUPO DERECHO: FILTRO DE TEMAS DESPLEGABLE + MODO HÍBRIDO FONDO GEO */}
      <div className="flex items-center gap-2">
        {/* DESPLEGABLE DE TEMAS / SABERES */}
        {availableTopics.length > 0 && (
          <div ref={topicsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsTopicsMenuOpen((v) => !v)}
              className={`px-3 py-1.5 rounded-[10px] text-xs font-medium tracking-wide cursor-pointer transition border flex items-center gap-1.5 shadow-lg ${
                selectedTopics.length > 0
                  ? 'bg-[#E5C158]/22 text-[#E5C158] border-[#E5C158]/60 shadow-xs'
                  : 'bg-[#1E2024]/92 backdrop-blur-md text-[#C4C7CE] border-white/10 hover:text-white hover:border-white/25'
              }`}
              title="Filtrar pensadores por temas y recalcular Louvain en tiempo real"
            >
              <span>🏷️ Temas</span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] ${
                  selectedTopics.length > 0
                    ? 'bg-[#E5C158] text-[#141619] font-bold'
                    : 'bg-white/10 text-[#9AA0A6]'
                }`}
              >
                {selectedTopics.length > 0 ? selectedTopics.length : 'Todos'}
              </span>
              <span className="text-[9px] opacity-70 ml-0.5">{isTopicsMenuOpen ? '▲' : '▼'}</span>
            </button>

            {/* MENÚ FLOTANTE DESPLEGABLE DE TEMAS */}
            {isTopicsMenuOpen && (
              <div className="absolute right-0 mt-2 w-72 max-h-84 overflow-y-auto bg-[#1E2024]/98 backdrop-blur-xl border border-white/15 rounded-[12px] p-3 shadow-2xl z-50 animate-fade-in space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <div>
                    <div className="text-[11px] font-medium text-white tracking-wide">
                      Filtro de Saberes / Temas
                    </div>
                    <div className="text-[9px] text-[#9AA0A6]">Recalcula Louvain en tiempo real</div>
                  </div>
                  <button
                    type="button"
                    onClick={onClearTopics}
                    className="text-[10px] text-[#A8C7FA] hover:underline cursor-pointer"
                  >
                    Restablecer ({hubScopedNodesCount})
                  </button>
                </div>

                <div className="space-y-1">
                  {availableTopics.map(({ topic, count }) => {
                    const isSelected = selectedTopics.includes(topic);
                    return (
                      <div
                        key={topic}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition select-none ${
                          isSelected
                            ? 'bg-[#E5C158]/18 text-[#E5C158] font-medium'
                            : 'text-[#C4C7CE] hover:bg-white/6 hover:text-white'
                        }`}
                        onClick={() => toggleTopicPill(topic)}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] border ${
                              isSelected
                                ? 'bg-[#E5C158] border-[#E5C158] text-[#141619] font-bold'
                                : 'border-white/20'
                            }`}
                          >
                            {isSelected ? '✓' : ''}
                          </span>
                          <span>{topic}</span>
                        </div>
                        <span className="text-[10px] text-[#8E939B] font-light">({count})</span>
                      </div>
                    );
                  })}
                </div>

                {selectedTopics.length > 0 && (
                  <div className="pt-2 border-t border-white/10 text-[10px] text-[#A8C7FA] flex items-center justify-between">
                    <span>
                      Subgrafo: <strong className="text-white">{filteredNodesCount}</strong> pensadores
                    </span>
                    <span>
                      <strong className="text-[#E5C158]">{clustersCount}</strong> clústeres
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Toggle Modo Híbrido: Mapa de Fondo 1:1 detrás del Grafo D3 */}
        {viewMode !== 'map' && (
          <button
            onClick={() => setShowGeoBackdrop((v) => !v)}
            className={`px-3 py-1.5 rounded-[10px] text-xs tracking-wide cursor-pointer transition border shadow-lg ${
              showGeoBackdrop
                ? 'bg-[#E5C158]/20 border-[#E5C158]/60 text-[#E5C158] font-medium shadow-xs'
                : 'bg-[#1E2024]/92 backdrop-blur-md border-white/10 text-[#C4C7CE] hover:text-white'
            }`}
            title="Desvanecer el fondo negro y activar el Mapa Geográfico 1:1 detrás del grafo D3"
          >
            🌍 Fondo Geo: {showGeoBackdrop ? 'ON' : 'OFF'}
          </button>
        )}
      </div>
    </div>
  );
};

