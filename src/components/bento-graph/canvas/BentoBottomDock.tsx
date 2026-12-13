// src/components/bento-graph/canvas/BentoBottomDock.tsx
import React from 'react';
import {
  EDGE_CATEGORY_META,
  type EdgeCategory
} from '../../../lib/graphOntology';

interface BentoBottomDockProps {
  clustersCount: number;
  showClusterHulls: boolean;
  setShowClusterHulls: React.Dispatch<React.SetStateAction<boolean>>;
  showAnaliticaLayer: boolean;
  setShowAnaliticaLayer: React.Dispatch<React.SetStateAction<boolean>>;
  showAnalogicaLayer: boolean;
  setShowAnalogicaLayer: React.Dispatch<React.SetStateAction<boolean>>;
  categoryFilter: EdgeCategory | 'ALL';
  setCategoryFilter: (cat: EdgeCategory | 'ALL') => void;
  isRelationsMenuOpen: boolean;
  setIsRelationsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  relationsMenuRef: React.RefObject<HTMLDivElement | null>;
  showTimeFilter: boolean;
  setShowTimeFilter: React.Dispatch<React.SetStateAction<boolean>>;
  timeMinYear: number;
  timeMaxYear: number;
}

export const BentoBottomDock: React.FC<BentoBottomDockProps> = ({
  clustersCount,
  showClusterHulls,
  setShowClusterHulls,
  showAnaliticaLayer,
  setShowAnaliticaLayer,
  showAnalogicaLayer,
  setShowAnalogicaLayer,
  categoryFilter,
  setCategoryFilter,
  isRelationsMenuOpen,
  setIsRelationsMenuOpen,
  relationsMenuRef,
  showTimeFilter,
  setShowTimeFilter,
  timeMinYear,
  timeMaxYear
}) => {
  return (
    <div className="absolute bottom-5 left-4 z-20 flex flex-wrap items-center gap-2">
      {/* Interruptores en vivo de las 2 Capas Ontológicas */}
      <button
        type="button"
        onClick={() => setShowAnaliticaLayer((v) => !v)}
        className={`px-3 py-1.5 rounded-[10px] border text-xs tracking-wide cursor-pointer transition shadow-lg ${
          showAnaliticaLayer
            ? 'bg-[#E5C158]/18 border-[#E5C158]/55 text-[#E5C158] font-medium'
            : 'bg-[#1E2024]/92 backdrop-blur-md border-white/10 text-[#8E939B] line-through'
        }`}
        title="Prender o apagar Capa Analítica (SITUADO_EN · DERIVA_DE · DESMONTA_A)"
      >
        ━━ Analítica
      </button>

      <button
        type="button"
        onClick={() => setShowAnalogicaLayer((v) => !v)}
        className={`px-3 py-1.5 rounded-[10px] border text-xs tracking-wide cursor-pointer transition shadow-lg ${
          showAnalogicaLayer
            ? 'bg-[#2DD4BF]/18 border-[#2DD4BF]/55 text-[#2DD4BF] font-medium'
            : 'bg-[#1E2024]/92 backdrop-blur-md border-white/10 text-[#8E939B] line-through'
        }`}
        title="Prender o apagar Capa Analógica (RESUENA_CON · MUTA_EN · ENCARNA_HIPOTESIS)"
      >
        ╌╌ Analógica
      </button>
      {/* Toggle Clústeres Louvain */}
      <button
        onClick={() => setShowClusterHulls((v) => !v)}
        className={`px-3 py-1.5 rounded-[10px] border text-xs tracking-wide cursor-pointer transition shadow-lg ${
          showClusterHulls
            ? 'bg-[#E5C158]/18 border-[#E5C158]/50 text-[#E5C158] font-medium'
            : 'bg-[#1E2024]/92 backdrop-blur-md border-white/10 text-[#9AA0A6] hover:text-white'
        }`}
        title="Mostrar u ocultar envolventes de movimientos consolidados (Algoritmo de Louvain)"
      >
        🫧 Clústeres ({clustersCount})
      </button>

      {/* DESPLEGABLE DE CONEXIONES / CATEGORÍAS HISTORIOGRÁFICAS */}
      <div ref={relationsMenuRef} className="relative">
        <button
          type="button"
          onClick={() => setIsRelationsMenuOpen((v) => !v)}
          className={`px-3 py-1.5 rounded-[10px] border text-xs tracking-wide cursor-pointer transition shadow-lg flex items-center gap-1.5 ${
            categoryFilter !== 'ALL'
              ? 'bg-white/15 border-white/30 text-white font-medium'
              : 'bg-[#1E2024]/92 backdrop-blur-md border-white/10 text-[#C4C7CE] hover:text-white'
          }`}
          title="Filtrar por categoría de relación historiográfica"
        >
          <span>Conexiones:</span>
          <span
            className="font-medium"
            style={{
              color: categoryFilter !== 'ALL' ? EDGE_CATEGORY_META[categoryFilter]?.color : '#FFFFFF'
            }}
          >
            {categoryFilter === 'ALL' ? 'Todas' : EDGE_CATEGORY_META[categoryFilter]?.shortLabel}
          </span>
          <span className="text-[9px] opacity-70 ml-0.5">{isRelationsMenuOpen ? '▲' : '▼'}</span>
        </button>

        {isRelationsMenuOpen && (
          <div className="absolute bottom-full mb-2 left-0 w-56 bg-[#1E2024]/98 backdrop-blur-xl border border-white/15 rounded-[12px] p-2 shadow-2xl z-50 space-y-1 animate-fade-in">
            <button
              onClick={() => {
                setCategoryFilter('ALL');
                setIsRelationsMenuOpen(false);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                categoryFilter === 'ALL'
                  ? 'bg-white/15 text-white font-medium'
                  : 'text-[#9AA0A6] hover:bg-white/6 hover:text-white'
              }`}
            >
              Mostrar Todas las relaciones
            </button>
            {(['FILIACION', 'TENSION', 'RED_SOCIAL', 'PRODUCCION', 'CRUCE_IA'] as EdgeCategory[]).map((cat) => {
              const meta = EDGE_CATEGORY_META[cat];
              const isAct = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  onClick={() => {
                    setCategoryFilter(cat);
                    setIsRelationsMenuOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition"
                  style={{
                    backgroundColor: isAct ? meta.badgeBg : 'transparent',
                    color: isAct ? '#FFFFFF' : '#C4C7CE'
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span>{meta.shortLabel}</span>
                  </div>
                  {isAct && <span className="text-[10px] text-white">✓</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* GLOSARIO SEMÁNTICO DE COLORES Y CRUCES IA (HOVER FLOTANTE) */}
      <div className="relative group/glossary">
        <button
          type="button"
          className="px-3 py-1.5 rounded-[10px] border border-[#2DD4BF]/40 bg-[#1E2024]/92 backdrop-blur-md text-[#2DD4BF] hover:bg-[#2DD4BF]/15 text-xs tracking-wide cursor-pointer transition shadow-lg flex items-center gap-1.5"
        >
          <span>🎨 Glosario de Colores &amp; Cruces IA</span>
        </button>

        <div className="hidden group-hover/glossary:block absolute bottom-full mb-2 left-0 w-84 bg-[#181A1E]/98 backdrop-blur-xl border border-white/15 rounded-[12px] p-3.5 shadow-2xl z-50 space-y-2.5 pointer-events-none">
          <div className="text-xs font-medium text-white border-b border-white/10 pb-1.5 flex items-center justify-between">
            <span>🎨 Semántica de Líneas y Conectores</span>
            <span className="text-[10px] text-[#2DD4BF]">TGP GraphRAG</span>
          </div>
          {(['CRUCE_IA', 'FILIACION', 'TENSION', 'RED_SOCIAL', 'PRODUCCION'] as EdgeCategory[]).map((cat) => {
            const meta = EDGE_CATEGORY_META[cat];
            return (
              <div key={cat} className="space-y-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2 font-medium" style={{ color: meta.color }}>
                    <span
                      className="w-5 h-0.5 inline-block"
                      style={{
                        backgroundColor: meta.dashArray ? 'transparent' : meta.color,
                        borderTop: meta.dashArray ? `2px dashed ${meta.color}` : 'none'
                      }}
                    />
                    <span>{meta.shortLabel}</span>
                  </div>
                  <span className="text-[9px] text-[#9AA0A6]">
                    {meta.dashArray ? 'Línea Punteada' : 'Trazo Continuo'}
                  </span>
                </div>
                <p className="text-[10px] text-[#C4C7CE] leading-snug pl-7">
                  {meta.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Toggle Filtro Temporal Diacrónico */}
      <button
        onClick={() => setShowTimeFilter((v) => !v)}
        className={`px-3 py-1.5 rounded-[10px] border text-xs tracking-wide cursor-pointer transition shadow-lg ${
          showTimeFilter
            ? 'bg-[#A8C7FA]/20 border-[#A8C7FA]/60 text-[#A8C7FA] font-medium shadow-xs'
            : 'bg-[#1E2024]/92 backdrop-blur-md border-white/10 text-[#9AA0A6] hover:text-white'
        }`}
        title="Filtrar pensadores y conexiones por horizonte temporal"
      >
        ⏱️ Época: {showTimeFilter ? `${timeMinYear}–${timeMaxYear}` : 'OFF'}
      </button>
    </div>
  );
};

