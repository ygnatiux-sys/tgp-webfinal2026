// src/components/bento-graph/canvas/BentoBottomDock.tsx
// HUD monocromático minimalista 2027: cápsula única translúcida con borde 1px,
// micro-puntos de 6px por capa/estado y botón (?) con popover para el Glosario.

import React, { useEffect, useRef, useState } from 'react';
import {
  EDGE_CATEGORY_META,
  type EdgeCategory
} from '../../../lib/graphOntology';
import type { MindmapSubLayout } from '../layouts/mindmapLayout';
import {
  BentoFiltersPopover,
  type DynamicRoomFacets,
  type RoomFilterState
} from './BentoFiltersPopover';

interface BentoBottomDockProps {
  viewMode?: string;
  mindmapSubLayout?: MindmapSubLayout;
  setMindmapSubLayout?: React.Dispatch<React.SetStateAction<MindmapSubLayout>>;
  onCenterView?: () => void;
  clustersCount: number;
  showClusterHulls: boolean;
  setShowClusterHulls: React.Dispatch<React.SetStateAction<boolean>>;
  showAnaliticaLayer: boolean;
  setShowAnaliticaLayer: React.Dispatch<React.SetStateAction<boolean>>;
  showAnalogicaLayer: boolean;
  setShowAnalogicaLayer: React.Dispatch<React.SetStateAction<boolean>>;
  categoryFilter: EdgeCategory | 'ALL';
  setCategoryFilter: (cat: EdgeCategory | 'ALL') => void;
  selectedRelationType?: string | null;
  setSelectedRelationType?: (code: string | null) => void;
  isRelationsMenuOpen: boolean;
  setIsRelationsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  relationsMenuRef: React.RefObject<HTMLDivElement | null>;
  showTimeFilter: boolean;
  setShowTimeFilter: React.Dispatch<React.SetStateAction<boolean>>;
  timeMinYear: number;
  timeMaxYear: number;
  isFiltersMenuOpen?: boolean;
  setIsFiltersMenuOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  roomFilters?: RoomFilterState;
  setRoomFilters?: React.Dispatch<React.SetStateAction<RoomFilterState>>;
  dynamicRoomFacets?: DynamicRoomFacets;
  activeRoomFiltersCount?: number;
  isolatedCount?: number;
  onClearRoomFilters?: () => void;
  onOpenRelationScene?: (relationCode: string) => void;
  onOpenCategoryScene?: (cat: EdgeCategory) => void;
}

