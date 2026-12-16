// src/components/bento-graph/canvas/BentoPresentationOverlay.tsx
// Modo Presentación Audiovisual (2 capas sincronizadas) + Vista "Cara a Cara" (DESMONTA_A)
// - Capa 1 (Fondo vivo): dispara vuelo/zoom nativo en Orbital 3D, Sigma.js o Mapa Leaflet.
// - Capa 2 (Primer plano): GSAP coreografía tarjetas 2D con tipografía thin y scrim oscuro estratégico.
// - Segunda Pantalla (BroadcastChannel 'tgp-bento-stage'): proyección/grabación limpia sin controles.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import type { BentoEdge, BentoNode } from '../../../lib/bentoGraphDb';

export const TGP_STAGE_CHANNEL = 'tgp-bento-stage';
const TGP_STAGE_STORAGE_KEY = 'tgp_bento_stage_latest';

export type ScrimIntensity = 'cine' | 'sutil' | 'off';

export interface PresentationSlide {
  id: string;
  kind: 'single' | 'versus';
  primaryNode: BentoNode;
  secondaryNode?: BentoNode;
  edgeLabel?: string;
  edgeRelation?: string;
  evidenceNote?: string;
  paragraphs: string[];
  secondaryParagraphs?: string[];
}

export interface StageBroadcastPayload {
  type: 'SLIDE_UPDATE' | 'STAGE_CLOSE' | 'REQUEST_SYNC';
  hubTitle?: string;
  slideIndex?: number;
  totalSlides?: number;
  scrim?: ScrimIntensity;
  slide?: PresentationSlide | null;
}

function isRuptureEdge(e: BentoEdge): boolean {
  const hay = `${e.relation_type || ''} ${e.category || ''} ${e.relation_label || ''}`.toUpperCase();
  return /DESMONTA|TENSION|REFUTA|RUPTURA|CONTRA|CRITICA/.test(hay);
}

function splitToTwoParagraphs(text?: string, fallback?: string): string[] {
  const raw = (text || '').trim() || (fallback || 'Nodo histórico integrado en la cartografía conceptual de The Great Puzzle Project.');
  const parts = raw
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) return parts.slice(0, 2);
  // Si es un solo bloque largo, dividir en 2 tramos por punto seguido
  const sentences = raw.match(/[^.!?]+[.!?]+/g);
  if (sentences && sentences.length >= 2) {
    const mid = Math.ceil(sentences.length / 2);
    return [sentences.slice(0, mid).join(' ').trim(), sentences.slice(mid).join(' ').trim()];
  }
  return [raw];
}

