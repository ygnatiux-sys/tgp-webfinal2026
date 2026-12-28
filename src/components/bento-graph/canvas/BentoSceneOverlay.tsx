// src/components/bento-graph/canvas/BentoSceneOverlay.tsx
// Panel superpuesto cinemático ("Escena" de hasta 5 cartas ordenadas en el tiempo + Hilo común sin IA)
// - Reutiliza la estética editorial de BentoPresentationOverlay y respeta los 4 temas (Noche, Cielo, Pizarra, Cozy).
// - Cero librerías nuevas, cero llamadas a IA en vivo, preparado para `resumenCurado?: string`.

import React, { useEffect, useMemo, useState } from 'react';
import type { BentoEdge, BentoNode } from '../../../lib/bentoGraphDb';

export interface ScenePayload {
  title: string;
  subtitle?: string;
  anchorNode?: BentoNode | null;
  relationCode?: string | null;
  layer?: 'analitica' | 'analogica' | 'mixta';
  nodes: BentoNode[];
  edges: BentoEdge[];
  /** Campo opcional preparado para futuros textos curados desde D1 (`escenas_curadas`) */
  resumenCurado?: string;
}

interface BentoSceneOverlayProps {
  isOpen: boolean;
  scene: ScenePayload | null;
  onClose: () => void;
  onIsolateGroup: (nodeIds: string[]) => void;
  onSelectNode?: (node: BentoNode) => void;
}

const PERIOD_FALLBACK_ORDER: Array<[RegExp, number]> = [
  [/paleol[ií]tic/i, -12000],
  [/neol[ií]tic/i, -6000],
  [/predin[aá]stic/i, -3200],
  [/bronce\s+antiguo|bronce\s+temprano/i, -2400],
  [/dinast[ií]a\s+shang/i, -1400],
  [/egipto\s+fara[oó]nico|reino\s+nuevo/i, -1350],
  [/sanxingdui/i, -1200],
  [/bronce\s+tard[ií]o|bronce\s+final/i, -1100],
  [/edad\s+del\s+bronce/i, -2000],
  [/edad\s+del\s+hierro/i, -750],
  [/woodland|hopewell/i, -200],
  [/antig[uü]edad|cl[aá]sic/i, -300],
  [/edad\s+media|medieval/i, 1100],
  [/renacimiento/i, 1500],
  [/barroco/i, 1650],
  [/ilustraci[oó]n/i, 1760],
  [/thule|edad\s+moderna/i, 1550],
  [/siglo\s+xix/i, 1850],
  [/siglo\s+xx/i, 1950],
  [/contempor[aá]ne|siglo\s+xxi/i, 2010]
];

export function resolveChronoYear(node: BentoNode): { year: number | null; sortKey: number } {
  if (typeof node.year_start === 'number' && Number.isFinite(node.year_start)) {
    return { year: node.year_start, sortKey: node.year_start };
  }
  const ep = String(node.epoch || '').trim();
  if (ep) {
    const negMatch = ep.match(/(-?\d{3,4})\s*(a\.?\s*c\.?|bce)/i);
    if (negMatch) {
      const y = -Math.abs(parseInt(negMatch[1], 10));
      return { year: y, sortKey: y };
    }
    const yrMatch = ep.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
    if (yrMatch) {
      const y = parseInt(yrMatch[1], 10);
      return { year: y, sortKey: y };
    }
    for (const [rx, approx] of PERIOD_FALLBACK_ORDER) {
      if (rx.test(ep)) return { year: null, sortKey: approx };
    }
  }
  return { year: null, sortKey: 99999 };
}

function formatYearHuman(year: number): string {
  if (year < 0) return `${Math.abs(year)} a. C.`;
  return `${year}`;
}

function getMonogram(label: string): string {
  const words = String(label || 'TGP')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2 || w.length === 1);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return String(label || 'TG').slice(0, 2).toUpperCase();
}

