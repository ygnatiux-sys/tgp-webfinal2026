// src/components/atlas/AtlasPilotApp.tsx
// Cabina limpia de sala del Atlas TGP (FASE 0):
// - Lienzo principal al 100% del área útil (sin división fija 50/50)
// - Riel vertical izquierdo fijo (~52px) con tooltips: Inicio, Lentes, Territorio, Filtros, Expediente, Lienzo limpio
// - Cajón derecho superpuesto (position: absolute, sin redimensionar el grafo ni provocar saltos de cámara; cerrable con Esc)
// - Lenguaje 100% editorial (cero nombres técnicos de librerías en la interfaz)

import React, { useState, useEffect, Suspense, lazy } from 'react';
import mapa08Data from '../../data/atlas/mapa-08-cards.json';
import mapa08Geo from '../../data/atlas/mapa-08-geo.geojson?raw';
import { getAtlasHomeHref } from '../../lib/atlasNavigation';
import type { AtlasCardNode, AtlasCausalEdge, AtlasPerspective } from '../visual-core/CausalFlowCanvas';

const CausalFlowCanvas = lazy(() =>
  import('../visual-core/CausalFlowCanvas').then((m) => ({ default: m.CausalFlowCanvas }))
);
const CleanGeoMap = lazy(() =>
  import('../visual-core/CleanGeoMap').then((m) => ({ default: m.CleanGeoMap }))
);
const AtlasMagnitudesD3 = lazy(() =>
  import('./AtlasMagnitudesD3').then((m) => ({ default: m.AtlasMagnitudesD3 }))
);
const AtlasInstitucionalCytoscape = lazy(() =>
  import('./AtlasInstitucionalCytoscape').then((m) => ({ default: m.AtlasInstitucionalCytoscape }))
);
const AtlasRadiografiaSigma = lazy(() =>
  import('./AtlasRadiografiaSigma').then((m) => ({ default: m.AtlasRadiografiaSigma }))
);

type AtlasTab = 'causal-geo' | 'geo-full' | 'd3-sankey' | 'cytoscape' | 'sigma';
type RightDrawerMode = 'none' | 'territorio' | 'expediente';

export type AtlasLensId =
  | 'causal'
  | 'flowsint'
  | 'brober'
  | 'chartdb'
  | 'doubleloop'
  | 'ameliorate'
  | 'bookgram';

const ATLAS_LENSES: Array<{ id: AtlasLensId; label: string; desc: string; ready: boolean }> = [
  { id: 'causal', label: 'Mapa causal base', desc: 'Carriles paralelos y zoom semántico', ready: true },
  { id: 'flowsint', label: 'Expediente forense', desc: 'Foco de vecindario y línea temporal (Fase 1)', ready: false },
  { id: 'brober', label: 'Galería visual', desc: 'Láminas fotográficas de archivo (Fase 2)', ready: false },
  { id: 'chartdb', label: 'Esquema de atributos', desc: 'Nodos tabulados por campos (Fase 3)', ready: false },
  { id: 'doubleloop', label: 'Fuerzas e impacto', desc: 'Árbol causal horizontal (Fase 4)', ready: false },
  { id: 'ameliorate', label: 'Tensiones y tesis', desc: 'Contraste de hipótesis (Fase 5)', ready: false },
  { id: 'bookgram', label: 'Lecturas y fuentes', desc: 'Constelación bibliográfica (Fase 6)', ready: false },
];

const PERSPECTIVES: { id: AtlasPerspective; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'castilla', label: 'Castilla' },
  { id: 'portugal', label: 'Portugal' },
  { id: 'otomano', label: 'Mundo otomano' },
  { id: 'america', label: 'América' },
  { id: 'rivales', label: 'Rivales y corsarios (s. XVI)' }
];

const parsedGeo = JSON.parse(mapa08Geo) as GeoJSON.FeatureCollection;
const cards = mapa08Data.nodes as AtlasCardNode[];
const edges = mapa08Data.edges as AtlasCausalEdge[];

interface AtlasPilotAppProps {
  backHref?: string;
  salaTitle?: string;
}

