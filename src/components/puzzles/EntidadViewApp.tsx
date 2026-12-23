import React, { useEffect, useRef, useState } from 'react';
import { EditorialBioPlate } from './EditorialBioPlate';
import { getAtlasHomeHref, shouldShowAtlasReturn } from '../../lib/atlasNavigation';

interface EntidadConnection {
  id: string;
  direction: 'outgoing' | 'incoming';
  layer: string;
  conector_maestro: string;
  sub_arista?: string;
  verbo_llano: string;
  relation_label: string;
  matiz_tecnico?: string | null;
  nivel_certeza: string;
  anio_inicio?: string | null;
  anio_fin?: string | null;
  fuente?: string | null;
  nota_breve?: string | null;
  other: {
    id: string;
    slug: string;
    label: string;
    subtipo_entidad?: string | null;
    r2_thumb_key?: string | null;
    primary_image_url?: string | null;
    resolved_image_url?: string | null;
  };
}

interface EntidadPayload {
  ok: boolean;
  entidad?: {
    id: string;
    slug: string;
    label: string;
    type: string;
    subtipo_entidad?: string | null;
    wikidata_qid?: string | null;
    r2_thumb_key?: string | null;
    primary_image_url?: string | null;
    resolved_image_url?: string | null;
    img_autor?: string | null;
    img_licencia?: string | null;
    summary?: string | null;
    enriched_data?: {
      entity_type?: string;
      datos_duros?: Record<string, string | string[]>;
      extracto_wiki_es?: string;
      enlaces_externos?: Array<{ id: string; label: string; url: string }>;
    } | null;
    enriched_at?: string | null;
    epoch?: string | null;
    year_start?: number | null;
    year_end?: number | null;
    region?: string | null;
    city_name?: string | null;
  };
  puzzles?: string[];
  connections?: EntidadConnection[];
  error?: string;
}

function getSlugFromUrl(): string {
  if (typeof window === 'undefined') return 'astor-piazzolla';
  const qs = new URLSearchParams(window.location.search).get('slug');
  if (qs) return qs.toLowerCase();
  const match = window.location.pathname.match(/^\/entidad\/([a-z0-9-]+)/i);
  return match?.[1]?.toLowerCase() || 'astor-piazzolla';
}

function resolveConnectionThumb(other: EntidadConnection['other']): string {
  if (other.resolved_image_url) return other.resolved_image_url;
  if (other.r2_thumb_key) {
    return `https://storage.thegreatpuzzleproject.com/${other.r2_thumb_key.replace(/^\/+/, '')}`;
  }
  return other.primary_image_url || '';
}

interface RelationCoverflowStageProps {
  outgoing: EntidadConnection[];
  incoming: EntidadConnection[];
  onNavigate: (slug: string) => void;
}

