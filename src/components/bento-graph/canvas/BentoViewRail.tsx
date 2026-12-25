// src/components/bento-graph/canvas/BentoViewRail.tsx
// Rail lateral fino estilo Antigravity + Google Dark Material You (52px)
// Unifica los 7 modos del protagonista (incluyendo Galería Epocal, cero solapas),
// control de margen generoso editable y lanzador discreto tipo Google Apps (9 puntos).

import React, { useState, useRef, useEffect } from 'react';
import type { CanvasViewMode } from '../BentoGraphCanvas';

export type ProtagonistMargin = 0 | 16 | 28;

interface BentoViewRailProps {
  activeMode: CanvasViewMode | 'gallery';
  onSelectMode: (mode: CanvasViewMode | 'gallery') => void;
  protagonistMargin: ProtagonistMargin;
  onCycleMargin: () => void;
  isAssistantOpen: boolean;
  onToggleAssistant: () => void;
  chromePinned?: boolean;
  onTogglePinChrome?: () => void;
  cleanCanvas?: boolean;
  onToggleCleanCanvas?: () => void;
  onNewSala?: () => void;
  onGoHome?: () => void;
  isSearchOpen?: boolean;
  onToggleSearch?: () => void;
}

interface RailItem {
  id: CanvasViewMode | 'gallery';
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}

const RAIL_ITEMS: RailItem[] = [
  {
    id: 'mindmap',
    label: 'Mapa Mental',
    subtitle: 'Árbol horizontal Notebook',
    icon: (
      <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2.5" y="9" width="6" height="6" rx="1.5" />
        <rect x="15.5" y="3.5" width="6" height="5" rx="1.5" />
        <rect x="15.5" y="15.5" width="6" height="5" rx="1.5" />
        <path d="M8.5 12h3.5M12 12V6h3.5M12 12v6h3.5" />
      </svg>
    )
  },
  {
    id: 'orbital',
    label: 'Red Orbital',
    subtitle: 'Constelación Kumu',
    icon: (
      <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <circle cx="12" cy="12" r="8.5" strokeDasharray="3 3" />
        <circle cx="18.5" cy="6.5" r="1.6" fill="currentColor" stroke="none" />
        <circle cx="5.5" cy="17.5" r="1.6" fill="currentColor" stroke="none" />
      </svg>
    )
  },
  {
    id: 'lineage',
    label: 'Jerarquía · Linaje',
    subtitle: 'Árbol MyHeritage',
    icon: (
      <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <rect x="9" y="3" width="6" height="4.5" rx="1.2" />
        <rect x="3" y="16" width="5.5" height="4.5" rx="1.2" />
        <rect x="15.5" y="16" width="5.5" height="4.5" rx="1.2" />
        <path d="M12 7.5V12M12 12H5.75V16M12 12h6.25V16" />
      </svg>
    )
  },
  {
    id: 'timeline',
    label: 'Línea Temporal',
    subtitle: 'Décadas y siglos',
    icon: (
      <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12h18" />
        <circle cx="7" cy="12" r="2.2" fill="#131314" />
        <circle cx="13.5" cy="12" r="2.2" fill="#131314" />
        <circle cx="19" cy="12" r="2.2" fill="#131314" />
        <path d="M7 9.8V6M13.5 14.2V18M19 9.8V7" />
      </svg>
    )
  },
  {
    id: 'map',
    label: 'Mapa Geográfico',
    subtitle: 'Cartografía histórica 1:1',
    icon: (
      <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M3.6 9h16.8M3.6 15h16.8" />
        <path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" />
      </svg>
    )
  },
  {
    id: 'cytoscape',
    label: 'Red Cytoscape',
    subtitle: 'Retratos · 2 Capas · Semillas',
    icon: (
      <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="6" cy="7" r="2.3" />
        <circle cx="18" cy="6.5" r="2.3" />
        <circle cx="12" cy="13.5" r="2.6" />
        <circle cx="6.5" cy="18.5" r="2" />
        <circle cx="18" cy="18" r="2" />
        <path d="M8 8.2l2.3 3.2M16 8.2l-2.3 3.2M10.2 15.3l-2.2 1.8M14 15.2l2.4 1.6" />
      </svg>
    )
  },
  {
    id: 'sigma',
    label: 'Métricas Sigma',
    subtitle: 'Densidad · Puentes · Siglos',
    icon: (
      <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 5H7l6 7-6 7h11" />
      </svg>
    )
  },
  {
    id: 'gallery',
    label: 'Galería Epocal',
    subtitle: 'Catálogo Bento 4:3',
    icon: (
      <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
      </svg>
    )
  },
  {
    id: 'dissection',
    label: 'Mesa de Disección',
    subtitle: 'Six Degrees · Recorte crudo',
    icon: (
      <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3.2" />
        <circle cx="5" cy="6" r="1.8" />
        <circle cx="19" cy="6" r="1.8" />
        <circle cx="5" cy="18" r="1.8" />
        <circle cx="19" cy="18" r="1.8" />
        <path d="M6.5 7.2 9.6 9.8M17.5 7.2l-3.1 2.6M6.5 16.8l3.1-2.6M17.5 16.8l-3.1-2.6" />
      </svg>
    )
  }
];