export function buildPresentationSlides(
  nodes: BentoNode[],
  edges: BentoEdge[],
  selectedNodeId?: string | null,
  onlyVersus = false
): PresentationSlide[] {
  const nodeMap = new Map<string, BentoNode>(nodes.map((n) => [n.id, n]));
  const slides: PresentationSlide[] = [];
  const usedPairs = new Set<string>();

  // 1. Duelos "Cara a Cara" (DESMONTA_A / TENSION / REFUTA)
  for (const e of edges) {
    if (!isRuptureEdge(e)) continue;
    const src = nodeMap.get(e.source_id);
    const tgt = nodeMap.get(e.target_id);
    if (!src || !tgt || src.id === tgt.id) continue;
    const pairKey = [src.id, tgt.id].sort().join('::');
    if (usedPairs.has(pairKey)) continue;
    usedPairs.add(pairKey);

    slides.push({
      id: `vs-${e.id}`,
      kind: 'versus',
      primaryNode: src,
      secondaryNode: tgt,
      edgeLabel: e.relation_label || 'Tensión historiográfica',
      edgeRelation: e.relation_type || 'DESMONTA_A',
      evidenceNote: e.evidence_note || e.book_or_source_title || e.evidence_book || undefined,
      paragraphs: splitToTwoParagraphs(src.summary, `${src.label} (${src.epoch || 'Sin fecha'})`),
      secondaryParagraphs: splitToTwoParagraphs(tgt.summary, `${tgt.label} (${tgt.epoch || 'Sin fecha'})`)
    });
  }

  // Fallback inteligente: si en el recorte actual no hay aristas etiquetadas DESMONTA_A,
  // armar duelos Cara a Cara con las conexiones más fuertes entre pensadores distintos
  if (slides.length === 0) {
    const sortedEdges = [...edges].sort((a, b) => Number(b.weight || 5) - Number(a.weight || 5));
    for (const e of sortedEdges) {
      if (slides.length >= 6) break;
      const src = nodeMap.get(e.source_id);
      const tgt = nodeMap.get(e.target_id);
      if (!src || !tgt || src.id === tgt.id) continue;
      const pairKey = [src.id, tgt.id].sort().join('::');
      if (usedPairs.has(pairKey)) continue;
      usedPairs.add(pairKey);

      slides.push({
        id: `vs-${e.id}`,
        kind: 'versus',
        primaryNode: src,
        secondaryNode: tgt,
        edgeLabel: e.relation_label || 'Contraste / Transmisión directa',
        edgeRelation: e.relation_type || 'CONTRASTE',
        evidenceNote: e.evidence_note || e.book_or_source_title || e.evidence_book || undefined,
        paragraphs: splitToTwoParagraphs(src.summary, `${src.label} (${src.epoch || 'Sin fecha'})`),
        secondaryParagraphs: splitToTwoParagraphs(tgt.summary, `${tgt.label} (${tgt.epoch || 'Sin fecha'})`)
      });
    }
  }

  if (onlyVersus) return slides;

  // 2. Nodos clave (priorizando el seleccionado y los de mayor grado de conexión)
  const degree = new Map<string, number>();
  edges.forEach((e) => {
    degree.set(e.source_id, (degree.get(e.source_id) || 0) + 1);
    degree.set(e.target_id, (degree.get(e.target_id) || 0) + 1);
  });

  const sortedNodes = [...nodes].sort((a, b) => {
    if (selectedNodeId && a.id === selectedNodeId) return -1;
    if (selectedNodeId && b.id === selectedNodeId) return 1;
    return (degree.get(b.id) || 0) - (degree.get(a.id) || 0);
  });

  // Intercalar: si hay un nodo seleccionado, arrancamos con él; si no, arrancamos con el primer Cara a Cara
  const singleSlides: PresentationSlide[] = sortedNodes.slice(0, 18).map((n) => ({
    id: `node-${n.id}`,
    kind: 'single',
    primaryNode: n,
    paragraphs: splitToTwoParagraphs(n.summary, `${n.label} · ${n.epoch || 'Archivo TGP'}`)
  }));

  if (selectedNodeId && singleSlides.length > 0) {
    return [singleSlides[0], ...slides, ...singleSlides.slice(1)];
  }
  return [...slides, ...singleSlides];
}

