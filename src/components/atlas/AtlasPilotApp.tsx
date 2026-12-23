// src/components/atlas/AtlasPilotApp.tsx
// Piloto funcional de atlas.thegreatpuzzleproject.com — Mapa #8: La expansión ultramarina (1453–1520)
// 5 vistas especializadas con carga diferida (lazy load), lentes de perspectiva y sincronización React Flow <-> MapLibre.

import React, { useState, Suspense, lazy } from 'react';
import mapa08Data from '../../data/atlas/mapa-08-cards.json';
import mapa08Geo from '../../data/atlas/mapa-08-geo.geojson?raw';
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
  backHref = '/atlas/',
  salaTitle,
}) => {
  const [activeTab, setActiveTab] = useState<AtlasTab>('causal-geo');
  const [perspective, setPerspective] = useState<AtlasPerspective>('todos');
  const [selectedCard, setSelectedCard] = useState<AtlasCardNode | null>(cards[8] || cards[0] || null);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#0D0E10] text-[#ECE8DF] font-['Plus_Jakarta_Sans',sans-serif] overflow-hidden">
      {/* Cabecera editorial Material oscuro */}
      <header className="shrink-0 px-4 sm:px-5 py-3 bg-[#16171A] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href={backHref}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1E2024] hover:bg-[#262930] border border-white/[0.08] hover:border-[#D4A359]/45 text-xs font-medium text-[#ECE8DF] hover:text-[#E0B066] transition-colors shrink-0 no-underline"
          >
            <span aria-hidden="true">←</span>
            <span>Volver a las salas</span>
          </a>
          <span className="text-white/15 hidden md:inline">|</span>
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#D4A359] shrink-0" />
            <h1 className="text-sm sm:text-[15px] font-['Gloock',serif] font-normal text-[#F5F2EB] truncate">
              {salaTitle || mapa08Data.titulo}
            </h1>
          </div>
        </div>

        {/* Selector de vistas con lenguaje editorial para el lector */}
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
              onClick={() => setActiveTab(tab.id as AtlasTab)}
              className={`px-3.5 py-1.5 rounded-full text-xs cursor-pointer transition border ${
                activeTab === tab.id
                  ? 'bg-[#D4A359] text-[#0D0E10] border-[#D4A359] font-semibold'
                  : 'bg-[#1E2024]/70 text-[#A5A39D] border-white/[0.08] hover:text-[#F5F2EB] hover:bg-[#1E2024] hover:border-[#D4A359]/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 text-xs">
          <a
            href="https://grafo.thegreatpuzzleproject.com/"
            className="px-3 py-1.5 rounded-full bg-[#1E2024] hover:bg-[#262930] border border-white/[0.08] text-[#D4A359] hover:text-[#E0B066] transition no-underline"
          >
            Salas en Grafo ↗
          </a>
        </div>
      </header>

      {/* Barra de Lentes de Perspectiva (para vistas 1 y 2) */}
      {(activeTab === 'causal-geo' || activeTab === 'geo-full') && (
        <div className="shrink-0 px-4 sm:px-5 py-2 bg-[#0D0E10] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] uppercase tracking-[0.14em] text-white/40 mr-1 font-medium">
              Lente:
            </span>
            {PERSPECTIVES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPerspective(p.id)}
                className={`px-3 py-1 rounded-full text-[11.5px] cursor-pointer transition border ${
                  perspective === p.id
                    ? 'bg-[#D4A359]/16 text-[#E0B066] border-[#D4A359]/50 font-medium'
                    : 'bg-transparent text-[#A5A39D] border-white/[0.08] hover:text-[#F5F2EB] hover:bg-[#16171A]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {selectedCard && (
            <div className="text-xs text-[#A5A39D] flex items-center gap-2 truncate">
              <span className="text-[#D4A359] font-semibold">{selectedCard.year}</span>
              <span className="text-[#F5F2EB] font-['Gloock',serif] truncate">{selectedCard.title}</span>
              <a
                href={selectedCard.wikiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#E0B066] hover:underline text-[11px] shrink-0"
              >
                Wikipedia ↗
              </a>
            </div>
          )}
        </div>
      )}

      {/* Área protagonista */}
      <main className="flex-1 min-h-0 relative">
        <Suspense
          fallback={
            <div className="w-full h-full flex items-center justify-center text-xs font-mono text-[#ABA69B]">
              Cargando motor visual…
            </div>
          }
        >
          {activeTab === 'causal-geo' && (
            <div className="w-full h-full grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-7 h-full border-r border-[#E6E1D6]/10 min-h-[340px]">
                <CausalFlowCanvas
                  cards={cards}
                  edges={edges}
                  perspective={perspective}
                  selectedId={selectedCard?.id || null}
                  onSelectCard={(card) => setSelectedCard(card)}
                />
              </div>
              <div className="lg:col-span-5 h-full flex flex-col min-h-[280px]">
                <div className="flex-1 min-h-0">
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
                </div>
                {/* Ficha Wikipedia cacheada del hito activo */}
                {selectedCard && (
                  <div className="shrink-0 p-4 sm:p-5 bg-[#16171A] border-t border-white/[0.08] flex items-start gap-3.5">
                    {selectedCard.thumbnail && (
                      <img
                        src={selectedCard.thumbnail}
                        alt={selectedCard.title}
                        className="w-16 h-16 rounded-2xl object-cover grayscale contrast-[1.12] border border-white/[0.08] shrink-0"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-[11px] font-medium text-[#D4A359]">
                        <span>{selectedCard.year}</span>
                        <span className="text-white/25">·</span>
                        <span className="text-white/70">{selectedCard.portName}</span>
                      </div>
                      <div className="text-[15px] font-['Gloock',serif] text-[#F5F2EB] leading-snug">{selectedCard.title}</div>
                      <p className="text-xs text-[#A5A39D] leading-relaxed line-clamp-3">
                        {selectedCard.summary}
                      </p>
                    </div>
                  </div>
                )}
              </div>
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
      </main>
    </div>
  );
};