const RelationCoverflowStage: React.FC<RelationCoverflowStageProps> = ({
  outgoing,
  incoming,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<'all' | 'outgoing' | 'incoming'>('all');
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isFading, setIsFading] = useState(false);
  const fadeTimerRef = useRef<number | null>(null);

  const allItems = [...outgoing, ...incoming];
  const items =
    filter === 'outgoing' ? outgoing : filter === 'incoming' ? incoming : allItems;

  useEffect(() => {
    setActiveIdx(0);
  }, [filter, outgoing.length, incoming.length]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
  }, []);

  const stepCarousel = (dir: -1 | 1, targetIdx?: number) => {
    if (items.length <= 1) return;
    setIsFading(true);
    if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);

    fadeTimerRef.current = window.setTimeout(() => {
      setActiveIdx((prev) => {
        if (typeof targetIdx === 'number') return targetIdx;
        return (prev + dir + items.length) % items.length;
      });
      window.setTimeout(() => setIsFading(false), 220);
    }, 160);
  };

  useEffect(() => {
    if (items.length <= 1 || isPaused) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const id = window.setInterval(() => {
      stepCarousel(1);
    }, 5200);

    return () => window.clearInterval(id);
  }, [items.length, isPaused]);

  const getCircularOffset = (index: number) => {
    const n = items.length;
    if (n === 0) return 0;
    let diff = index - activeIdx;
    if (diff > n / 2) diff -= n;
    if (diff < -n / 2) diff += n;
    return diff;
  };

  const formattedIndex = String(items.length > 0 ? activeIdx + 1 : 0).padStart(2, '0');
  const formattedTotal = String(items.length).padStart(2, '0');

  return (
    <section
      className="relative border-t border-white/10 pt-10 pb-4"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
    >
      {/* Cabecera estilo Hemeroteca: Explorador de Vínculos + Filtros + 01 / 04 */}
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <div className="font-inter text-[10px] font-semibold uppercase tracking-[0.26em] text-white/60">
            Recorrido de Conexiones
          </div>
          <h2 className="font-gloock text-2xl sm:text-4xl uppercase tracking-[0.04em] bg-gradient-to-b from-white via-[#d4dbe6] to-[#7f8c9d] bg-clip-text text-transparent">
            Explorador de Vínculos
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-full border border-white/10 bg-[#141519] p-1 font-inter text-[11px]">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-full px-3 py-1 transition cursor-pointer ${
                filter === 'all'
                  ? 'bg-white/12 text-white font-medium'
                  : 'text-white/50 hover:text-white/80'
              }`}
            >
              Todas ({allItems.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('outgoing')}
              className={`rounded-full px-3 py-1 transition cursor-pointer ${
                filter === 'outgoing'
                  ? 'bg-[#d4af37]/20 text-[#f5d061] font-medium'
                  : 'text-white/50 hover:text-white/80'
              }`}
            >
              Salientes ({outgoing.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('incoming')}
              className={`rounded-full px-3 py-1 transition cursor-pointer ${
                filter === 'incoming'
                  ? 'bg-sky-400/20 text-sky-300 font-medium'
                  : 'text-white/50 hover:text-white/80'
              }`}
            >
              Entrantes ({incoming.length})
            </button>
          </div>

          <span className="font-inter text-xs tracking-widest text-white/55">
            <strong className="text-white">{formattedIndex}</strong> / {formattedTotal}
          </span>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="py-10 text-center font-inter text-xs text-zinc-500">
          Sin vínculos registrados en esta vista.
        </p>
      ) : (
        <>
          {/* Escenario Coverflow 3-Cards con flechas laterales ‹ › (fade-out soft en reposo, hover las trae) */}
          <div className="group/stage relative flex min-h-[430px] sm:min-h-[480px] items-center justify-center overflow-hidden px-4 sm:px-14">
            {items.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => stepCarousel(-1)}
                  aria-label="Vínculo anterior"
                  className="absolute left-1 sm:left-3 top-1/2 z-30 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#121318]/90 text-xl text-white/80 shadow-xl backdrop-blur-md opacity-40 transition-[opacity,border-color,background-color,color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/stage:opacity-85 hover:!opacity-100 hover:border-[#d4af37]/60 hover:bg-[#1c1e26] hover:text-white focus-visible:opacity-100 cursor-pointer"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => stepCarousel(1)}
                  aria-label="Vínculo siguiente"
                  className="absolute right-1 sm:right-3 top-1/2 z-30 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#121318]/90 text-xl text-white/80 shadow-xl backdrop-blur-md opacity-40 transition-[opacity,border-color,background-color,color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/stage:opacity-85 hover:!opacity-100 hover:border-[#d4af37]/60 hover:bg-[#1c1e26] hover:text-white focus-visible:opacity-100 cursor-pointer"
                >
                  ›
                </button>
              </>
            )}

            <div
              className={`relative flex h-[410px] sm:h-[460px] w-full items-center justify-center transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isFading ? 'opacity-60' : 'opacity-100'
              }`}
            >
              {items.map((c, idx) => {
                const offset = getCircularOffset(idx);
                const absOffset = Math.abs(offset);
                if (items.length > 3 && absOffset > 1) return null;

                const isCenter = offset === 0;
                const isOutgoing = c.direction === 'outgoing';
                const thumbUrl = resolveConnectionThumb(c.other);

                // Posicionamiento Coverflow separado (sin encimar cards, estilo Hemeroteca)
                const translateX =
                  offset === 0 ? '0%' : offset < 0 ? 'calc(-100% - 18px)' : 'calc(100% + 18px)';
                const scaleClass = isCenter
                  ? 'scale-100 z-20 opacity-100'
                  : 'scale-[0.88] z-10 opacity-50 hover:opacity-80';

                return (
                  <div
                    key={c.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (isCenter) {
                        onNavigate(c.other.slug);
                      } else {
                        stepCarousel(offset < 0 ? -1 : 1, idx);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (isCenter) onNavigate(c.other.slug);
                        else stepCarousel(offset < 0 ? -1 : 1, idx);
                      }
                    }}
                    style={{
                      transform: `translateX(${translateX})`,
                    }}
                    className={`group absolute w-[260px] sm:w-[310px] md:w-[345px] h-[380px] sm:h-[430px] overflow-hidden rounded-[26px] border bg-[#14151a] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]/60 ${scaleClass} ${
                      isCenter
                        ? 'border-white/22 shadow-[0_32px_85px_rgba(0,0,0,0.88)]'
                        : 'border-white/10 shadow-[0_18px_45px_rgba(0,0,0,0.65)]'
                    }`}
                  >
                    {/* Imagen protagonista 100% limpia (cero badges encima) + vignette cinemática */}
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={c.other.label}
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover object-[50%_22%] grayscale-[15%] contrast-[1.07] brightness-[0.94] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#20222b] to-[#111216] font-gloock text-6xl text-white/10">
                        {c.other.label.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    {/* Vignette artsy + degradado inferior Hemeroteca */}
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(ellipse at 50% 36%, transparent 32%, rgba(12,13,17,0.45) 75%, rgba(12,13,17,0.88) 100%)',
                      }}
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(to top, rgba(12,13,17,0.97) 0%, rgba(12,13,17,0.82) 34%, rgba(12,13,17,0.18) 65%, transparent 100%)',
                      }}
                    />

                    {/* Contenido centrado en la base sobre el degradado oscuro */}
                    <div className="relative z-10 flex h-full flex-col items-center justify-end px-6 pb-7 pt-10 text-center">
                      <div className="mb-1.5 flex flex-wrap items-center justify-center gap-2 font-inter text-[10px] font-medium uppercase tracking-[0.18em] text-white/60">
                        <span className={isOutgoing ? 'text-[#f5d061]' : 'text-sky-300'}>
                          {isOutgoing ? '→' : '←'} {c.verbo_llano}
                        </span>
                        {c.anio_inicio && (
                          <>
                            <span className="text-white/25">·</span>
                            <span>{c.anio_inicio}</span>
                          </>
                        )}
                      </div>

                      <h3 className="font-gloock text-2xl sm:text-[28px] leading-tight text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.8)]">
                        {c.other.label}
                      </h3>

                      <p className="mt-2 font-google-sans text-xs leading-relaxed text-white/70 line-clamp-2 max-w-[320px]">
                        {c.relation_label}
                      </p>

                      <span className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2 font-inter text-[10px] font-medium uppercase tracking-[0.18em] text-white/85 backdrop-blur-md transition group-hover:border-[#d4af37]/50 group-hover:bg-white/[0.12] group-hover:text-white">
                        <span>≡ Explorar ficha</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Indicador de dots inferior estilo Hemeroteca */}
          {items.length > 1 && (
            <div className="mt-4 flex items-center justify-center gap-2">
              {items.map((c, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => stepCarousel(idx > activeIdx ? 1 : -1, idx)}
                    aria-label={`Ir a ${c.other.label}`}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      isActive
                        ? 'w-7 bg-[#d4af37]'
                        : 'w-1.5 bg-white/25 hover:bg-white/50'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
};

export const EntidadViewApp: React.FC = () => {
  const [slug, setSlug] = useState<string>(() => getSlugFromUrl());
  const [data, setData] = useState<EntidadPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const atlasHomeHref = getAtlasHomeHref();
  const showAtlasReturn = shouldShowAtlasReturn();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/v1/entidad/${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((res: EntidadPayload) => {
        if (!active) return;
        if (!res.ok || !res.entidad) {
          setError(res.error || 'Entidad no encontrada.');
          setData(null);
        } else {
          setData(res);
          document.title = `${res.entidad.label} · Atlas TGP`;
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Error consultando la ficha.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  // Sincronización con botones Atrás / Adelante del navegador (popstate)
  useEffect(() => {
    const onPopState = () => {
      setSlug(getSlugFromUrl());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateEntity = (nextSlug: string) => {
    if (nextSlug === slug) return;
    setSlug(nextSlug);
    window.history.pushState({ slug: nextSlug }, '', `/entidad/${nextSlug}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoBack = (fallbackPuzzle?: string) => {
    if (typeof window !== 'undefined' && window.history.length > 1 && document.referrer.startsWith(window.location.origin)) {
      window.history.back();
    } else {
      window.location.href = fallbackPuzzle ? `/puzzles/${fallbackPuzzle}` : '/puzzles/tango';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b0c10] px-4 py-16 text-center text-sm text-zinc-400">
        Cargando ficha canónica...
      </div>
    );
  }

  if (error || !data?.entidad) {
    return (
      <div className="min-h-screen bg-[#0b0c10] px-4 py-16 text-[#ece8df]">
        <div className="mx-auto max-w-2xl rounded-xl border border-red-500/30 bg-red-950/20 p-6 space-y-3">
          <div className="text-sm text-red-200">{error || 'Entidad no encontrada'}</div>
          <a href="/puzzles/tango" className="inline-block text-xs text-[#d4af37] hover:underline">
            ← Volver al Puzzle Tango
          </a>
        </div>
      </div>
    );
  }

  const { entidad, puzzles = [], connections = [] } = data;
  const outgoing = connections.filter((c) => c.direction === 'outgoing');
  const incoming = connections.filter((c) => c.direction === 'incoming');

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#ece8df] px-4 py-10 md:px-8">
      <div className="mx-auto max-w-6xl space-y-10">
        <nav className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 font-['Plus_Jakarta_Sans',sans-serif] text-[11px] uppercase tracking-[0.18em] text-zinc-400">
            {showAtlasReturn && (
              <a
                href={atlasHomeHref}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#16171A] hover:bg-[#1E2024] hover:border-[#D4A359]/45 px-3 py-1 text-[11px] normal-case tracking-normal font-medium text-[#ECE8DF] hover:text-[#E0B066] transition-colors no-underline"
              >
                <span aria-hidden="true">←</span>
                <span>Volver al Atlas</span>
              </a>
            )}
            <a href={atlasHomeHref} className="text-[#D4A359] transition-opacity duration-300 opacity-85 hover:opacity-100 hover:underline no-underline font-semibold">Atlas TGP</a>
            <span>/</span>
            {puzzles[0] && (
              <>
                <a href={`/puzzles/${puzzles[0]}`} className="text-[#D4A359] transition-opacity duration-300 opacity-80 hover:opacity-100 hover:underline capitalize no-underline">
                  Puzzle {puzzles[0]}
                </a>
                <span>/</span>
              </>
            )}
            <span className="text-zinc-300">{entidad.label}</span>
          </div>

          <button
            type="button"
            onClick={() => handleGoBack(puzzles[0])}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 font-inter text-[11px] text-white/75 opacity-65 transition-[opacity,border-color,color,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-100 hover:border-[#D4A359]/50 hover:bg-white/[0.08] hover:text-white focus-visible:opacity-100 cursor-pointer"
          >
            <span>←</span>
            <span>Atrás</span>
          </button>
        </nav>

        <EditorialBioPlate entidad={entidad} puzzles={puzzles} />

        <RelationCoverflowStage
          outgoing={outgoing}
          incoming={incoming}
          onNavigate={navigateEntity}
        />
      </div>
    </div>
  );
};