// ---------------------------------------------------------------------------
// TARJETA COMPARTIDA (USADA TANTO EN EL OVERLAY PRINCIPAL COMO EN SEGUNDA PANTALLA)
// ---------------------------------------------------------------------------
const StageSlideCards: React.FC<{
  slide: PresentationSlide;
  isMirror?: boolean;
}> = ({ slide, isMirror = false }) => {
  const singleRef = useRef<HTMLDivElement | null>(null);
  const leftRef = useRef<HTMLDivElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);
  const badgeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      if (slide.kind === 'single' && singleRef.current) {
        gsap.fromTo(
          singleRef.current,
          { opacity: 0, y: 28, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'power3.out' }
        );
      } else if (slide.kind === 'versus') {
        if (leftRef.current) {
          gsap.fromTo(
            leftRef.current,
            { opacity: 0, x: -56, scale: 0.96 },
            { opacity: 1, x: 0, scale: 1, duration: 0.55, ease: 'power3.out' }
          );
        }
        if (rightRef.current) {
          gsap.fromTo(
            rightRef.current,
            { opacity: 0, x: 56, scale: 0.96 },
            { opacity: 1, x: 0, scale: 1, duration: 0.55, ease: 'power3.out', delay: 0.06 }
          );
        }
        if (badgeRef.current) {
          gsap.fromTo(
            badgeRef.current,
            { opacity: 0, scale: 0.75 },
            { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.6)', delay: 0.14 }
          );
        }
      }
    });
    return () => ctx.revert();
  }, [slide.id]);

  if (slide.kind === 'versus' && slide.secondaryNode) {
    const left = slide.primaryNode;
    const right = slide.secondaryNode;
    return (
      <div
        className={`w-full max-w-5xl mx-auto px-4 md:px-8 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 md:gap-5 pointer-events-auto ${
          isMirror ? 'scale-105' : ''
        }`}
      >
        {/* TARJETA IZQUIERDA: TESIS / ACTOR A */}
        <article
          ref={leftRef}
          className="rounded-2xl bg-[#111317]/88 backdrop-blur-xl border border-white/[0.12] p-5 md:p-6 shadow-2xl space-y-3.5"
        >
          <div className="flex items-center gap-3.5">
            {left.primary_image_url ? (
              <img
                src={left.primary_image_url}
                alt={left.label}
                className="w-14 h-14 rounded-full object-cover border border-white/20 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-white/[0.06] border border-white/15 flex items-center justify-center text-sm text-[#A8C7FA] shrink-0">
                {left.label.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#A8C7FA]">
                Tesis · {left.epoch || 'Origen'}
              </div>
              <h3 className="text-lg md:text-xl font-light tracking-tight text-white truncate">
                {left.label}
              </h3>
            </div>
          </div>
          <div className="space-y-2.5 text-[14px] md:text-[15px] leading-relaxed font-light text-[#D8DBE0]">
            {slide.paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>
        </article>

        {/* DIVISOR CENTRAL DE CONFLICTO (DESMONTA_A) */}
        <div ref={badgeRef} className="flex flex-col items-center justify-center text-center gap-2 py-1">
          <span className="px-3 py-1 rounded-full bg-[#2A1517]/92 border border-[#F87171]/40 text-[#FCA5A5] text-[10px] font-mono uppercase tracking-[0.18em] shadow-lg">
            {slide.edgeRelation || 'DESMONTA_A'}
          </span>
          <div className="max-w-[160px] text-[11px] font-light text-[#C4C7CE] leading-snug">
            {slide.edgeLabel}
          </div>
          {slide.evidenceNote && (
            <div className="max-w-[170px] text-[10px] font-mono text-[#8E918F] line-clamp-2">
              {slide.evidenceNote}
            </div>
          )}
        </div>

        {/* TARJETA DERECHA: REFUTACIÓN / ACTOR B */}
        <article
          ref={rightRef}
          className="rounded-2xl bg-[#111317]/88 backdrop-blur-xl border border-[#F87171]/25 p-5 md:p-6 shadow-2xl space-y-3.5"
        >
          <div className="flex items-center gap-3.5">
            {right.primary_image_url ? (
              <img
                src={right.primary_image_url}
                alt={right.label}
                className="w-14 h-14 rounded-full object-cover border border-[#F87171]/40 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-[#F87171]/10 border border-[#F87171]/30 flex items-center justify-center text-sm text-[#FCA5A5] shrink-0">
                {right.label.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FCA5A5]">
                Fricción · {right.epoch || 'Contraste'}
              </div>
              <h3 className="text-lg md:text-xl font-light tracking-tight text-white truncate">
                {right.label}
              </h3>
            </div>
          </div>
          <div className="space-y-2.5 text-[14px] md:text-[15px] leading-relaxed font-light text-[#D8DBE0]">
            {(slide.secondaryParagraphs || []).map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>
        </article>
      </div>
    );
  }

  // FOCO CINEMATOGRÁFICO INDIVIDUAL (2 PÁRRAFOS THIN)
  const n = slide.primaryNode;
  return (
    <article
      ref={singleRef}
      className={`w-full max-w-2xl mx-auto rounded-2xl bg-[#111317]/86 backdrop-blur-xl border border-white/[0.12] p-6 md:p-7 shadow-2xl pointer-events-auto space-y-4 ${
        isMirror ? 'max-w-3xl p-8' : ''
      }`}
    >
      <div className="flex items-center gap-4">
        {n.primary_image_url ? (
          <img
            src={n.primary_image_url}
            alt={n.label}
            className="w-16 h-16 rounded-full object-cover border border-white/20 shrink-0 shadow-lg"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-white/[0.06] border border-white/15 flex items-center justify-center text-base text-[#A8C7FA] shrink-0">
            {n.label.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#A8C7FA]">
            {n.epoch || 'Cartografía TGP'}
          </div>
          <h2 className="text-2xl md:text-3xl font-light tracking-tight text-white leading-tight">
            {n.label}
          </h2>
        </div>
      </div>

      <div className="space-y-3 text-[15px] md:text-[16px] leading-relaxed font-light text-[#E1E3E6]">
        {slide.paragraphs.map((p, idx) => (
          <p key={idx}>{p}</p>
        ))}
      </div>
    </article>
  );
};

// ---------------------------------------------------------------------------
// OVERLAY DE PRESENTACIÓN PRINCIPAL (SE MONTA SOBRE EL LIENZO VIVO)
// ---------------------------------------------------------------------------
interface OverlayProps {
  isOpen: boolean;
  onClose: () => void;
  hubTitle: string;
  nodes: BentoNode[];
  edges: BentoEdge[];
  selectedNodeId?: string | null;
  initialOnlyVersus?: boolean;
  onFocusNode: (node: BentoNode) => void;
}

export const BentoPresentationOverlay: React.FC<OverlayProps> = ({
  isOpen,
  onClose,
  hubTitle,
  nodes,
  edges,
  selectedNodeId,
  initialOnlyVersus = false,
  onFocusNode
}) => {
  const [onlyVersus, setOnlyVersus] = useState(initialOnlyVersus);
  const [scrim, setScrim] = useState<ScrimIntensity>('cine');
  const [slideIdx, setSlideIdx] = useState(0);
  const [mirrorOpened, setMirrorOpened] = useState(false);
  const [showMirrorTip, setShowMirrorTip] = useState(true);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const latestPayloadRef = useRef<StageBroadcastPayload | null>(null);

  useEffect(() => {
    if (isOpen && initialOnlyVersus) {
      setOnlyVersus(true);
      setSlideIdx(0);
    }
  }, [isOpen, initialOnlyVersus]);

  const slides = useMemo(
    () => buildPresentationSlides(nodes, edges, selectedNodeId, onlyVersus),
    [nodes, edges, selectedNodeId, onlyVersus]
  );

  const versusCount = useMemo(
    () => buildPresentationSlides(nodes, edges, null, true).length,
    [nodes, edges]
  );

  const currentSlide = slides[slideIdx] || slides[0] || null;

  useEffect(() => {
    if (slideIdx >= slides.length && slides.length > 0) {
      setSlideIdx(0);
    }
  }, [slides.length, slideIdx]);

  // Canal BroadcastChannel + handshake REQUEST_SYNC para Segunda Pantalla
  useEffect(() => {
    if (!isOpen || typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(TGP_STAGE_CHANNEL);
    ch.onmessage = (ev: MessageEvent<StageBroadcastPayload>) => {
      if (ev.data?.type === 'REQUEST_SYNC' && latestPayloadRef.current) {
        try {
          ch.postMessage(latestPayloadRef.current);
        } catch {}
      }
    };
    channelRef.current = ch;
    return () => {
      try {
        ch.postMessage({ type: 'STAGE_CLOSE' } satisfies StageBroadcastPayload);
        localStorage.removeItem(TGP_STAGE_STORAGE_KEY);
        ch.close();
      } catch {}
      channelRef.current = null;
    };
  }, [isOpen]);

  // Sincronizar Capa 1 (cámara nativa del grafo) + Segunda Pantalla + localStorage al cambiar de slide
  useEffect(() => {
    if (!isOpen || !currentSlide) return;
    onFocusNode(currentSlide.primaryNode);
    const msg: StageBroadcastPayload = {
      type: 'SLIDE_UPDATE',
      hubTitle,
      slideIndex: slideIdx,
      totalSlides: slides.length,
      scrim,
      slide: currentSlide
    };
    latestPayloadRef.current = msg;
    try {
      localStorage.setItem(TGP_STAGE_STORAGE_KEY, JSON.stringify(msg));
    } catch {}
    try {
      channelRef.current?.postMessage(msg);
    } catch {}
  }, [isOpen, currentSlide?.id, slideIdx, slides.length, scrim, hubTitle]);

  // Atajos de teclado: ← / → / Space / S (scrim) / Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setSlideIdx((i) => (slides.length ? (i + 1) % slides.length : 0));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideIdx((i) => (slides.length ? (i - 1 + slides.length) % slides.length : 0));
      } else if (e.key.toLowerCase() === 's') {
        setScrim((prev) => (prev === 'cine' ? 'sutil' : prev === 'sutil' ? 'off' : 'cine'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, slides.length, onClose]);

  if (!isOpen || !currentSlide) return null;

  const handleOpenMirror = () => {
    const url = `${window.location.pathname}?present=mirror`;
    window.open(url, 'tgp_bento_second_screen', 'width=1280,height=760,menubar=no,toolbar=no');
    setMirrorOpened(true);
    setShowMirrorTip(false);
    // Re-enviar el slide actual tras abrir la ventana hija
    setTimeout(() => {
      try {
        channelRef.current?.postMessage({
          type: 'SLIDE_UPDATE',
          hubTitle,
          slideIndex: slideIdx,
          totalSlides: slides.length,
          scrim,
          slide: currentSlide
        } satisfies StageBroadcastPayload);
      } catch {}
    }, 900);
  };

  const scrimBg =
    scrim === 'cine'
      ? 'radial-gradient(ellipse at 50% 35%, rgba(10,12,16,0.22) 0%, rgba(8,10,14,0.82) 72%, rgba(5,6,9,0.94) 100%)'
      : scrim === 'sutil'
        ? 'linear-gradient(to top, rgba(8,10,14,0.84) 0%, rgba(8,10,14,0.18) 55%, rgba(8,10,14,0.05) 100%)'
        : 'none';

  return (
    <div className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* SCRIM OSCURO ESTRATÉGICO (RESALTA EL ZOOM DEL GRAFO DE FONDO Y DA CONTRASTE A LAS TARJETAS) */}
      <div
        className="absolute inset-0 -z-10 transition-all duration-500 pointer-events-none"
        style={{ background: scrimBg }}
      />

      {/* BARRA SUPERIOR DISCRETA DE PRESENTACIÓN */}
      <div className="flex items-center justify-between gap-3 pointer-events-auto">
        <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#111317]/88 backdrop-blur-md border border-white/[0.10] text-xs text-[#E3E3E3]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#A8C7FA]" />
          <span className="font-light text-[#C4C7CE]">{hubTitle}</span>
          <span className="text-white/20">·</span>
          <span className="font-mono text-[11px] text-white">
            {slideIdx + 1} / {slides.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {showMirrorTip && !mirrorOpened && (
            <button
              type="button"
              onClick={handleOpenMirror}
              className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#111317]/88 backdrop-blur-md border border-[#A8C7FA]/30 text-[11px] font-light text-[#C2E7FF] hover:bg-[#1A2332] transition cursor-pointer"
              title="Abre una ventana limpia sin controles para proyector o grabación OBS"
            >
              <span>⧉ Sugerido: abrir Segunda Pantalla limpia</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenMirror}
            className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer backdrop-blur-md ${
              mirrorOpened
                ? 'bg-[#004A77]/70 border-[#A8C7FA]/40 text-[#C2E7FF]'
                : 'bg-[#111317]/88 border-white/[0.10] text-[#C4C7CE] hover:text-white'
            }`}
            title="Abrir ventana espejo sincronizada (BroadcastChannel)"
          >
            ⧉ {mirrorOpened ? 'Segunda Pantalla activa' : 'Segunda Pantalla'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-full bg-[#111317]/88 backdrop-blur-md border border-white/[0.10] text-xs text-[#C4C7CE] hover:text-white transition cursor-pointer"
            title="Salir de Presentación (Esc)"
          >
            ✕ Salir
          </button>
        </div>
      </div>

      {/* ZONA CENTRAL / INFERIOR: TARJETAS ANIMADAS CON GSAP */}
      <div className="my-auto py-3">
        <StageSlideCards slide={currentSlide} />
      </div>

      {/* DOCK INFERIOR MONOCROMÁTICO 2027 */}
      <div className="flex items-center justify-center pointer-events-auto">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-full bg-[#111317]/92 backdrop-blur-xl border border-white/[0.12] shadow-2xl text-xs">
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i - 1 + slides.length) % slides.length)}
            className="px-2.5 py-1 rounded-full hover:bg-white/10 text-[#E3E3E3] transition cursor-pointer"
            title="Anterior (←)"
          >
            ← Anterior
          </button>
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i + 1) % slides.length)}
            className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/18 text-white font-medium transition cursor-pointer"
            title="Siguiente (→ o Espacio)"
          >
            Siguiente →
          </button>

          <span className="h-3.5 w-px bg-white/15 mx-0.5" />

          {versusCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setOnlyVersus((v) => !v);
                setSlideIdx(0);
              }}
              className={`px-2.5 py-1 rounded-full transition cursor-pointer flex items-center gap-1.5 ${
                onlyVersus ? 'bg-[#2A1517] text-[#FCA5A5] border border-[#F87171]/35' : 'text-[#C4C7CE] hover:text-white'
              }`}
              title="Mostrar solo enfrentamientos Cara a Cara (DESMONTA_A)"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${onlyVersus ? 'bg-[#F87171]' : 'bg-white/30'}`} />
              <span>Cara a Cara ({versusCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setScrim((prev) => (prev === 'cine' ? 'sutil' : prev === 'sutil' ? 'off' : 'cine'))}
            className="px-2.5 py-1 rounded-full text-[#C4C7CE] hover:text-white transition cursor-pointer"
            title="Alternar oscurecimiento de fondo / Scrim (tecla S)"
          >
            Scrim: <strong className="text-white font-normal capitalize">{scrim}</strong>
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// PANTALLA ESPEJO LIMPIA (?present=mirror) — ZERO CONTROLES, 100 % PROYECCIÓN
// ---------------------------------------------------------------------------
export const BentoMirrorStage: React.FC = () => {
  const [payload, setPayload] = useState<StageBroadcastPayload | null>(null);

  useEffect(() => {
    // 1. Leer estado persistido de inmediato (por si la presentación ya estaba abierta antes)
    try {
      const saved = localStorage.getItem(TGP_STAGE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as StageBroadcastPayload;
        if (parsed?.type === 'SLIDE_UPDATE' && parsed.slide) {
          setPayload(parsed);
        }
      }
    } catch {}

    // 2. Escuchar eventos storage entre pestañas del mismo origen como respaldo
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== TGP_STAGE_STORAGE_KEY) return;
      if (!ev.newValue) {
        setPayload(null);
        return;
      }
      try {
        const parsed = JSON.parse(ev.newValue) as StageBroadcastPayload;
        if (parsed?.type === 'SLIDE_UPDATE' && parsed.slide) {
          setPayload(parsed);
        }
      } catch {}
    };
    window.addEventListener('storage', onStorage);

    // 3. BroadcastChannel + pedir sincronización inmediata al montarse
    let ch: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(TGP_STAGE_CHANNEL);
      ch.onmessage = (ev: MessageEvent<StageBroadcastPayload>) => {
        if (ev.data?.type === 'SLIDE_UPDATE') {
          setPayload(ev.data);
        } else if (ev.data?.type === 'STAGE_CLOSE') {
          setPayload(null);
        }
      };
      try {
        ch.postMessage({ type: 'REQUEST_SYNC' } satisfies StageBroadcastPayload);
      } catch {}
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      ch?.close();
    };
  }, []);

  return (
    <div
      className="w-screen h-screen bg-[#07080B] text-white flex flex-col items-center justify-center p-8 overflow-hidden select-none"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% 35%, rgba(30,40,60,0.22) 0%, rgba(7,8,11,0.96) 75%)'
      }}
    >
      {payload?.slide ? (
        <div className="w-full flex flex-col items-center justify-center gap-6">
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#8E918F]">
            {payload.hubTitle || 'The Great Puzzle Project'} · {(payload.slideIndex || 0) + 1} /{' '}
            {payload.totalSlides || 1}
          </div>
          <StageSlideCards slide={payload.slide} isMirror />
        </div>
      ) : (
        <div className="text-center space-y-3 max-w-md">
          <div className="w-2.5 h-2.5 rounded-full bg-[#A8C7FA] mx-auto animate-pulse" />
          <h1 className="text-xl font-light text-[#E3E3E3]">Segunda Pantalla TGP lista</h1>
          <p className="text-xs font-light text-[#8E918F] leading-relaxed">
            Mové las diapositivas desde la ventana principal del Grafo en modo Presentación. Esta pantalla se sincroniza en tiempo real sin controles ni barras.
          </p>
        </div>
      )}
    </div>
  );
};
