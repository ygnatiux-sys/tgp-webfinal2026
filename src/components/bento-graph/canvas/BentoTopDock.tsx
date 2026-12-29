// src/components/bento-graph/canvas/BentoTopDock.tsx
// Barra superior única minimalista estilo Google Search Dark Material You (48px)
// Un único selector de Universo, filtros limpios y botón pill del Asistente Smart.

import React from 'react';
import type { BentoHub, BentoSala } from '../../../lib/bentoGraphDb';
import type { CanvasViewMode } from '../BentoGraphCanvas';

export interface TopDockPuzzleItem {
  slug: string;
  titulo?: string;
  categoria_hub?: string | null;
  estado?: 'borrador' | 'publicado';
  total_edges?: number;
}

interface BentoTopDockProps {
  viewMode: CanvasViewMode | 'gallery';
  currentHubId?: string;
  onSelectHub: (hubId?: string) => void;
  puzzles?: TopDockPuzzleItem[];
  activePuzzleSlug?: string | null;
  onSelectPuzzle?: (slug: string) => void;
  onTogglePuzzleState?: () => void;
  togglingPuzzleState?: boolean;
  salas?: BentoSala[];
  activeSala?: BentoSala | null;
  onGoToLobby?: () => void;
  onGoToSala?: (slug: string) => void;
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
  isPresenting?: boolean;
  onTogglePresent?: () => void;
  grafoTheme?: 'dark' | 'cielo' | 'pizarra' | 'cozy';
  onSelectGrafoTheme?: (theme: 'dark' | 'cielo' | 'pizarra' | 'cozy') => void;
  grafoScale?: 'normal' | 'medium' | 'large';
  onSelectGrafoScale?: (scale: 'normal' | 'medium' | 'large') => void;
  estatutoMode?: 'canonico' | 'semilla_chat' | 'todos';
  onSelectEstatutoMode?: (mode: 'canonico' | 'semilla_chat' | 'todos') => void;
}

const MODE_TITLES: Record<CanvasViewMode | 'gallery', string> = {
  mindmap: 'Mapa Mental',
  orbital: 'Red Orbital',
  lineage: 'Árbol de Linaje',
  timeline: 'Línea Temporal',
  map: 'Mapa Geográfico',
  cytoscape: 'Red Cytoscape',
  sigma: 'Métricas Sigma',
  dissection: 'Mesa de Disección',
  gallery: 'Galería Epocal'
};

