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

export const AtlasPilotApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AtlasTab>('causal-geo');
  const [perspective, setPerspective] = useState<AtlasPerspective>('todos');
  const [selectedCard, setSelectedCard] = useState<AtlasCardNode | null>(cards[8] || cards[0] || null);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#141518] text-[#E6E1D6] overflow-hidden">
      {/* Cabecera editorial sobria */}
      <header className="shrink-0 px-4 py-2.5 bg-[#18191D] border-b border-[#E6E1D6]/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-2 h-2 rounded-full bg-[#DFBE82]" />
            <span className="text-xs font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
              TGP Atlas Causal
            </span>
          </div>
          <span className="text-[#E6E1D6]/20 hidden md:inline">|</span>
          <h1 className="text-sm font-serif text-[#F2EDE4] truncate hidden md:block">
            {mapa08Data.titulo}
          </h1>
        </div>

        {/* Selector de las 5 vistas en sus roles exactos */}
        <nav className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'causal-geo', label: '1+2. Causal + Mapa' },
            { id: 'geo-full', label: '2. Territorio Mudo' },
            { id: 'd3-sankey', label: '3. Flujos D3' },
            { id: 'cytoscape', label: '4. Institucional & Ruta' },
            { id: 'sigma', label: '5. Radiografía Sigma' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as AtlasTab)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-mono cursor-pointer transition border ${
                activeTab === tab.id
                  ? 'bg-[#DFBE82] text-[#141518] border-[#DFBE82] font-semibold'
                  : 'bg-[#1B1C20] text-[#ABA69B] border-[#E6E1D6]/12 hover:text-[#F2EDE4] hover:border-[#DFBE82]/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 text-[11px] font-mono">
          <a
            href="https://grafo.thegreatpuzzleproject.com/"
            className="px-2.5 py-1 rounded-full bg-[#1B1C20] hover:bg-[#25272E] border border-[#E6E1D6]/12 text-[#DFBE82] transition"
          >
            Salas en Grafo ↗
          </a>
        </div>
      </header>

      {/* Barra de Lentes de Perspectiva (para vistas 1 y 2) */}
      {(activeTab === 'causal-geo' || activeTab === 'geo-full') && (
        <div className="shrink-0 px-4 py-2 bg-[#141518] border-b border-[#E6E1D6]/8 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#8A857B] mr-1">
              Lente:
            </span>
            {PERSPECTIVES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPerspective(p.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer transition border ${
                  perspective === p.id
                    ? 'bg-[#DFBE82]/18 text-[#DFBE82] border-[#DFBE82]/50 font-medium'
                    : 'bg-transparent text-[#ABA69B] border-[#E6E1D6]/10 hover:text-[#F2EDE4]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {selectedCard && (
            <div className="text-[11px] text-[#ABA69B] flex items-center gap-2 truncate">
              <span className="font-mono text-[#DFBE82]">{selectedCard.year}</span>
              <span className="text-[#F2EDE4] truncate">{selectedCard.title}</span>
              <a
                href={selectedCard.wikiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#A8C7FA] hover:underline font-mono text-[10px] shrink-0"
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
                  <div className="shrink-0 p-4 bg-[#18191D] border-t border-[#E6E1D6]/10 flex items-start gap-3">
                    {selectedCard.thumbnail && (
                      <img
                        src={selectedCard.thumbnail}
                        alt={selectedCard.title}
                        className="w-16 h-16 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-[10px] font-mono text-[#DFBE82]">
                        <span>{selectedCard.year}</span>
                        <span>·</span>
                        <span>{selectedCard.portName}</span>
                      </div>
                      <div className="text-sm font-serif text-[#F2EDE4]">{selectedCard.title}</div>
                      <p className="text-[11.5px] text-[#ABA69B] leading-relaxed line-clamp-3">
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
