// src/components/bento-graph/canvas/BentoTopDock.tsx
// Barra superior única minimalista estilo Google Search Dark Material You (48px)
// Un único selector de Universo, filtros limpios y botón pill del Asistente Smart.

import React from 'react';
import type { BentoHub } from '../../../lib/bentoGraphDb';
import type { CanvasViewMode } from '../BentoGraphCanvas';

interface BentoTopDockProps {
  viewMode: CanvasViewMode | 'gallery';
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
  showAnaliticaLayer?: boolean;
  setShowAnaliticaLayer?: React.Dispatch<React.SetStateAction<boolean>>;
  showAnalogicaLayer?: boolean;
  setShowAnalogicaLayer?: React.Dispatch<React.SetStateAction<boolean>>;
  isAssistantOpen: boolean;
  onToggleAssistant: () => void;
  focusCount: number;
}

const MODE_TITLES: Record<CanvasViewMode | 'gallery', string> = {
  mindmap: 'Mapa Mental',
  orbital: 'Red Orbital',
  lineage: 'Árbol de Linaje',
  timeline: 'Línea Temporal',
  map: 'Mapa Geográfico',
  cytoscape: 'Red Cytoscape',
  gallery: 'Galería Epocal'
};

export const BentoTopDock: React.FC<BentoTopDockProps> = ({
  viewMode,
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
  setShowGeoBackdrop,
  showAnaliticaLayer = true,
  setShowAnaliticaLayer,
  showAnalogicaLayer = true,
  setShowAnalogicaLayer,
  isAssistantOpen,
  onToggleAssistant,
  focusCount
}) => {
  return (
    <header className="h-12 shrink-0 px-4 bg-[#131314] border-b border-white/[0.06] flex items-center justify-between gap-3 z-20 select-none">
      {/* IZQUIERDA: CÁPSULA ÚNICA DE UNIVERSO ESTILO GOOGLE SEARCH */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full bg-[#1E1F20] text-[11px] font-medium text-[#C4C7C5] border border-white/[0.06] shrink-0">
          {MODE_TITLES[viewMode]}
        </span>

        <div className="flex items-center bg-[#1E1F20] hover:bg-[#242628] border border-white/[0.08] focus-within:border-[#8AB4F8]/50 rounded-full px-3 py-1 transition max-w-full">
          <svg
            className="w-3.5 h-3.5 text-[#9AA0A6] mr-2 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <select
            aria-label="Seleccionar Universo o Hub"
            value={currentHubId || ''}
            onChange={(e) => onSelectHub(e.target.value || undefined)}
            className="bg-transparent text-xs font-normal text-[#E3E3E3] outline-none cursor-pointer max-w-[200px] sm:max-w-[300px] truncate"
          >
            <option value="" className="bg-[#1E1F20] text-[#E3E3E3]">
              Red Global TGP ({nodesCount} nodos)
            </option>
            {hubs.map((h) => (
              <option key={h.id} value={h.id} className="bg-[#1E1F20] text-[#E3E3E3]">
                {h.title} {h.era ? `(${h.era})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* DERECHA: FILTROS LIMPIOS + CAPAS + BOTÓN SPARKLE ASISTENTE */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Capas Analítica / Analógica (solo en vistas de red) */}
        {viewMode !== 'map' && viewMode !== 'gallery' && setShowAnaliticaLayer && setShowAnalogicaLayer && (
          <div className="hidden lg:flex items-center bg-[#1E1F20] border border-white/[0.07] rounded-full p-0.5">
            <button
              type="button"
              onClick={() => setShowAnaliticaLayer((v) => !v)}
              title="Capa Analítica: hechos, cronología y archivo (trazo continuo)"
              className={`px-2.5 py-1 rounded-full text-[11px] transition cursor-pointer ${
                showAnaliticaLayer
                  ? 'bg-[#282A2C] text-[#A8C7FA] font-medium'
                  : 'text-[#9AA0A6] hover:text-[#E3E3E3]'
              }`}
            >
              Analítica
            </button>
            <button
              type="button"
              onClick={() => setShowAnalogicaLayer((v) => !v)}
              title="Capa Analógica: resonancias y puentes de sentido TGP (trazo punteado)"
              className={`px-2.5 py-1 rounded-full text-[11px] transition cursor-pointer ${
                showAnalogicaLayer
                  ? 'bg-[#282A2C] text-[#F2C97D] font-medium'
                  : 'text-[#9AA0A6] hover:text-[#E3E3E3]'
              }`}
            >
              Analógica
            </button>
          </div>
        )}

        {/* Desplegable de Temas */}
        {availableTopics.length > 0 && viewMode !== 'gallery' && (
          <div ref={topicsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsTopicsMenuOpen((v) => !v)}
              className={`px-3 py-1.5 rounded-full text-xs cursor-pointer transition border flex items-center gap-1.5 ${
                selectedTopics.length > 0
                  ? 'bg-[#282A2C] text-[#A8C7FA] border-[#8AB4F8]/40 font-medium'
                  : 'bg-[#1E1F20] text-[#C4C7C5] border-white/[0.08] hover:bg-[#282A2C] hover:text-white'
              }`}
              title="Filtrar pensadores por temas"
            >
              <span>Temas</span>
              {selectedTopics.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#A8C7FA] text-[#041E49] text-[10px] font-semibold">
                  {selectedTopics.length}
                </span>
              )}
              <span className="text-[9px] opacity-65">{isTopicsMenuOpen ? '▲' : '▼'}</span>
            </button>

            {isTopicsMenuOpen && (
              <div className="absolute right-0 mt-2 w-72 max-h-84 overflow-y-auto bg-[#1E1F20] border border-white/10 rounded-2xl p-3 shadow-2xl z-50 space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                  <div className="text-xs font-medium text-[#E3E3E3]">Filtrar por temas</div>
                  <button
                    type="button"
                    onClick={onClearTopics}
                    className="text-[11px] text-[#A8C7FA] hover:underline cursor-pointer"
                  >
                    Todos ({hubScopedNodesCount})
                  </button>
                </div>

                <div className="space-y-1">
                  {availableTopics.map(({ topic, count }) => {
                    const isSelected = selectedTopics.includes(topic);
                    return (
                      <div
                        key={topic}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs cursor-pointer transition select-none ${
                          isSelected
                            ? 'bg-[#004A77]/50 text-[#C2E7FF] font-medium'
                            : 'text-[#C4C7C5] hover:bg-[#282A2C] hover:text-white'
                        }`}
                        onClick={() => toggleTopicPill(topic)}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] border ${
                              isSelected
                                ? 'bg-[#A8C7FA] border-[#A8C7FA] text-[#041E49] font-bold'
                                : 'border-white/20'
                            }`}
                          >
                            {isSelected ? '✓' : ''}
                          </span>
                          <span>{topic}</span>
                        </div>
                        <span className="text-[10px] text-[#9AA0A6]">{count}</span>
                      </div>
                    );
                  })}
                </div>

                {selectedTopics.length > 0 && (
                  <div className="pt-2 border-t border-white/[0.08] text-[10px] text-[#9AA0A6] flex items-center justify-between">
                    <span>
                      Mostrando <strong className="text-[#E3E3E3]">{filteredNodesCount}</strong> nodos
                    </span>
                    <span>
                      <strong className="text-[#A8C7FA]">{clustersCount}</strong> racimos
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Toggle discreto de Fondo Geo */}
        {viewMode !== 'map' && viewMode !== 'gallery' && viewMode !== 'cytoscape' && (
          <button
            type="button"
            onClick={() => setShowGeoBackdrop((v) => !v)}
            className={`px-2.5 py-1.5 rounded-full text-xs cursor-pointer transition border ${
              showGeoBackdrop
                ? 'bg-[#282A2C] border-[#8AB4F8]/40 text-[#A8C7FA]'
                : 'bg-[#1E1F20] border-white/[0.08] text-[#9AA0A6] hover:text-[#E3E3E3]'
            }`}
            title="Activar/ocultar mapa geográfico de fondo"
          >
            Geo
          </button>
        )}

        {/* Botón Pill Estilo Gemini App: ✨ Asistente */}
        <button
          type="button"
          onClick={onToggleAssistant}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition border ${
            isAssistantOpen
              ? 'bg-[#004A77] border-[#8AB4F8]/40 text-[#C2E7FF]'
              : 'bg-[#1E1F20] border-white/[0.08] text-[#E3E3E3] hover:bg-[#282A2C]'
          }`}
          title="Abrir Asistente Smart TGP (Biblioteca Turso · Abierto · Híbrido · Crear Post)"
        >
          <svg className="w-3.5 h-3.5 text-[#A8C7FA]" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2c.4 4.8 3.2 7.6 8 8-4.8.4-7.6 3.2-8 8-.4-4.8-3.2-7.6-8-8 4.8-.4 7.6-3.2 8-8Z" />
          </svg>
          <span>Asistente</span>
          {focusCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-[#A8C7FA]/20 text-[#A8C7FA] text-[10px]">
              {focusCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