export const BentoTopDock: React.FC<BentoTopDockProps> = ({
  viewMode,
  currentHubId,
  onSelectHub,
  puzzles = [],
  activePuzzleSlug = null,
  onSelectPuzzle,
  onTogglePuzzleState,
  togglingPuzzleState = false,
  salas = [],
  activeSala = null,
  onGoToLobby,
  onGoToSala,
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
  focusCount,
  isPresenting = false,
  onTogglePresent,
  grafoTheme = 'dark',
  onSelectGrafoTheme,
  grafoScale = 'normal',
  onSelectGrafoScale,
  estatutoMode = 'canonico',
  onSelectEstatutoMode
}) => {
  return (
    <header
      data-grafo-chrome="top"
      className="h-12 shrink-0 px-4 bg-[#131314] border-b border-white/[0.06] flex items-center justify-between gap-3 z-20 select-none transition-colors duration-200"
    >
      {/* IZQUIERDA: ACCESO CABINA + BREADCRUMB DE SALAS + SELECTOR AGRUPADO POR SALA */}
      <div className="flex items-center gap-2 min-w-0">
        <a
          href="/tgp-app/"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1E1F20] hover:bg-[#282A2C] text-[#A8C7FA] border border-white/[0.10] text-[11px] font-medium no-underline shrink-0 transition"
          title="Volver a la Cabina Única TGP (/tgp-app/)"
        >
          <span aria-hidden="true">☰</span>
          <span className="hidden sm:inline">Cabina</span>
        </a>
        {onGoToLobby && (
          <nav className="flex items-center gap-1.5 text-[11px] font-mono text-[#ABA69B] shrink-0">
            <button
              type="button"
              onClick={onGoToLobby}
              className="px-2 py-1 rounded-full bg-[#1E1F20] hover:bg-[#282A2C] text-[#DFBE82] border border-[#DFBE82]/25 cursor-pointer transition"
              title="Volver al Vestíbulo de Salas"
            >
              Salas
            </button>
            {activeSala && onGoToSala && (
              <>
                <span className="opacity-40">›</span>
                <button
                  type="button"
                  onClick={() => onGoToSala(activeSala.slug)}
                  className="hidden lg:inline-block max-w-[160px] truncate hover:text-[#DFBE82] cursor-pointer transition"
                  title={`Volver a la Sala ${activeSala.titulo}`}
                >
                  {activeSala.titulo}
                </button>
              </>
            )}
            <span className="opacity-40 hidden sm:inline">›</span>
          </nav>
        )}

        <span className="hidden xl:inline-flex items-center px-2.5 py-1 rounded-full bg-[#1E1F20] text-[11px] font-medium text-[#C4C7C5] border border-white/[0.06] shrink-0">
          {MODE_TITLES[viewMode]}
        </span>

        <div className="flex items-center bg-[#1E1F20] hover:bg-[#242628] border border-white/[0.08] focus-within:border-[#DFBE82]/50 rounded-full px-3 py-1 transition max-w-full">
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
            aria-label="Seleccionar Constelación agrupada por Sala o Puzzle Temático"
            value={activePuzzleSlug ? `puzzle:${activePuzzleSlug}` : currentHubId || ''}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith('puzzle:') && onSelectPuzzle) {
                onSelectPuzzle(val.slice(7));
              } else {
                onSelectHub(val || undefined);
              }
            }}
            className="bg-transparent text-xs font-normal text-[#E3E3E3] outline-none cursor-pointer max-w-[190px] sm:max-w-[290px] truncate"
          >
            <option value="" className="bg-[#1E1F20] text-[#E3E3E3]">
              Red Global TGP ({nodesCount} nodos)
            </option>
            {puzzles.length > 0 && (
              <optgroup label="Puzzles Temáticos" className="bg-[#141518] text-[#DFBE82]">
                {puzzles.map((p) => (
                  <option key={p.slug} value={`puzzle:${p.slug}`} className="bg-[#1E1F20] text-[#E3E3E3]">
                    {p.estado === 'publicado' ? '🌐' : '🔒'} {p.titulo || p.slug} ({p.total_edges ?? 0})
                  </option>
                ))}
              </optgroup>
            )}
            {salas.length > 0
              ? salas.map((s) => {
                  const salaHubs = hubs.filter(
                    (h) => (h.sala_slug || 'transmision-y-hermetismo') === s.slug
                  );
                  if (!salaHubs.length) return null;
                  return (
                    <optgroup key={s.id} label={s.titulo} className="bg-[#141518] text-[#DFBE82]">
                      {salaHubs.map((h) => (
                        <option key={h.id} value={h.id} className="bg-[#1E1F20] text-[#E3E3E3]">
                          {h.title} {h.era ? `(${h.era})` : ''}
                        </option>
                      ))}
                    </optgroup>
                  );
                })
              : hubs.map((h) => (
                  <option key={h.id} value={h.id} className="bg-[#1E1F20] text-[#E3E3E3]">
                    {h.title} {h.era ? `(${h.era})` : ''}
                  </option>
                ))}
          </select>
        </div>

        {activePuzzleSlug && onTogglePuzzleState && (() => {
          const activeP = puzzles.find((p) => p.slug === activePuzzleSlug);
          const isPub = activeP?.estado === 'publicado';
          return (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={togglingPuzzleState}
                onClick={() => {
                  const msg = isPub
                    ? `¿Pasar "${activeP?.titulo || activePuzzleSlug}" a 🔒 Borrador (oculto en Atlas público)?`
                    : `¿Publicar "${activeP?.titulo || activePuzzleSlug}" en 🌐 Atlas público?`;
                  if (window.confirm(msg)) {
                    onTogglePuzzleState();
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono border cursor-pointer transition shrink-0 disabled:opacity-50 ${
                  isPub
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40 hover:bg-emerald-900/60'
                    : 'bg-[#221E18] text-[#DFBE82] border-[#DFBE82]/35 hover:bg-[#2C261E]'
                }`}
                title="Alternar visibilidad pública del Puzzle (🔒 Borrador ↔ 🌐 Publicado)"
              >
                {togglingPuzzleState ? 'Guardando...' : isPub ? '🌐 Publicado' : '🔒 Borrador'}
              </button>
              {isPub && (
                <a
                  href={`https://atlas.thegreatpuzzleproject.com/sala/${encodeURIComponent(activePuzzleSlug)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Abrir esta sala publicada en Atlas TGP (lentes editoriales)"
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#1E1F20] text-[#A8C7FA] border border-[#8AB4F8]/35 hover:bg-[#282A2C] hover:border-[#A8C7FA]/65 transition shrink-0 no-underline"
                >
                  Abrir sala en Atlas ↗
                </a>
              )}
            </div>
          );
        })()}
      </div>

      {/* DERECHA: FILTROS LIMPIOS + BOTÓN SPARKLE ASISTENTE */}
      <div className="flex items-center gap-2 shrink-0">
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

        {/* Selector de Carril Vivero (Oficial · Vivero · Fantasmas) */}
        {onSelectEstatutoMode && (
          <div
            className="inline-flex items-center rounded-full p-0.5 border border-white/12 bg-[#1E1F20]/90 text-[11px]"
            role="group"
            aria-label="Modo de estatuto del grafo"
            title="Alternar entre grafo Oficial (canónico), Vivero (semillas de chats) y Fantasmas (ambos)"
          >
            {([
              { id: 'canonico', label: 'Oficial', title: 'Solo nodos y aristas canónicos (métricas limpias)' },
              { id: 'semilla_chat', label: 'Vivero', title: 'Solo semillas de chats + nodos ancla' },
              { id: 'todos', label: 'Fantasmas', title: 'Oficial + semillas translúcidas superpuestas' }
            ] as const).map((opt) => {
              const active = estatutoMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectEstatutoMode(opt.id)}
                  aria-pressed={active}
                  title={opt.title}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition font-semibold ${
                    active
                      ? opt.id === 'canonico'
                        ? 'bg-[#B3D9FF] text-[#0C2340]'
                        : 'bg-[#38BDF8]/25 text-[#7DD3FC] border border-[#38BDF8]/40'
                      : 'text-[#C4C7C5] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Selector de tema visual (Noche · Cielo · Pizarra · Cozy) */}
        {onSelectGrafoTheme && (
          <div
            className="inline-flex items-center rounded-full p-0.5 border border-white/12 bg-[#1E1F20]/90 text-[11px]"
            role="group"
            aria-label="Seleccionar modo visual"
          >
            {([
              { id: 'dark', label: 'Noche', icon: '☾' },
              { id: 'cielo', label: 'Cielo', icon: '☁' },
              { id: 'pizarra', label: 'Pizarra', icon: '◼' },
              { id: 'cozy', label: 'Cozy', icon: '✦' }
            ] as const).map((opt) => {
              const active = grafoTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectGrafoTheme(opt.id)}
                  aria-pressed={active}
                  title={`Cambiar a modo ${opt.label}`}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer transition font-semibold ${
                    active
                      ? 'bg-[#B3D9FF] text-[#0C2340]'
                      : 'text-[#C4C7C5] hover:text-white'
                  }`}
                >
                  <span aria-hidden="true" className="text-[10px]">{opt.icon}</span>
                  <span className="hidden lg:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Escala global graduada estilo Google Pixel (Normal · Medio · Grande) */}
        {onSelectGrafoScale && (
          <div
            className="hidden sm:inline-flex items-center rounded-full p-0.5 border border-white/12 bg-[#1E1F20]/90 text-[11px]"
            role="group"
            aria-label="Tamaño global de visualización"
            title="Tamaño de visualización (Normal · Medio · Grande)"
          >
            {([
              { id: 'normal', label: 'A-', title: 'Tamaño Normal (100%)' },
              { id: 'medium', label: 'A', title: 'Tamaño Medio (108%)' },
              { id: 'large', label: 'A+', title: 'Tamaño Grande (116%)' }
            ] as const).map((opt) => {
              const active = grafoScale === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectGrafoScale(opt.id)}
                  aria-pressed={active}
                  title={opt.title}
                  className={`px-2 py-1 rounded-full cursor-pointer transition font-semibold ${
                    active
                      ? 'bg-[#B3D9FF] text-[#0C2340]'
                      : 'text-[#C4C7C5] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Botón Presentación Audiovisual + Cara a Cara */}
        {viewMode !== 'gallery' && onTogglePresent && (
          <button
            type="button"
            onClick={onTogglePresent}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition border ${
              isPresenting
                ? 'bg-[#282A2C] border-white/25 text-white'
                : 'bg-[#1E1F20] border-white/[0.08] text-[#C4C7C5] hover:bg-[#282A2C] hover:text-white'
            }`}
            title="Modo Presentación (Fondo Vivo + GSAP + Cara a Cara DESMONTA_A + Segunda Pantalla)"
          >
            <span className="text-[10px]">▶</span>
            <span className="hidden sm:inline">Presentar</span>
          </button>
        )}

        {/* Enlace discreto al Rasero Editorial dedicado */}
        <a
          href={
            activePuzzleSlug
              ? `/tgp-app/rasero?sala=${encodeURIComponent(activePuzzleSlug)}`
              : '/tgp-app/rasero'
          }
          target="_blank"
          rel="noopener noreferrer"
          className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#1E1F20] hover:bg-[#282A2C] border border-white/[0.08] text-xs font-medium text-[#A8C7FA] no-underline transition"
          title="Abrir Mesa de Cosecha / Rasero Editorial en página dedicada"
        >
          <span>Rasero</span>
          <span aria-hidden="true">↗</span>
        </a>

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