function buildInstantCommonThread(scene: ScenePayload, sortedNodes: BentoNode[]): string {
  if (scene.resumenCurado && scene.resumenCurado.trim()) {
    return scene.resumenCurado.trim();
  }

  const numericYears = sortedNodes
    .map((n) => resolveChronoYear(n).year)
    .filter((y): y is number => y !== null);
  const minY = numericYears.length ? Math.min(...numericYears) : null;
  const maxY = numericYears.length ? Math.max(...numericYears) : null;
  const timeSpan =
    minY !== null && maxY !== null
      ? minY === maxY
        ? `en torno a ${formatYearHuman(minY)}`
        : `entre ${formatYearHuman(minY)} y ${formatYearHuman(maxY)}`
      : (() => {
          const epochs = Array.from(new Set(sortedNodes.map((n) => (n.epoch || '').trim()).filter(Boolean)));
          return epochs.length ? `a lo largo de ${epochs.slice(0, 3).join(', ')}` : 'en un mismo eje histórico';
        })();

  const regions = Array.from(
    new Set(
      sortedNodes
        .map((n) => String(n.region || n.city_name || '').trim())
        .filter((r) => r && r.toLowerCase() !== 'global')
    )
  );
  const regionPhrase =
    regions.length > 0
      ? `atravesando ${regions.slice(0, 4).join(', ')}${regions.length > 4 ? ` y ${regions.length - 4} regiones más` : ''}`
      : 'en distintas geografías';

  const anchorLabel = scene.anchorNode?.label || scene.title;
  const relLabel = scene.relationCode ? `bajo el vínculo ${scene.relationCode}` : 'en constelación directa';

  const sampleEdge = scene.edges.find((e) => (e.book_or_source_title || e.evidence_note || e.relation_label)?.trim());
  const sampleNote = sampleEdge?.evidence_note?.trim() || sampleEdge?.relation_label?.trim() || '';
  const sampleSource = sampleEdge?.book_or_source_title?.trim() || sampleEdge?.evidence_book?.trim() || '';

  const parts: string[] = [
    `Esta escena reúne ${sortedNodes.length} piezas vinculadas en torno a «${anchorLabel}» (${relLabel}), desplegadas ${timeSpan} y ${regionPhrase}.`
  ];
  if (sampleNote && sampleNote.length > 18) {
    parts.push(`Hilo registrado: ${sampleNote.replace(/\.$/, '')}.`);
  }
  if (sampleSource) {
    parts.push(`Referencia documental destacada: ${sampleSource}.`);
  }

  return parts.join(' ');
}

const PAGE_SIZE = 5;

