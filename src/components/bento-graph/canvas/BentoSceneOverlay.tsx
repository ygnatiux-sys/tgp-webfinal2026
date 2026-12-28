// src/components/bento-graph/canvas/BentoSceneOverlay.tsx
// Panel superpuesto cinemático con triple solapa: `Escena | Informe | Notas RAG`
// - Reutiliza la estética editorial de BentoPresentationOverlay y respeta los 4 temas (Noche, Cielo, Pizarra, Cozy).
// - Carga 1 sola fila de D1 por clave (con caché en sesión), sin llamar a Turso automáticamente.
// - Prioriza `anio_obra_ancla` sobre año de nacimiento para respetar la historia editorial real.

import React, { useEffect, useMemo, useState } from 'react';
import type { BentoEdge, BentoNode } from '../../../lib/bentoGraphDb';
import {
  buildCanonicalSceneKey,
  fetchEscenaInforme,
  type EscenaInformeCurado
} from '../../../lib/escenaInformeClient';

export interface ScenePayload {
  salaId?: string;
  title: string;
  subtitle?: string;
  anchorNode?: BentoNode | null;
  relationCode?: string | null;
  layer?: 'analitica' | 'analogica' | 'mixta';
  nodes: BentoNode[];
  edges: BentoEdge[];
  /** Campo opcional preparado para textos curados desde D1 (`grafo_escenas_informes`) */
  resumenCurado?: string;
}

interface BentoSceneOverlayProps {
  isOpen: boolean;
  scene: ScenePayload | null;
  onClose: () => void;
  onIsolateGroup: (nodeIds: string[]) => void;
  onSelectNode?: (node: BentoNode) => void;
}

type SceneTab = 'escena' | 'informe' | 'notas_rag';
type RagFilter = 'todas' | 'fuente_primaria' | 'critica_academica' | 'fragmento_turso';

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
  [/siglo\s+xx\b/i, 1950],
  [/contempor[aá]ne|siglo\s+xxi|presente/i, 2025]
];

export function resolveChronoYear(
  node: BentoNode,
  overrideObraAncla?: number | null
): { year: number | null; sortKey: number } {
  if (typeof overrideObraAncla === 'number' && Number.isFinite(overrideObraAncla)) {
    return { year: overrideObraAncla, sortKey: overrideObraAncla };
  }
  if (typeof node.year_start === 'number' && Number.isFinite(node.year_start)) {
    return { year: node.year_start, sortKey: node.year_start };
  }
  const ep = String(node.epoch || '').trim();
  if (ep) {
    const parenMatch = ep.match(/\([^)]*?(\d{3,4})[^)]*\)/);
    if (parenMatch) {
      const y = parseInt(parenMatch[1], 10);
      return { year: y, sortKey: y };
    }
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

function buildMarkdownExport(scene: ScenePayload, curated: EscenaInformeCurado | null, sortedNodes: BentoNode[]): string {
  const title = curated?.titulo || scene.title;
  const capa = curated?.capa || scene.layer || 'analitica';
  const lines: string[] = [
    `# ${title}`,
    '',
    `- **Capa:** ${capa}`,
    `- **Relación:** ${curated?.relacion_tipo || scene.relationCode || 'Constelación directa'}`,
    curated?.rango_anios_obras ? `- **Rango de obras:** ${curated.rango_anios_obras}` : '',
    curated?.rango_anios_biograficos ? `- **Rango biográfico:** ${curated.rango_anios_biograficos}` : '',
    '',
    '## Tesis y alcance',
    curated?.informe_estructurado?.tesis || curated?.escena_resumen || buildInstantCommonThread(scene, sortedNodes),
    '',
    '## Secuencia comentada'
  ].filter((x) => x !== '');

  if (curated?.informe_estructurado?.secuencia_comentada?.length) {
    for (const step of curated.informe_estructurado.secuencia_comentada) {
      lines.push(`- **${step.hito}:** ${step.funcion}`);
    }
  } else {
    for (const n of sortedNodes) {
      const y = resolveChronoYear(n).year;
      lines.push(`- **${n.label}** (${y !== null ? formatYearHuman(y) : n.epoch || 's/f'}): ${n.summary || 'Sin resumen.'}`);
    }
  }

  if (curated?.notas_rag?.length) {
    lines.push('', '## Aparato de citas / fuentes');
    for (const nr of curated.notas_rag) {
      lines.push(`- **${nr.autor}**, *${nr.obra}* (${nr.anio || 's/f'}): ${nr.cita_o_sintesis}`);
    }
  }

  if (curated?.informe_estructurado?.limite_de_prueba) {
    lines.push('', '## Límite de la prueba', curated.informe_estructurado.limite_de_prueba);
  }

  return lines.join('\n');
}