const MARGIN_LABELS: Record<ProtagonistMargin, string> = {
  0: 'Margen: Completo (0px)',
  16: 'Margen: Reposado (16px)',
  28: 'Margen: Galería (28px)'
};

export const BentoViewRail: React.FC<BentoViewRailProps> = ({
  activeMode,
  onSelectMode,
  protagonistMargin,
  onCycleMargin,
  isAssistantOpen,
  onToggleAssistant,
  chromePinned = false,
  onTogglePinChrome,
  cleanCanvas = false,
  onToggleCleanCanvas,
  onNewSala,
  onGoHome,
  isSearchOpen = false,
  onToggleSearch
}) => {
  const [appsOpen, setAppsOpen] = useState(false);
  const appsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (appsRef.current && !appsRef.current.contains(e.target as Node)) {
        setAppsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <aside
      data-grafo-chrome="rail"
      aria-label="Selector de vistas del Grafo"
      className="w-[54px] shrink-0 h-full bg-[#131314] border-r border-white/[0.07] flex flex-col items-center justify-between py-2.5 z-30 select-none transition-colors duration-200"
    >
      {/* SUPERIOR: MARCA DISCRETA + ACCIONES MAGNIFIC (+ NUEVA SALA · HOME · LUPA) + MODOS */}
      <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
        {/* Monograma TGP discreto */}
        <a
          href="https://thegreatpuzzleproject.com/tgp-app"
          title="Centralita TGP"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[11px] font-semibold tracking-wider text-[#C4C7C5] hover:bg-[#282A2C] hover:text-white transition"
        >
          TGP
        </a>

        {/* Botón CTA Celeste Sólido: + Nueva Sala (estilo Magnific) */}
        {onNewSala && (
          <button
            type="button"
            data-rail-cta="new"
            onClick={onNewSala}
            title="Crear nueva sala o entidad"
            aria-label="Nueva sala"
            className="group relative w-10 h-10 rounded-xl flex items-center justify-center bg-[#B3D9FF] hover:bg-[#96CAFF] text-[#0C2340] border border-[#74B3F0] shadow-xs transition cursor-pointer"
          >
            <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-[54px] top-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-[#282A2C] border border-white/10 text-[11px] text-[#E3E3E3] shadow-xl z-50">
              <strong className="font-semibold text-white">Nueva sala</strong>
              <span className="text-[#9AA0A6] ml-1.5">Crear hub / entidad</span>
            </span>
          </button>
        )}

        {/* Home: Volver al inicio / Vestíbulo de Salas */}
        {onGoHome && (
          <button
            type="button"
            onClick={onGoHome}
            title="Inicio · Vestíbulo de Salas"
            aria-label="Inicio"
            className="group relative w-10 h-10 rounded-xl flex items-center justify-center text-[#9AA0A6] hover:bg-white/[0.06] hover:text-[#E3E3E3] transition cursor-pointer"
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5.5 9.5V20a1 1 0 0 0 1 1h4v-6h3v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-[54px] top-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-[#282A2C] border border-white/10 text-[11px] text-[#E3E3E3] shadow-xl z-50">
              <strong className="font-semibold text-white">Inicio</strong>
              <span className="text-[#9AA0A6] ml-1.5">Vestíbulo de Salas</span>
            </span>
          </button>
        )}

        {/* Lupa: Despliega barra de búsqueda flotante */}
        {onToggleSearch && (
          <button
            type="button"
            onClick={onToggleSearch}
            title="Buscar nodos o salas (Ctrl+K)"
            aria-label="Buscar"
            aria-pressed={isSearchOpen}
            className={`group relative w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
              isSearchOpen
                ? 'bg-[#282A2C] text-[#A8C7FA]'
                : 'text-[#9AA0A6] hover:bg-white/[0.06] hover:text-[#E3E3E3]'
            }`}
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-[54px] top-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-[#282A2C] border border-white/10 text-[11px] text-[#E3E3E3] shadow-xl z-50">
              <strong className="font-semibold text-white">Buscar</strong>
              <span className="text-[#9AA0A6] ml-1.5">Nodos y salas</span>
            </span>
          </button>
        )}

        <div className="w-6 h-px bg-white/[0.08] my-0.5" />

        {RAIL_ITEMS.map((item) => {
          const isActive = activeMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectMode(item.id)}
              title={`${item.label} — ${item.subtitle}`}
              aria-label={item.label}
              aria-pressed={isActive}
              className={`group relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#282A2C] text-[#A8C7FA] shadow-xs'
                  : 'text-[#9AA0A6] hover:bg-white/[0.06] hover:text-[#E3E3E3]'
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-r-full bg-[#A8C7FA]" />
              )}
              {item.icon}
              {/* Tooltip flotante Material You */}
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-[54px] top-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-[#282A2C] border border-white/10 text-[11px] text-[#E3E3E3] shadow-xl z-50">
                <strong className="font-medium text-white">{item.label}</strong>
                <span className="text-[#9AA0A6] ml-1.5">{item.subtitle}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* INFERIOR: ASISTENTE SPARKLE · MARGEN EDITABLE · LANZADOR GOOGLE APPS (9 PUNTOS) */}
      <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
        <div className="w-6 h-px bg-white/[0.08] mb-0.5" />

        {/* Toggle rápido Asistente Smart */}
        <button
          type="button"
          onClick={onToggleAssistant}
          title={isAssistantOpen ? 'Ocultar Asistente Smart' : 'Abrir Asistente Smart (Gemini · Turso)'}
          aria-label="Asistente Smart"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
            isAssistantOpen
              ? 'bg-[#004A77] text-[#C2E7FF]'
              : 'text-[#A8C7FA] hover:bg-white/[0.06]'
          }`}
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2c.4 4.8 3.2 7.6 8 8-4.8.4-7.6 3.2-8 8-.4-4.8-3.2-7.6-8-8 4.8-.4 7.6-3.2 8-8Z" />
          </svg>
        </button>

        {/* Control de Margen Generoso Editable */}
        <button
          type="button"
          onClick={onCycleMargin}
          title={`${MARGIN_LABELS[protagonistMargin]} — Clic para ajustar aire alrededor del lienzo`}
          aria-label="Ajustar margen del lienzo"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#9AA0A6] hover:bg-white/[0.06] hover:text-[#E3E3E3] transition cursor-pointer relative"
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="3" strokeDasharray={protagonistMargin > 0 ? '3 2' : undefined} />
            <rect
              x={protagonistMargin === 0 ? 5.5 : protagonistMargin === 16 ? 7 : 8.5}
              y={protagonistMargin === 0 ? 5.5 : protagonistMargin === 16 ? 7 : 8.5}
              width={protagonistMargin === 0 ? 13 : protagonistMargin === 16 ? 10 : 7}
              height={protagonistMargin === 0 ? 13 : protagonistMargin === 16 ? 10 : 7}
              rx="1.5"
            />
          </svg>
        </button>

        {/* Fijar interfaz (evita el auto-ocultamiento) */}
        {onTogglePinChrome && (
          <button
            type="button"
            onClick={onTogglePinChrome}
            title={chromePinned ? 'Interfaz fijada (clic para auto-ocultar)' : 'Fijar barra y rail visibles'}
            aria-label="Fijar interfaz"
            aria-pressed={chromePinned}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
              chromePinned
                ? 'bg-[#8bb4e0]/18 text-[#a8c7fa] border border-[#8bb4e0]/40'
                : 'text-[#9fa4ae] hover:bg-white/[0.06] hover:text-[#e6e4de] border border-transparent'
            }`}
          >
            <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 17v5" />
              <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
            </svg>
          </button>
        )}

        {/* Lienzo limpio (retira barras para explorar el grafo al 100%) */}
        {onToggleCleanCanvas && (
          <button
            type="button"
            onClick={onToggleCleanCanvas}
            title={cleanCanvas ? 'Restaurar interfaz' : 'Lienzo limpio (ocultar controles)'}
            aria-label="Alternar lienzo limpio"
            aria-pressed={cleanCanvas}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
              cleanCanvas
                ? 'bg-[#8bb4e0]/18 text-[#a8c7fa] border border-[#8bb4e0]/40'
                : 'text-[#9fa4ae] hover:bg-white/[0.06] hover:text-[#e6e4de] border border-transparent'
            }`}
          >
            <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 3H5a2 2 0 0 0-2 2v3" />
              <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
              <path d="M3 16v3a2 2 0 0 0 2 2h3" />
              <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
            </svg>
          </button>
        )}

        {/* Lanzador de 9 puntos estilo Google Apps */}
        <div ref={appsRef} className="relative">
          <button
            type="button"
            onClick={() => setAppsOpen((v) => !v)}
            title="Ecosistema TGP (Scriptorium · Grapher · Revistero)"
            aria-label="Ecosistema TGP"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
              appsOpen
                ? 'bg-[#282A2C] text-white'
                : 'text-[#9AA0A6] hover:bg-white/[0.06] hover:text-[#E3E3E3]'
            }`}
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="6" cy="6" r="1.7" />
              <circle cx="12" cy="6" r="1.7" />
              <circle cx="18" cy="6" r="1.7" />
              <circle cx="6" cy="12" r="1.7" />
              <circle cx="12" cy="12" r="1.7" />
              <circle cx="18" cy="12" r="1.7" />
              <circle cx="6" cy="18" r="1.7" />
              <circle cx="12" cy="18" r="1.7" />
              <circle cx="18" cy="18" r="1.7" />
            </svg>
          </button>

          {appsOpen && (
            <div className="absolute left-[54px] bottom-0 w-60 rounded-2xl bg-[#1E1F20] border border-white/10 p-2 shadow-2xl z-50 space-y-1">
              <div className="px-2.5 py-1.5 text-[10px] uppercase tracking-wider text-[#9AA0A6]">
                Suite TGP
              </div>
              <a
                href="https://scriptorium.thegreatpuzzleproject.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#282A2C] text-xs text-[#E3E3E3] transition"
              >
                <span>Scriptorium RAG</span>
                <span className="text-[10px] text-[#9AA0A6]">↗</span>
              </a>
              <a
                href="https://thegreatpuzzleproject.com/tgp-app/laboratorio-ontologico"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#282A2C] text-xs text-[#E3E3E3] transition"
              >
                <span>TGP Grapher (+1.514)</span>
                <span className="text-[10px] text-[#9AA0A6]">↗</span>
              </a>
              <a
                href="https://revistero.thegreatpuzzleproject.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#282A2C] text-xs text-[#E3E3E3] transition"
              >
                <span>Revistero Visual</span>
                <span className="text-[10px] text-[#9AA0A6]">↗</span>
              </a>
              <a
                href="https://thegreatpuzzleproject.com/latest-posts/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#282A2C] text-xs text-[#E3E3E3] transition"
              >
                <span>Hemeroteca · Últimos</span>
                <span className="text-[10px] text-[#9AA0A6]">↗</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