export const AtlasPilotApp: React.FC<AtlasPilotAppProps> = ({
  backHref,
  salaTitle,
}) => {
  const [homeHref, setHomeHref] = useState<string>(backHref || '/atlas/');
  const [activeTab, setActiveTab] = useState<AtlasTab>('causal-geo');
  const [lensId, setLensId] = useState<AtlasLensId>('causal');
  const [perspective, setPerspective] = useState<AtlasPerspective>('todos');
  const [selectedCard, setSelectedCard] = useState<AtlasCardNode | null>(cards[8] || cards[0] || null);
  const [rightDrawer, setRightDrawer] = useState<RightDrawerMode>('none');
  const [lensesOpen, setLensesOpen] = useState<boolean>(false);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [cleanCanvas, setCleanCanvas] = useState<boolean>(false);

  useEffect(() => {
    setHomeHref(getAtlasHomeHref());
  }, []);

  // Cerrar cajón derecho o popover de lentes con tecla Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRightDrawer('none');
        setLensesOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleDrawer = (mode: Exclude<RightDrawerMode, 'none'>) => {
    setLensesOpen(false);
    setRightDrawer((prev) => (prev === mode ? 'none' : mode));
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-[#0D0E10] text-[#ECE8DF] font-['Plus_Jakarta_Sans',sans-serif] overflow-hidden">
      {/* Cabecera editorial sobria (oculta en modo Lienzo limpio) */}
      {!cleanCanvas && (
        <header className="shrink-0 px-3.5 sm:px-5 py-2.5 bg-[#16171A] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 z-30">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <a
              href={homeHref}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1E2024] hover:bg-[#262930] border border-white/[0.08] hover:border-[#D4A359]/45 text-xs font-medium text-[#ECE8DF] hover:text-[#E0B066] transition-colors shrink-0 no-underline"
            >
              <span aria-hidden="true">←</span>
              <span>Volver al Atlas</span>
            </a>

            <a
              href={homeHref}
              className="hidden sm:inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] text-[#D4A359] hover:text-[#E0B066] font-semibold shrink-0 no-underline"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#D4A359]" />
              <span>Atlas TGP</span>
            </a>

            <span className="text-white/15 hidden md:inline">|</span>

            <h1 className="text-sm sm:text-[15px] font-['Gloock',serif] font-normal text-[#F5F2EB] truncate">
              {salaTitle || mapa08Data.titulo}
            </h1>
          </div>

          {/* Selector de vistas en lenguaje editorial (cero nombres de librerías técnicas) */}
          <nav className="flex items-center gap-1.5 flex-wrap" aria-label="Vistas de la sala">
            {[
              { id: 'causal-geo', label: 'Mapa causal' },
              { id: 'geo-full', label: 'Territorio' },
              { id: 'd3-sankey', label: 'Flujos' },
              { id: 'cytoscape', label: 'Institucional' },
              { id: 'sigma', label: 'Red de vínculos' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id as AtlasTab);
                  if (tab.id !== 'causal-geo') setRightDrawer('none');
                }}
                className={`px-3 py-1.5 rounded-full text-xs cursor-pointer transition border ${
                  activeTab === tab.id
                    ? 'bg-[#D4A359] text-[#0D0E10] border-[#D4A359] font-semibold'
                    : 'bg-[#1E2024]/70 text-[#A5A39D] border-white/[0.08] hover:text-[#F5F2EB] hover:bg-[#1E2024] hover:border-[#D4A359]/40'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </header>
      )}

      {/* Barra plegable de Filtros de perspectiva (se abre desde el icono Filtros del riel izquierdo) */}
      {!cleanCanvas && filtersOpen && (activeTab === 'causal-geo' || activeTab === 'geo-full') && (
        <div className="shrink-0 px-4 sm:px-5 py-2 bg-[#111215] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 z-20">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] uppercase tracking-[0.14em] text-white/40 mr-1 font-medium">
              Lente de época / actor:
            </span>
            {PERSPECTIVES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPerspective(p.id)}
                className={`px-3 py-1 rounded-full text-[11.5px] cursor-pointer transition border ${
                  perspective === p.id
                    ? 'bg-[#D4A359]/18 text-[#E0B066] border-[#D4A359]/50 font-medium'
                    : 'bg-transparent text-[#A5A39D] border-white/[0.08] hover:text-[#F5F2EB] hover:bg-[#16171A]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen(false)}
            className="text-[11px] text-white/45 hover:text-white px-2 py-1 cursor-pointer"
          >
            Ocultar ✕
          </button>
        </div>
      )}

      {/* Cabina principal: Riel vertical izquierdo fijo (~52px) + Lienzo al 100% + Cajón derecho superpuesto */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* RIEL VERTICAL IZQUIERDO FIJO (~52px) */}
        <aside
          aria-label="Herramientas de sala"
          className="shrink-0 w-[52px] bg-[#131417] border-r border-white/[0.08] flex flex-col items-center py-3 gap-2 z-40"
        >
          {/* 1. Inicio */}
          <a
            href={homeHref}
            title="Inicio · Volver al Atlas"
            aria-label="Volver al Atlas"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white/65 hover:text-[#E0B066] hover:bg-[#1E2024] border border-transparent hover:border-white/[0.08] transition-colors no-underline"
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V20h14V9.5" />
            </svg>
          </a>

          <div className="w-6 h-px bg-white/[0.08] my-0.5" />

          {/* 2. Lentes (Selector de los 6 estilos visuales) */}
          <button
            type="button"
            onClick={() => setLensesOpen((v) => !v)}
            title="Lentes visuales"
            aria-label="Selector de lentes visuales"
            aria-expanded={lensesOpen}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
              lensesOpen
                ? 'bg-[#D4A359]/18 text-[#E0B066] border-[#D4A359]/50'
                : 'text-white/65 hover:text-white hover:bg-[#1E2024] border-transparent hover:border-white/[0.08]'
            }`}
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="8" />
              <circle cx="12" cy="12" r="3" />
              <path d="M12 4v2M12 18v2M4 12h2M18 12h2" />
            </svg>
          </button>

          {/* 3. Territorio (Abre/cierra cajón derecho superpuesto de 35%) */}
          <button
            type="button"
            onClick={() => toggleDrawer('territorio')}
            title="Territorio (Mapa geográfico)"
            aria-label="Abrir o cerrar mapa de territorio"
            aria-pressed={rightDrawer === 'territorio'}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
              rightDrawer === 'territorio'
                ? 'bg-[#D4A359]/18 text-[#E0B066] border-[#D4A359]/50'
                : 'text-white/65 hover:text-white hover:bg-[#1E2024] border-transparent hover:border-white/[0.08]'
            }`}
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
              <line x1="9" y1="3" x2="9" y2="18" />
              <line x1="15" y1="6" x2="15" y2="21" />
            </svg>
          </button>

          {/* 4. Filtros (Ejes / perspectivas) */}
          <button
            type="button"
            onClick={() => {
              setCleanCanvas(false);
              setFiltersOpen((v) => !v);
            }}
            title="Filtros por actor y época"
            aria-label="Abrir o cerrar filtros"
            aria-pressed={filtersOpen}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
              filtersOpen || perspective !== 'todos'
                ? 'bg-[#D4A359]/18 text-[#E0B066] border-[#D4A359]/50'
                : 'text-white/65 hover:text-white hover:bg-[#1E2024] border-transparent hover:border-white/[0.08]'
            }`}
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="7" y1="12" x2="17" y2="12" />
              <line x1="10" y1="18" x2="14" y2="18" />
            </svg>
          </button>

          {/* 5. Expediente (Panel rápido del nodo seleccionado) */}
          <button
            type="button"
            onClick={() => toggleDrawer('expediente')}
            title="Expediente del hito seleccionado"
            aria-label="Abrir o cerrar expediente del hito"
            aria-pressed={rightDrawer === 'expediente'}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
              rightDrawer === 'expediente'
                ? 'bg-[#D4A359]/18 text-[#E0B066] border-[#D4A359]/50'
                : 'text-white/65 hover:text-white hover:bg-[#1E2024] border-transparent hover:border-white/[0.08]'
            }`}
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="8" y1="13" x2="16" y2="13" />
              <line x1="8" y1="17" x2="13" y2="17" />
            </svg>
          </button>

          <div className="flex-1" />

          {/* 6. Lienzo limpio (Lectura pura sin controles flotantes) */}
          <button
            type="button"
            onClick={() => {
              setLensesOpen(false);
              setCleanCanvas((v) => !v);
            }}
            title={cleanCanvas ? 'Restaurar interfaz' : 'Lienzo limpio (ocultar controles)'}
            aria-label="Alternar lienzo limpio"
            aria-pressed={cleanCanvas}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
              cleanCanvas
                ? 'bg-[#D4A359] text-[#0D0E10] border-[#D4A359]'
                : 'text-white/65 hover:text-white hover:bg-[#1E2024] border-transparent hover:border-white/[0.08]'
            }`}
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 3H5a2 2 0 0 0-2 2v3" />
              <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
              <path d="M3 16v3a2 2 0 0 0 2 2h3" />
              <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
            </svg>
          </button>
        </aside>

        {/* POPOVER FLOTANTE DE LENTES (anclado junto al riel izquierdo) */}
        {lensesOpen && (
          <div
            role="dialog"
            aria-label="Selector de lentes del Atlas"
            className="absolute top-3 left-[64px] z-40 w-[290px] rounded-2xl bg-[#16171A]/96 backdrop-blur-xl border border-white/[0.08] shadow-[0_24px_60px_rgba(0,0,0,0.75)] p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between px-1 pb-1.5 border-b border-white/[0.08]">
              <span className="text-[11px] uppercase tracking-[0.18em] text-[#D4A359] font-semibold">
                Lentes de lectura
              </span>
              <button
                type="button"
                onClick={() => setLensesOpen(false)}
                className="text-xs text-white/45 hover:text-white cursor-pointer"
                aria-label="Cerrar selector de lentes"
              >
                ✕
              </button>
            </div>
            <div className="space-y-1">
              {ATLAS_LENSES.map((lens) => (
                <button
                  key={lens.id}
                  type="button"
                  disabled={!lens.ready}
                  onClick={() => {
                    if (!lens.ready) return;
                    setLensId(lens.id);
                    setActiveTab('causal-geo');
                    setLensesOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl border transition-colors ${
                    lensId === lens.id
                      ? 'bg-[#D4A359]/14 border-[#D4A359]/50 text-[#F5F2EB]'
                      : lens.ready
                        ? 'bg-[#1E2024]/50 border-transparent hover:border-white/[0.08] text-white/80 cursor-pointer'
                        : 'bg-transparent border-transparent text-white/35 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-medium">
                    <span>{lens.label}</span>
                    {!lens.ready && (
                      <span className="text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.05] text-white/40">
                        Próximo
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-white/45 mt-0.5">{lens.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ÁREA PROTAGONISTA AL 100% (nunca se achica ni empuja al abrir cajones) */}
        <main className="flex-1 min-w-0 h-full relative">
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center text-xs text-[#A5A39D]">
                Cargando sala interactiva…
              </div>
            }
          >
            {activeTab === 'causal-geo' && (
              <div className="w-full h-full">
                <CausalFlowCanvas
                  cards={cards}
                  edges={edges}
                  perspective={perspective}
                  selectedId={selectedCard?.id || null}
                  cleanCanvas={cleanCanvas}
                  onSelectCard={(card) => {
                    setSelectedCard(card);
                    if (!cleanCanvas && rightDrawer === 'none') {
                      setRightDrawer('expediente');
                    }
                  }}
                />
              </div>
            )}

            {activeTab === 'geo-full' && (
              <CleanGeoMap
                geojson={parsedGeo}
                perspective={perspective}
                focusCoords={selectedCard?.coords || null}
                focusLabel={selectedCard ? `${selectedCard.portName} (${selectedCard.year})` : undefined}
                onSelectNodeId={(nid) => {
                  const found = cards.find((c) => c.id === nid);
                  if (found) setSelectedCard(found);
                }}
              />
            )}

            {activeTab === 'd3-sankey' && <AtlasMagnitudesD3 />}
            {activeTab === 'cytoscape' && <AtlasInstitucionalCytoscape cards={cards} edges={edges} />}
            {activeTab === 'sigma' && <AtlasRadiografiaSigma cards={cards} edges={edges} />}
          </Suspense>

          {/* CAJÓN DERECHO SUPERPUESTO (Territorio o Expediente · flotante sin empujar el grafo · cerrable con Esc) */}
          {rightDrawer !== 'none' && (
            <aside
              role="complementary"
              aria-label={rightDrawer === 'territorio' ? 'Mapa de territorio' : 'Expediente del hito'}
              className="absolute inset-y-0 right-0 z-30 w-full sm:w-[400px] lg:w-[35%] lg:min-w-[380px] bg-[#16171A]/96 backdrop-blur-xl border-l border-white/[0.08] shadow-[-24px_0_60px_rgba(0,0,0,0.68)] flex flex-col"
            >
              {/* Cabecera del cajón */}
              <div className="shrink-0 px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4A359]" />
                  <span className="text-xs uppercase tracking-[0.18em] text-[#E0B066] font-semibold">
                    {rightDrawer === 'territorio' ? 'Territorio' : 'Expediente'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-white/35 hidden sm:inline">Esc para cerrar</span>
                  <button
                    type="button"
                    onClick={() => setRightDrawer('none')}
                    aria-label="Cerrar panel lateral"
                    className="w-7 h-7 rounded-full bg-[#1E2024] hover:bg-[#2A2D34] border border-white/[0.08] text-white/70 hover:text-white text-xs flex items-center justify-center cursor-pointer transition-colors"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Contenido: TERRITORIO */}
              {rightDrawer === 'territorio' && (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="flex-1 min-h-0">
                    <Suspense
                      fallback={
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#A5A39D]">
                          Cargando territorio…
                        </div>
                      }
                    >
                      <CleanGeoMap
                        geojson={parsedGeo}
                        perspective={perspective}
                        focusCoords={selectedCard?.coords || null}
                        focusLabel={selectedCard ? `${selectedCard.portName} (${selectedCard.year})` : undefined}
                        onSelectNodeId={(nid) => {
                          const found = cards.find((c) => c.id === nid);
                          if (found) setSelectedCard(found);
                        }}
                      />
                    </Suspense>
                  </div>
                  {selectedCard && (
                    <div className="shrink-0 p-4 border-t border-white/[0.08] bg-[#131417] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] text-[#D4A359] font-medium">
                          {selectedCard.year} · {selectedCard.portName}
                        </div>
                        <div className="text-sm font-['Gloock',serif] text-[#F5F2EB] truncate">
                          {selectedCard.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRightDrawer('expediente')}
                        className="shrink-0 px-3 py-1.5 rounded-full bg-[#1E2024] hover:bg-[#D4A359] text-[#E0B066] hover:text-[#0D0E10] border border-[#D4A359]/40 text-xs font-medium cursor-pointer transition-colors"
                      >
                        Ver expediente
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Contenido: EXPEDIENTE */}
              {rightDrawer === 'expediente' && (
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  {selectedCard ? (
                    <>
                      {selectedCard.thumbnail && (
                        <div className="relative rounded-2xl overflow-hidden border border-white/[0.08] bg-[#0D0E10] aspect-[16/10]">
                          <img
                            src={selectedCard.thumbnail}
                            alt={selectedCard.title}
                            className="w-full h-full object-cover"
                          />
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(180deg, transparent 55%, rgba(13,14,16,0.72) 100%)'
                            }}
                          />
                          <span className="absolute bottom-2.5 left-3 text-[10px] text-white/65 bg-[#0D0E10]/75 px-2 py-0.5 rounded-full border border-white/[0.08]">
                            Public domain / Wikimedia
                          </span>
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#D4A359]/14 text-[#E0B066] border border-[#D4A359]/35 font-medium">
                            {selectedCard.year}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white/[0.05] text-white/70 border border-white/[0.08]">
                            {selectedCard.portName}
                          </span>
                        </div>

                        <h2 className="font-['Gloock',serif] text-2xl text-[#F5F2EB] leading-snug">
                          {selectedCard.title}
                        </h2>

                        <p className="text-xs text-white/45">{selectedCard.block}</p>
                      </div>

                      <p className="text-sm text-[#B8B4AC] leading-relaxed">
                        {selectedCard.summary}
                      </p>

                      <div className="pt-4 border-t border-white/[0.08] flex flex-col gap-2.5">
                        <a
                          href={selectedCard.wikiUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#D4A359] hover:bg-[#E0B066] text-[#0D0E10] text-xs font-semibold transition-colors no-underline"
                        >
                          <span>Abrir ficha completa</span>
                          <span aria-hidden="true">→</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setRightDrawer('territorio')}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#1E2024] hover:bg-[#262930] border border-white/[0.08] text-white/80 hover:text-white text-xs font-medium cursor-pointer transition-colors"
                        >
                          Ubicar en territorio
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="text-sm text-[#A5A39D]">
                      Seleccioná cualquier hito en el mapa para inspeccionar su expediente.
                    </div>
                  )}
                </div>
              )}
            </aside>
          )}
        </main>
      </div>
    </div>
  );
};