const PAGE_SIZE = 5;

export const BentoSceneOverlay: React.FC<BentoSceneOverlayProps> = ({
  isOpen,
  scene,
  onClose,
  onIsolateGroup,
  onSelectNode
}) => {
  const [activeTab, setActiveTab] = useState<SceneTab>('escena');
  const [page, setPage] = useState(0);
  const [curated, setCurated] = useState<EscenaInformeCurado | null>(null);
  const [loadingCurated, setLoadingCurated] = useState(false);
  const [ragFilter, setRagFilter] = useState<RagFilter>('todas');
  const [copiedMd, setCopiedMd] = useState(false);
  const [tursoLoading, setTursoLoading] = useState(false);
  const [tursoMessage, setTursoMessage] = useState<string | null>(null);
  const [tursoHits, setTursoHits] = useState<Array<{ title: string; author?: string; excerpt?: string }>>([]);

  useEffect(() => {
    setPage(0);
    setActiveTab('escena');
    setRagFilter('todas');
    setCopiedMd(false);
    setTursoHits([]);
    setTursoMessage(null);
  }, [scene?.title, scene?.relationCode, scene?.nodes.length, isOpen]);

  // Carga liviana por clave (1 sola fila de D1, cacheada en sesión)
  useEffect(() => {
    if (!isOpen || !scene) {
      setCurated(null);
      return;
    }
    let cancelled = false;
    setLoadingCurated(true);
    const salaId = scene.salaId || 'red-global-tgp';
    const rel = scene.relationCode || '';
    const capa = scene.layer === 'analogica' ? 'analogica' : scene.layer === 'analitica' ? 'analitica' : '';
    const clave = rel
      ? buildCanonicalSceneKey(salaId, capa || 'analogica', rel, scene.nodes.map((n) => n.id))
      : '';

    fetchEscenaInforme({
      clave: clave || undefined,
      sala: salaId,
      relacion: rel || undefined,
      capa: capa || undefined
    })
      .then((res) => {
        if (!cancelled) setCurated(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingCurated(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, scene?.salaId, scene?.relationCode, scene?.layer, scene?.nodes.length]);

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

  const curatedObraYearById = useMemo(() => {
    const map = new Map<string, number>();
    if (curated?.nodos_ordenados) {
      for (const cn of curated.nodos_ordenados) {
        if (cn.nodo_id && typeof cn.anio_obra_ancla === 'number') {
          map.set(cn.nodo_id, cn.anio_obra_ancla);
        }
      }
    }
    return map;
  }, [curated]);

  const sortedNodes = useMemo(() => {
    if (!scene) return [];
    const unique = new Map<string, BentoNode>();
    for (const n of scene.nodes) {
      if (!unique.has(n.id)) unique.set(n.id, n);
    }
    return Array.from(unique.values()).sort((a, b) => {
      const ca = resolveChronoYear(a, curatedObraYearById.get(a.id)).sortKey;
      const cb = resolveChronoYear(b, curatedObraYearById.get(b.id)).sortKey;
      if (ca !== cb) return ca - cb;
      return a.label.localeCompare(b.label, 'es');
    });
  }, [scene, curatedObraYearById]);

  const totalPages = Math.max(1, Math.ceil(sortedNodes.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleCards = sortedNodes.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const remainingNext = Math.max(0, sortedNodes.length - (safePage + 1) * PAGE_SIZE);

  const commonThread = useMemo(() => {
    if (!scene) return '';
    if (curated?.escena_resumen) return curated.escena_resumen;
    return buildInstantCommonThread(scene, sortedNodes);
  }, [scene, curated, sortedNodes]);

  const filteredNotasRag = useMemo(() => {
    const list = curated?.notas_rag || [];
    if (ragFilter === 'todas') return list;
    return list.filter((n) => n.tipo_nota === ragFilter);
  }, [curated, ragFilter]);

  const handleCopyMarkdown = async () => {
    if (!scene) return;
    const md = buildMarkdownExport(scene, curated, sortedNodes);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 1800);
    } catch {}
  };

  const handleExpandInTurso = async () => {
    if (!scene || tursoLoading) return;
    setTursoLoading(true);
    setTursoMessage(null);
    try {
      const queryLabel = curated?.titulo || scene.title;
      const res = await fetch('/api/bento-graph/smart-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'turso-mentions',
          query: queryLabel,
          nodeLabel: sortedNodes[0]?.label || queryLabel
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setTursoMessage('Requiere sesión activa de Cloudflare Access para consultar el corpus Turso.');
        return;
      }
      const hits = Array.isArray(data?.mentions) ? data.mentions : Array.isArray(data?.hits) ? data.hits : [];
      if (hits.length === 0) {
        setTursoMessage('Sin coincidencias adicionales en el corpus Turso para este recorte.');
      } else {
        setTursoHits(
          hits.slice(0, 6).map((h: any) => ({
            title: h.titulo || h.title || 'Libro en corpus TGP',
            author: h.autor || h.author || undefined,
            excerpt: h.fragmento || h.excerpt || h.snippet || undefined
          }))
        );
      }
    } catch {
      setTursoMessage('No se pudo contactar al conector de Turso en este momento.');
    } finally {
      setTursoLoading(false);
    }
  };

  if (!isOpen || !scene) return null;

  const effectiveLayer = curated?.capa || scene.layer || 'analitica';
  const layerBadge =
    effectiveLayer === 'analogica'
      ? { label: '╌╌ Capa Analógica', cls: 'text-[#2DD4BF] border-[#2DD4BF]/35 bg-[#2DD4BF]/10' }
      : effectiveLayer === 'mixta'
        ? { label: '━╌ Analítica + Analógica', cls: 'text-[#A8C7FA] border-[#A8C7FA]/35 bg-[#A8C7FA]/10' }
        : { label: '━━ Capa Analítica', cls: 'text-[#E5C158] border-[#E5C158]/35 bg-[#E5C158]/10' };

  const nodeById = new Map<string, BentoNode>(sortedNodes.map((n) => [n.id, n]));

  return (
    <div
      data-grafo-scene="overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Escena: ${curated?.titulo || scene.title}`}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
      className="tgp-scene-print-root fixed inset-0 z-[80] bg-[#0B0C10]/82 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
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
        @media print {
          body * { visibility: hidden !important; }
          .tgp-scene-print-root, .tgp-scene-print-root * { visibility: visible !important; }
          .tgp-scene-print-root {
            position: static !important;
            background: #FFFFFF !important;
            color: #111827 !important;
            padding: 0 !important;
          }
          .tgp-scene-print-panel {
            background: #FFFFFF !important;
            color: #111827 !important;
            border: none !important;
            box-shadow: none !important;
            max-width: 100% !important;
          }
          .tgp-no-print { display: none !important; }
        }
      `}</style>

      <div
        data-grafo-scene="panel"
        className="tgp-scene-print-panel w-full max-w-6xl max-h-[90vh] rounded-[24px] bg-[#16171B]/96 border border-white/12 shadow-[0_28px_80px_rgba(0,0,0,0.68)] p-5 sm:p-7 flex flex-col gap-5 my-auto overflow-hidden"
      >
        {/* CABECERA FIJA + SELECTOR TRIPLE: Escena | Informe | Notas RAG */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4 shrink-0">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#9AA0A6]">
              <span>{sortedNodes.length} piezas</span>
              {(curated?.relacion_tipo || scene.relationCode) && (
                <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/12 text-[#E3E3E3]">
                  {curated?.relacion_tipo || scene.relationCode}
                </span>
              )}
              {curated && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                  Curado D1
                </span>
              )}
            </div>
            <h2 className="font-gloock text-xl sm:text-2xl lg:text-3xl text-[#F5F3EE] leading-tight">
              {curated?.titulo || scene.title}
            </h2>
          </div>

          <div className="tgp-no-print flex flex-wrap items-center gap-2 shrink-0">
            {/* Selector triple limpio */}
            <div
              role="tablist"
              aria-label="Vistas de escena"
              className="inline-flex items-center p-1 rounded-full bg-white/[0.06] border border-white/12 text-xs"
            >
              {([
                { id: 'escena' as const, label: 'Escena' },
                { id: 'informe' as const, label: 'Informe' },
                {
                  id: 'notas_rag' as const,
                  label: `Notas RAG${curated?.notas_rag?.length ? ` (${curated.notas_rag.length})` : ''}`
                }
              ]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3 py-1 rounded-full cursor-pointer transition font-medium focus:outline-none ${
                    activeTab === t.id
                      ? 'bg-[#B3D9FF] text-[#0C2340] font-semibold'
                      : 'text-[#C4C7CE] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-full bg-[#24262C] hover:bg-[#2E313A] border border-white/12 text-xs font-medium text-[#E6E4DE] cursor-pointer transition shrink-0 focus:outline-none"
            >
              ✕ Volver al mapa
            </button>
          </div>
        </div>

        {/* CUERPO INTERNO DESPLAZABLE SEGÚN SOLAPA */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-5">
          {activeTab === 'escena' && (
            <>
              {/* ZONA 1: TIRA DE HASTA 5 CARTAS ORDENADAS POR OBRA ANCLA */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9AA0A6]">
                  <span>
                    Orden cronológico por obra ancla (izquierda → derecha)
                    {totalPages > 1 ? ` · Página ${safePage + 1} de ${totalPages}` : ''}
                  </span>
                  {totalPages > 1 && (
                    <div className="tgp-no-print flex items-center gap-2">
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
                    const chrono = resolveChronoYear(node, curatedObraYearById.get(node.id));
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

              {/* ZONA 2: HILO COMÚN (curado desde D1 o armado instantáneo) */}
              <section
                data-grafo-scene="thread"
                className="rounded-2xl bg-[#1E2026]/90 border border-white/10 p-4 sm:p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8BB4E0]">
                    Hilo común {loadingCurated ? '· verificando archivo…' : ''}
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
            </>
          )}

          {activeTab === 'informe' && (
            <div className="max-w-3xl mx-auto space-y-5 py-1">
              {/* Acciones de exportación */}
              <div className="tgp-no-print flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span className={`px-2.5 py-0.5 rounded-full border ${layerBadge.cls}`}>
                    {layerBadge.label}
                  </span>
                  {curated?.rango_anios_obras && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[#E3E3E3]">
                      Obras: {curated.rango_anios_obras}
                    </span>
                  )}
                  {curated?.rango_anios_biograficos && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/10 text-[#9AA0A6]">
                      Biográfico: {curated.rango_anios_biograficos}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="px-3 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-xs text-[#E6E4DE] cursor-pointer transition"
                  >
                    {copiedMd ? '✓ Copiado' : 'Copiar Markdown'}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-xs text-[#E6E4DE] cursor-pointer transition"
                  >
                    Imprimir / PDF
                  </button>
                </div>
              </div>

              {!curated && (
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                  Este recorte todavía no tiene informe curado en D1. Debajo ves la vista previa armada automáticamente desde los metadatos de las aristas.
                </div>
              )}

              {/* Bloque 1: Tesis y alcance */}
              <section data-grafo-scene="thread" className="rounded-2xl bg-[#1E2026]/90 border border-white/10 p-5 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8BB4E0]">
                  1. Tesis y alcance
                </h3>
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#E6E4DE]">
                  {curated?.informe_estructurado?.tesis || commonThread}
                </p>
              </section>

              {/* Bloque 2: Secuencia comentada */}
              <section data-grafo-scene="thread" className="rounded-2xl bg-[#1E2026]/90 border border-white/10 p-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8BB4E0]">
                  2. Secuencia comentada (por obra ancla)
                </h3>
                <ol className="space-y-3">
                  {curated?.informe_estructurado?.secuencia_comentada?.length ? (
                    curated.informe_estructurado.secuencia_comentada.map((step, i) => {
                      const targetNode = step.nodo_id ? nodeById.get(step.nodo_id) : undefined;
                      return (
                        <li key={i} className="border-l-2 border-[#8BB4E0]/45 pl-3.5 space-y-0.5">
                          <div className="text-xs font-semibold text-[#F5F3EE] flex items-center gap-2">
                            <span>{step.hito}</span>
                            {targetNode && onSelectNode && (
                              <button
                                type="button"
                                onClick={() => onSelectNode(targetNode)}
                                className="tgp-no-print text-[10.5px] font-normal text-[#8BB4E0] hover:underline cursor-pointer"
                              >
                                Ver en grafo →
                              </button>
                            )}
                          </div>
                          <p className="text-xs sm:text-[13.5px] leading-relaxed text-[#C4C7CE]">
                            {step.funcion}
                          </p>
                        </li>
                      );
                    })
                  ) : (
                    sortedNodes.map((n) => {
                      const y = resolveChronoYear(n).year;
                      return (
                        <li key={n.id} className="border-l-2 border-white/20 pl-3.5 space-y-0.5">
                          <div className="text-xs font-semibold text-[#F5F3EE]">
                            {n.label} · {y !== null ? formatYearHuman(y) : n.epoch || 'Sin fecha'}
                          </div>
                          <p className="text-xs text-[#C4C7CE] leading-relaxed">
                            {n.summary || 'Sin descripción cargada.'}
                          </p>
                        </li>
                      );
                    })
                  )}
                </ol>
              </section>

              {/* Bloque 3: Aparato de citas / fuentes */}
              <section data-grafo-scene="thread" className="rounded-2xl bg-[#1E2026]/90 border border-white/10 p-5 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8BB4E0]">
                  3. Aparato de citas y fuentes
                </h3>
                {curated?.notas_rag?.length ? (
                  <ul className="space-y-1.5 list-disc pl-4 text-xs sm:text-[13px] text-[#C4C7CE]">
                    {curated.notas_rag.map((nr) => (
                      <li key={nr.id}>
                        <strong className="text-[#F5F3EE]">{nr.autor}</strong>, <em>{nr.obra}</em>
                        {nr.anio ? ` (${nr.anio})` : ''}. {nr.editorial_o_contexto || ''}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="space-y-1 list-disc pl-4 text-xs text-[#C4C7CE]">
                    {Array.from(
                      new Set(
                        scene.edges
                          .map((e) => (e.book_or_source_title || e.evidence_book || '').trim())
                          .filter(Boolean)
                      )
                    ).map((src, i) => (
                      <li key={i}>{src}</li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Bloque 4: Límite de la prueba */}
              <section data-grafo-scene="thread" className="rounded-2xl bg-[#1E2026]/90 border border-white/10 p-5 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#DFBE82]">
                  4. Límite de la prueba (qué NO autoriza a afirmar)
                </h3>
                <p className="text-xs sm:text-[13.5px] leading-relaxed text-[#C4C7CE]">
                  {curated?.informe_estructurado?.limite_de_prueba ||
                    'Este recorte sintetiza únicamente los vínculos y fechas registradas en el grafo actual; no sustituye verificación de archivo primario ni implica causalidad donde la capa sea analógica.'}
                </p>
              </section>
            </div>
          )}

          {activeTab === 'notas_rag' && (
            <div className="max-w-3xl mx-auto space-y-4 py-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white/[0.05] border border-white/10 text-[11px]">
                  {([
                    { id: 'todas' as const, label: 'Todas' },
                    { id: 'fuente_primaria' as const, label: 'Fuentes primarias' },
                    { id: 'critica_academica' as const, label: 'Crítica' },
                    { id: 'fragmento_turso' as const, label: 'Turso' }
                  ]).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRagFilter(f.id)}
                      className={`px-2.5 py-1 rounded-full cursor-pointer transition ${
                        ragFilter === f.id
                          ? 'bg-[#B3D9FF] text-[#0C2340] font-semibold'
                          : 'text-[#C4C7CE] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={tursoLoading}
                  onClick={handleExpandInTurso}
                  className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-[#B3D9FF] hover:text-[#0C2340] border border-white/12 text-xs font-medium text-[#A8C7FA] cursor-pointer transition disabled:opacity-45"
                  title="Consulta manual bajo demanda al corpus de libros en Turso"
                >
                  {tursoLoading ? 'Consultando Turso…' : 'Ampliar en corpus (Turso)'}
                </button>
              </div>

              {filteredNotasRag.length === 0 ? (
                <div className="rounded-2xl bg-[#1E2026]/80 border border-white/10 p-5 text-xs text-[#9AA0A6]">
                  No hay notas RAG ancladas en D1 para este filtro todavía. Podés usar «Ampliar en corpus (Turso)» para explorar menciones bajo demanda.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredNotasRag.map((nr) => {
                    const matchedNode = nr.nodo_id ? nodeById.get(nr.nodo_id) : undefined;
                    return (
                      <article
                        key={nr.id}
                        data-grafo-scene="thread"
                        className="rounded-2xl bg-[#1E2026]/90 border border-white/10 p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-semibold text-[#F5F3EE]">
                            {matchedNode && onSelectNode ? (
                              <button
                                type="button"
                                onClick={() => onSelectNode(matchedNode)}
                                className="text-[#8BB4E0] hover:underline cursor-pointer"
                                title="Cerrar panel y enfocar nodo en el grafo"
                              >
                                {nr.autor}
                              </button>
                            ) : (
                              <span>{nr.autor}</span>
                            )}
                            <span className="text-[#9AA0A6] font-normal">
                              {' '}· <em>{nr.obra}</em> {nr.anio ? `(${nr.anio})` : ''}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                              nr.estado_verificacion === 'pendiente_cruce_turso'
                                ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                                : 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                            }`}
                          >
                            {nr.estado_verificacion}
                          </span>
                        </div>
                        <p className="text-xs sm:text-[13.5px] leading-relaxed text-[#E6E4DE]">
                          {nr.cita_o_sintesis}
                        </p>
                        {nr.editorial_o_contexto && (
                          <div className="text-[11px] text-[#9AA0A6]">{nr.editorial_o_contexto}</div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              {tursoMessage && (
                <div className="rounded-xl border border-white/12 bg-white/[0.04] px-4 py-2.5 text-xs text-[#C4C7CE]">
                  {tursoMessage}
                </div>
              )}

              {tursoHits.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8BB4E0]">
                    Resultados bajo demanda desde Turso ({tursoHits.length})
                  </div>
                  {tursoHits.map((h, i) => (
                    <div key={i} className="rounded-xl bg-[#1E2026]/80 border border-white/10 p-3 text-xs space-y-1">
                      <div className="font-semibold text-[#F5F3EE]">
                        {h.title} {h.author ? <span className="font-normal text-[#9AA0A6]">· {h.author}</span> : null}
                      </div>
                      {h.excerpt && <p className="text-[#C4C7CE] leading-relaxed">{h.excerpt}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ZONA 3 (ABAJO): CONTROLES MÍNIMOS */}
        <footer className="tgp-no-print flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10 shrink-0">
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