export const BentoBottomDock: React.FC<BentoBottomDockProps> = ({
  viewMode,
  mindmapSubLayout = 'compact',
  setMindmapSubLayout,
  onCenterView,
  clustersCount,
  showClusterHulls,
  setShowClusterHulls,
  showAnaliticaLayer,
  setShowAnaliticaLayer,
  showAnalogicaLayer,
  setShowAnalogicaLayer,
  categoryFilter,
  setCategoryFilter,
  selectedRelationType = null,
  setSelectedRelationType,
  isRelationsMenuOpen,
  setIsRelationsMenuOpen,
  relationsMenuRef,
  showTimeFilter,
  setShowTimeFilter,
  timeMinYear,
  timeMaxYear,
  isFiltersMenuOpen = false,
  setIsFiltersMenuOpen,
  roomFilters,
  setRoomFilters,
  dynamicRoomFacets,
  activeRoomFiltersCount = 0,
  isolatedCount = 0,
  onClearRoomFilters,
  onOpenRelationScene,
  onOpenCategoryScene
}) => {
  const [glossaryPinned, setGlossaryPinned] = useState(false);
  const [glossaryHover, setGlossaryHover] = useState(false);
  const [dockVisible, setDockVisible] = useState(true);
  const [dockManualLock, setDockManualLock] = useState(false);
  const [dockHovered, setDockHovered] = useState(false);
  const [dockFocusWithin, setDockFocusWithin] = useState(false);
  const glossaryRef = useRef<HTMLDivElement | null>(null);
  const dockLeaveTimerRef = useRef<number | null>(null);
  const initialHideTimerRef = useRef<number | null>(null);

  const hasOpenOverlay =
    isRelationsMenuOpen || isFiltersMenuOpen || showTimeFilter || glossaryPinned || glossaryHover;
  const totalActiveIndicator =
    activeRoomFiltersCount +
    (selectedRelationType ? 1 : 0) +
    (categoryFilter !== 'ALL' ? 1 : 0) +
    (!showAnaliticaLayer ? 1 : 0) +
    (!showAnalogicaLayer ? 1 : 0);

  const clearDockTimers = () => {
    if (dockLeaveTimerRef.current !== null) {
      window.clearTimeout(dockLeaveTimerRef.current);
      dockLeaveTimerRef.current = null;
    }
    if (initialHideTimerRef.current !== null) {
      window.clearTimeout(initialHideTimerRef.current);
      initialHideTimerRef.current = null;
    }
  };

  // Auto-ocultado inicial tras 400ms de inactividad (si no hay interacción ni menús abiertos)
  useEffect(() => {
    initialHideTimerRef.current = window.setTimeout(() => {
      setDockVisible(false);
    }, 400);
    return clearDockTimers;
  }, []);

  // Ocultar apenas el usuario hace scroll/drag sobre el lienzo (si no está bloqueado por menú/hover/foco)
  useEffect(() => {
    const onCanvasInteract = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-grafo-bottom-dock="true"]')) return;
      if (!hasOpenOverlay && !dockHovered && !dockFocusWithin) {
        setDockManualLock(false);
        setDockVisible(false);
      }
    };
    window.addEventListener('wheel', onCanvasInteract, { passive: true });
    window.addEventListener('pointerdown', onCanvasInteract, { passive: true });
    return () => {
      window.removeEventListener('wheel', onCanvasInteract);
      window.removeEventListener('pointerdown', onCanvasInteract);
    };
  }, [hasOpenOverlay, dockHovered, dockFocusWithin]);

  // Atajo de teclado C o H para alternar mostrar/ocultar la barra inferior
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || (e.target as HTMLElement | null)?.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'c' || e.key === 'C' || e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        clearDockTimers();
        setDockVisible((prev) => {
          const next = !prev;
          setDockManualLock(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Mantener visible mientras haya menú abierto o foco interno; al cerrarse, ocultar tras 280ms
  useEffect(() => {
    if (hasOpenOverlay || dockFocusWithin || dockHovered || dockManualLock) {
      clearDockTimers();
      setDockVisible(true);
      return;
    }
    dockLeaveTimerRef.current = window.setTimeout(() => {
      setDockVisible(false);
    }, 280);
    return () => {
      if (dockLeaveTimerRef.current !== null) {
        window.clearTimeout(dockLeaveTimerRef.current);
        dockLeaveTimerRef.current = null;
      }
    };
  }, [hasOpenOverlay, dockFocusWithin, dockHovered, dockManualLock]);

  useEffect(() => {
    if (!glossaryPinned) return;
    const onDocClick = (e: MouseEvent) => {
      if (glossaryRef.current && !glossaryRef.current.contains(e.target as Node)) {
        setGlossaryPinned(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [glossaryPinned]);

  const glossaryOpen = glossaryPinned || glossaryHover;
  const isDockShown = dockVisible || hasOpenOverlay || dockFocusWithin || dockHovered || dockManualLock;

  const revealDockNow = () => {
    clearDockTimers();
    setDockVisible(true);
  };

  return (
    <>
      <style>{`
        .tgp-bottom-dock-shell {
          will-change: transform, opacity;
          transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .tgp-bottom-dock-shell[data-visible="true"] {
          transform: translate3d(0, 0, 0);
          opacity: 1;
          pointer-events: auto;
          transition-duration: 160ms;
        }
        .tgp-bottom-dock-shell[data-visible="false"] {
          transform: translate3d(0, calc(100% + 16px), 0);
          opacity: 0;
          pointer-events: none;
        }
        @media (prefers-reduced-motion: reduce) {
          .tgp-bottom-dock-shell,
          .tgp-bottom-dock-shell[data-visible="true"],
          .tgp-bottom-dock-shell[data-visible="false"] {
            transform: none !important;
            transition: opacity 150ms linear !important;
          }
        }
      `}</style>

      {/* Franja invisible fija en el borde inferior (~56px) para activar la barra con hover/mousemove */}
      {!isDockShown && (
        <div
          aria-hidden="true"
          onMouseEnter={revealDockNow}
          onMouseMove={revealDockNow}
          className="fixed inset-x-0 bottom-0 h-[56px] z-20 pointer-events-auto"
        />
      )}

      {/* Pestaña/asa compacta centrada abajo (<= 28px) para táctil/móvil/teclado + aviso de filtros activos */}
      {!isDockShown && (
        <div
          data-grafo-bottom-dock="true"
          className="fixed bottom-2 left-1/2 -translate-x-1/2 z-30 pointer-events-auto"
        >
          <button
            type="button"
            onClick={() => {
              clearDockTimers();
              setDockManualLock(true);
              setDockVisible(true);
            }}
            onMouseEnter={revealDockNow}
            aria-label="Mostrar controles inferiores (tecla C o H)"
            title="Mostrar barra de controles (C / H)"
            className="h-[26px] max-h-[28px] px-3 rounded-full bg-[#141517]/82 hover:bg-[#1E2026]/95 border border-white/[0.14] backdrop-blur-md shadow-lg flex items-center gap-1.5 text-[11px] font-medium text-[#C4C7CE] hover:text-white cursor-pointer transition focus:outline-none"
          >
            <span className="w-4 h-0.5 rounded-full bg-white/35" />
            <span>
              {totalActiveIndicator > 0 ? `Controles · ${totalActiveIndicator}` : 'Controles'}
            </span>
            {totalActiveIndicator > 0 && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#8BB4E0]" />
            )}
          </button>
        </div>
      )}

      <div
        data-grafo-bottom-dock="true"
        data-visible={isDockShown ? 'true' : 'false'}
        onMouseEnter={() => {
          clearDockTimers();
          setDockHovered(true);
          setDockVisible(true);
        }}
        onMouseLeave={() => {
          setDockHovered(false);
          setDockManualLock(false);
        }}
        onFocusCapture={() => {
          clearDockTimers();
          setDockFocusWithin(true);
          setDockVisible(true);
        }}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDockFocusWithin(false);
          }
        }}
        className="tgp-bottom-dock-shell absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-2rem)]"
      >
      <div className="flex flex-wrap items-center gap-1 px-2 py-1 rounded-full bg-[#141517]/88 backdrop-blur-md border border-white/[0.10] shadow-2xl">
        {/* Capa Analítica (estado activo/inactivo inequívoco, sin depender de :focus) */}
        <button
          type="button"
          aria-pressed={showAnaliticaLayer}
          onClick={() => setShowAnaliticaLayer((v) => !v)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs cursor-pointer transition border focus:outline-none ${
            showAnaliticaLayer
              ? 'bg-[#E5C158]/16 border-[#E5C158]/45 text-white font-semibold'
              : 'bg-transparent border-transparent text-[#747775] hover:text-[#B0B4BC]'
          }`}
          title="Capa Analítica (hechos, cronología y archivo · trazo continuo)"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 transition ${
              showAnaliticaLayer ? 'bg-[#E5C158] shadow-[0_0_6px_rgba(229,193,88,0.7)]' : 'bg-white/18'
            }`}
          />
          <span>Analítica</span>
        </button>

        {/* Capa Analógica */}
        <button
          type="button"
          aria-pressed={showAnalogicaLayer}
          onClick={() => setShowAnalogicaLayer((v) => !v)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs cursor-pointer transition border focus:outline-none ${
            showAnalogicaLayer
              ? 'bg-[#2DD4BF]/16 border-[#2DD4BF]/45 text-white font-semibold'
              : 'bg-transparent border-transparent text-[#747775] hover:text-[#B0B4BC]'
          }`}
          title="Capa Analógica (resonancias y puentes de sentido TGP · trazo punteado)"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 transition ${
              showAnalogicaLayer ? 'bg-[#2DD4BF] shadow-[0_0_6px_rgba(45,212,191,0.7)]' : 'bg-white/18'
            }`}
          />
          <span>Analógica</span>
        </button>

        {/* Clústeres Louvain */}
        <button
          type="button"
          aria-pressed={showClusterHulls}
          onClick={() => setShowClusterHulls((v) => !v)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs cursor-pointer transition border focus:outline-none ${
            showClusterHulls
              ? 'bg-[#A8C7FA]/16 border-[#A8C7FA]/45 text-white font-semibold'
              : 'bg-transparent border-transparent text-[#747775] hover:text-[#B0B4BC]'
          }`}
          title="Mostrar u ocultar envolventes de comunidades (Louvain)"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 transition ${
              showClusterHulls ? 'bg-[#A8C7FA] shadow-[0_0_6px_rgba(168,199,250,0.7)]' : 'bg-white/18'
            }`}
          />
          <span>Clústeres ({clustersCount})</span>
        </button>

        <span className="w-px h-3.5 bg-white/[0.10] mx-0.5 shrink-0" />

        {/* Selector ÚNICO de Relaciones / Tipos de vínculo + botón Escena */}
        <div ref={relationsMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setIsRelationsMenuOpen((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs cursor-pointer transition border focus:outline-none ${
              selectedRelationType || categoryFilter !== 'ALL'
                ? 'bg-[#8BB4E0]/18 border-[#8BB4E0]/45 text-white font-semibold'
                : 'border-transparent text-[#C4C7CE] hover:bg-white/[0.06] hover:text-white'
            }`}
            title="Filtrar por tipo de vínculo o abrir Escena"
          >
            {(selectedRelationType || categoryFilter !== 'ALL') && (
              <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[#8BB4E0]" />
            )}
            <span className="max-w-[130px] truncate">
              {selectedRelationType
                ? selectedRelationType
                : categoryFilter !== 'ALL'
                  ? EDGE_CATEGORY_META[categoryFilter]?.shortLabel
                  : 'Conexiones'}
            </span>
            <span className="text-[9px] opacity-65">{isRelationsMenuOpen ? '▲' : '▼'}</span>
          </button>

          {isRelationsMenuOpen && (
            <div
              data-grafo-surface="popover"
              className="absolute bottom-full mb-2.5 left-0 w-72 max-h-80 overflow-y-auto bg-[#18191C]/98 backdrop-blur-xl border border-white/[0.14] rounded-xl p-1.5 shadow-2xl z-50 space-y-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedRelationType?.(null);
                  setCategoryFilter('ALL');
                  setIsRelationsMenuOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition focus:outline-none ${
                  !selectedRelationType && categoryFilter === 'ALL'
                    ? 'bg-[#B3D9FF] text-[#0C2340] font-semibold'
                    : 'text-[#C4C7CE] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                Todas las relaciones
              </button>

              {dynamicRoomFacets && dynamicRoomFacets.relationTypes.length > 0 ? (
                dynamicRoomFacets.relationTypes.map((rt) => {
                  const isAct = selectedRelationType === rt.code;
                  return (
                    <div
                      key={rt.code}
                      className={`w-full px-1.5 py-1 rounded-lg text-xs flex items-center justify-between gap-1.5 transition ${
                        isAct ? 'bg-white/[0.12] text-white font-semibold' : 'text-[#C4C7CE] hover:bg-white/[0.05]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRelationType?.(isAct ? null : rt.code);
                          setCategoryFilter('ALL');
                          setIsRelationsMenuOpen(false);
                        }}
                        className="flex items-center gap-2 flex-1 min-w-0 text-left px-1 py-0.5 cursor-pointer focus:outline-none"
                      >
                        <span className="truncate font-mono text-[11px]">{rt.code}</span>
                        <span className="text-[10px] text-[#9AA0A6] shrink-0">({rt.count})</span>
                        {isAct && <span className="text-[10px] text-[#8BB4E0]">✓</span>}
                      </button>
                      {onOpenRelationScene && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsRelationsMenuOpen(false);
                            onOpenRelationScene(rt.code);
                          }}
                          className="px-2 py-0.5 rounded-full bg-white/[0.08] hover:bg-[#B3D9FF] hover:text-[#0C2340] text-[10px] font-medium text-[#A8C7FA] cursor-pointer transition shrink-0 focus:outline-none"
                          title={`Ver escena de ${rt.code}`}
                        >
                          Escena
                        </button>
                      )}
                    </div>
                  );
                })
              ) : (
                (['FILIACION', 'TENSION', 'RED_SOCIAL', 'PRODUCCION', 'CRUCE_IA'] as EdgeCategory[]).map((cat) => {
                  const meta = EDGE_CATEGORY_META[cat];
                  const isAct = categoryFilter === cat;
                  return (
                    <div
                      key={cat}
                      className={`w-full px-1.5 py-1 rounded-lg text-xs flex items-center justify-between gap-1.5 transition ${
                        isAct ? 'bg-white/[0.10] text-white font-medium' : 'text-[#C4C7CE] hover:bg-white/[0.05]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter(cat);
                          setIsRelationsMenuOpen(false);
                        }}
                        className="flex items-center gap-2 flex-1 min-w-0 text-left px-1 py-0.5 cursor-pointer focus:outline-none"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="truncate">{meta.shortLabel}</span>
                      </button>
                      {onOpenCategoryScene && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsRelationsMenuOpen(false);
                            onOpenCategoryScene(cat);
                          }}
                          className="px-2 py-0.5 rounded-full bg-white/[0.07] hover:bg-[#B3D9FF] hover:text-[#0C2340] text-[10px] font-medium text-[#A8C7FA] cursor-pointer transition shrink-0 focus:outline-none"
                        >
                          Escena
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Menú flotante compacto "Filtros ▼" (sin duplicar tipos de vínculo) */}
        {setIsFiltersMenuOpen && roomFilters && setRoomFilters && dynamicRoomFacets && onClearRoomFilters && (
          <BentoFiltersPopover
            isOpen={isFiltersMenuOpen}
            setIsOpen={setIsFiltersMenuOpen}
            filters={roomFilters}
            setFilters={setRoomFilters}
            facets={dynamicRoomFacets}
            activeCount={activeRoomFiltersCount}
            isolatedCount={isolatedCount}
            onClearAll={onClearRoomFilters}
          />
        )}

        {/* Filtro Temporal Diacrónico */}
        <button
          type="button"
          onClick={() => setShowTimeFilter((v) => !v)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs cursor-pointer transition ${
            showTimeFilter
              ? 'bg-white/[0.08] text-white font-medium'
              : 'text-[#9AA0A6] hover:bg-white/[0.06] hover:text-white'
          }`}
          title="Filtrar pensadores y conexiones por horizonte temporal"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 transition ${
              showTimeFilter ? 'bg-[#A8C7FA]' : 'bg-white/20'
            }`}
          />
          <span>Época{showTimeFilter ? `: ${timeMinYear}–${timeMaxYear}` : ''}</span>
        </button>

        <span className="w-px h-3.5 bg-white/[0.10] mx-1 shrink-0" />

        {/* Selector rápido de disposición en Mapa Mental + Centrar (F) */}
        {viewMode === 'mindmap' && setMindmapSubLayout && (
          <>
            {([
              { id: 'compact' as const, label: 'Árbol' },
              { id: 'radial' as const, label: 'Radial' },
              { id: 'bento' as const, label: 'Bento' }
            ]).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMindmapSubLayout(opt.id)}
                className={`px-2 py-1 rounded-full text-[11px] cursor-pointer transition ${
                  mindmapSubLayout === opt.id
                    ? 'bg-white/[0.12] text-white font-medium'
                    : 'text-[#8E918F] hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {opt.label}
              </button>
            ))}
            {onCenterView && (
              <button
                type="button"
                onClick={onCenterView}
                title="Centrar vista (Tecla F)"
                className="px-2 py-1 rounded-full text-[11px] text-[#9AA0A6] hover:text-white hover:bg-white/[0.06] cursor-pointer transition"
              >
                ⊙ (F)
              </button>
            )}
            <span className="w-px h-3.5 bg-white/[0.10] mx-1 shrink-0" />
          </>
        )}

        {/* Botón minimalista (?) para Glosario de Colores & Cruces IA */}
        <div
          ref={glossaryRef}
          className="relative"
          onMouseEnter={() => setGlossaryHover(true)}
          onMouseLeave={() => setGlossaryHover(false)}
        >
          <button
            type="button"
            onClick={() => setGlossaryPinned((v) => !v)}
            aria-label="Glosario de Colores y Cruces IA"
            title="Glosario de Colores y Cruces IA"
            className={`w-6 h-6 rounded-full border text-[11px] font-mono flex items-center justify-center cursor-pointer transition ${
              glossaryOpen
                ? 'border-[#A8C7FA]/55 bg-white/[0.10] text-white'
                : 'border-white/[0.12] text-[#9AA0A6] hover:text-white hover:border-white/[0.25]'
            }`}
          >
            ?
          </button>

          {glossaryOpen && (
            <div className="absolute bottom-full mb-2.5 right-0 w-80 bg-[#18191C]/98 backdrop-blur-xl border border-white/[0.12] rounded-xl p-3.5 shadow-2xl z-50 space-y-2.5">
              <div className="text-[11px] font-medium text-white border-b border-white/[0.08] pb-1.5 flex items-center justify-between">
                <span>Glosario de Colores &amp; Cruces IA</span>
                <span className="text-[10px] font-mono text-[#8E918F]">TGP GraphRAG</span>
              </div>
              {(['CRUCE_IA', 'FILIACION', 'TENSION', 'RED_SOCIAL', 'PRODUCCION'] as EdgeCategory[]).map((cat) => {
                const meta = EDGE_CATEGORY_META[cat];
                return (
                  <div key={cat} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-2 font-medium text-[#E3E3E3]">
                        <span
                          className="w-4 h-0.5 inline-block"
                          style={{
                            backgroundColor: meta.dashArray ? 'transparent' : meta.color,
                            borderTop: meta.dashArray ? `2px dashed ${meta.color}` : 'none'
                          }}
                        />
                        <span>{meta.shortLabel}</span>
                      </div>
                      <span className="text-[9px] font-mono text-[#8E918F]">
                        {meta.dashArray ? 'Punteada' : 'Continua'}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#9AA0A6] leading-snug pl-6">
                      {meta.description}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </div>
    </>
  );
};