export const BentoSceneOverlay: React.FC<BentoSceneOverlayProps> = ({
  isOpen,
  scene,
  onClose,
  onIsolateGroup,
  onSelectNode
}) => {
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [scene?.title, scene?.relationCode, scene?.nodes.length, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const sortedNodes = useMemo(() => {
    if (!scene) return [];
    const unique = new Map<string, BentoNode>();
    for (const n of scene.nodes) {
      if (!unique.has(n.id)) unique.set(n.id, n);
    }
    return Array.from(unique.values()).sort((a, b) => {
      const ca = resolveChronoYear(a).sortKey;
      const cb = resolveChronoYear(b).sortKey;
      if (ca !== cb) return ca - cb;
      return a.label.localeCompare(b.label, 'es');
    });
  }, [scene]);

  const totalPages = Math.max(1, Math.ceil(sortedNodes.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleCards = sortedNodes.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const remainingNext = Math.max(0, sortedNodes.length - (safePage + 1) * PAGE_SIZE);

  const commonThread = useMemo(() => {
    if (!scene) return '';
    return buildInstantCommonThread(scene, sortedNodes);
  }, [scene, sortedNodes]);

  if (!isOpen || !scene) return null;

  const layerBadge =
    scene.layer === 'analogica'
      ? { label: '╌╌ Capa Analógica', cls: 'text-[#2DD4BF] border-[#2DD4BF]/35 bg-[#2DD4BF]/10' }
      : scene.layer === 'mixta'
        ? { label: '━╌ Analítica + Analógica', cls: 'text-[#A8C7FA] border-[#A8C7FA]/35 bg-[#A8C7FA]/10' }
        : { label: '━━ Capa Analítica', cls: 'text-[#E5C158] border-[#E5C158]/35 bg-[#E5C158]/10' };

  return (
    <div
      data-grafo-scene="overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Escena: ${scene.title}`}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[80] bg-[#0B0C10]/82 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <style>{`
        @keyframes tgpSceneCardIn {
          from { opacity: 0; transform: translateY(14px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .tgp-scene-card {
          animation: tgpSceneCardIn 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .tgp-scene-card {
            animation: none !important;
          }
        }
      `}</style>

      <div
        data-grafo-scene="panel"
        className="w-full max-w-6xl rounded-[24px] bg-[#16171B]/96 border border-white/12 shadow-[0_28px_80px_rgba(0,0,0,0.68)] p-5 sm:p-7 flex flex-col gap-6 my-auto"
      >
        {/* Cabecera sobria */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#9AA0A6]">
              <span>Escena cronológica · {sortedNodes.length} piezas</span>
              {scene.relationCode && (
                <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/12 text-[#E3E3E3]">
                  {scene.relationCode}
                </span>
              )}
            </div>
            <h2 className="font-gloock text-2xl sm:text-3xl text-[#F5F3EE] leading-tight">
              {scene.title}
            </h2>
            {scene.subtitle && (
              <p className="text-xs sm:text-sm text-[#9AA0A6]">{scene.subtitle}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-full bg-[#24262C] hover:bg-[#2E313A] border border-white/12 text-xs font-medium text-[#E6E4DE] cursor-pointer transition shrink-0"
          >
            ✕ Volver al mapa (Esc)
          </button>
        </div>

        {/* ZONA 1 (ARRIBA): TIRA DE HASTA 5 CARTAS "STELLAR GUESTS" ORDENADAS CRONOLÓGICAMENTE */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9AA0A6]">
            <span>
              Orden cronológico (izquierda → derecha)
              {totalPages > 1 ? ` · Página ${safePage + 1} de ${totalPages}` : ''}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-3 py-1 rounded-full bg-[#24262C] hover:bg-[#2E313A] disabled:opacity-35 border border-white/12 text-xs text-[#E6E4DE] cursor-pointer disabled:cursor-not-allowed transition"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="px-3 py-1 rounded-full bg-[#24262C] hover:bg-[#2E313A] disabled:opacity-35 border border-white/12 text-xs text-[#E6E4DE] cursor-pointer disabled:cursor-not-allowed transition"
                >
                  Ver siguientes ({Math.min(PAGE_SIZE, remainingNext)}) →
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {visibleCards.map((node, idx) => {
              const chrono = resolveChronoYear(node);
              const yearBadge =
                chrono.year !== null ? formatYearHuman(chrono.year) : node.epoch || 'Sin fecha';
              const regionText = String(node.region || node.city_name || '').trim();
              const hasImage = Boolean(node.primary_image_url && String(node.primary_image_url).trim());

              return (
                <article
                  key={`${safePage}-${node.id}`}
                  style={{ animationDelay: `${idx * 55}ms` }}
                  onClick={() => onSelectNode?.(node)}
                  className={`tgp-scene-card group rounded-2xl bg-[#1E2026] border border-white/10 hover:border-[#8BB4E0]/55 overflow-hidden flex flex-col transition-colors ${
                    onSelectNode ? 'cursor-pointer' : ''
                  }`}
                >
                  {hasImage ? (
                    /* MOLDE 1: Retrato / Objeto con imagen */
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#141519] border-b border-white/10">
                      <img
                        src={node.primary_image_url!}
                        alt={node.label}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover object-[50%_22%] transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                  ) : (
                    /* MOLDE 2: Folio / Ficha editorial (cero cuadros vacíos o rotos) */
                    <div className="aspect-[4/3] w-full px-3.5 py-3 bg-gradient-to-br from-[#23262E] to-[#17191F] border-b border-white/10 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <span className="w-9 h-9 rounded-xl bg-[#8BB4E0]/15 border border-[#8BB4E0]/35 text-[#A8C7FA] font-gloock text-sm flex items-center justify-center">
                          {getMonogram(node.label)}
                        </span>
                        <span className="text-[9.5px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.06] text-[#9AA0A6]">
                          {node.type || 'ficha'}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-[10px] font-mono text-[#DFBE82] truncate">
                          {yearBadge}
                        </div>
                        {regionText && (
                          <div className="text-[10.5px] text-[#C4C7CE] truncate">{regionText}</div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-[#9AA0A6]">
                        <span className="truncate">{yearBadge}</span>
                        {hasImage && regionText && <span className="truncate">{regionText}</span>}
                      </div>
                      <h3 className="font-gloock text-[15px] leading-snug text-[#F5F3EE] line-clamp-2 group-hover:text-[#A8C7FA] transition-colors">
                        {node.label}
                      </h3>
                      {node.epoch && chrono.year !== null && (
                        <div className="text-[10.5px] text-[#9AA0A6] truncate">{node.epoch}</div>
                      )}
                    </div>
                    {node.summary && (
                      <p className="text-[11px] leading-relaxed text-[#C4C7CE] line-clamp-3">
                        {node.summary}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* ZONA 2 (CENTRO): HILO COMÚN INSTANTÁNEO (SIN IA) */}
        <section
          data-grafo-scene="thread"
          className="rounded-2xl bg-[#1E2026]/90 border border-white/10 p-4 sm:p-5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8BB4E0]">
              Hilo común
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono border ${layerBadge.cls}`}
            >
              {layerBadge.label}
            </span>
          </div>
          <p className="text-sm sm:text-[15px] leading-relaxed text-[#E6E4DE] max-w-4xl">
            {commonThread}
          </p>
        </section>

        {/* ZONA 3 (ABAJO): CONTROLES MÍNIMOS */}
        <footer className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              onIsolateGroup(sortedNodes.map((n) => n.id));
              onClose();
            }}
            className="px-4 py-2 rounded-full bg-[#B3D9FF] hover:bg-[#96CAFF] text-[#0C2340] font-semibold text-xs cursor-pointer transition shadow-xs"
          >
            Aislar este grupo en el mapa
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-[#24262C] hover:bg-[#2E313A] border border-white/12 text-xs font-medium text-[#E6E4DE] cursor-pointer transition"
          >
            Volver al mapa
          </button>
        </footer>
      </div>
    </div>
  );
};
