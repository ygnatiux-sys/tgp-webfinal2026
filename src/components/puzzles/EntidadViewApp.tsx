import React, { useEffect, useRef, useState } from 'react';
import { EditorialBioPlate } from './EditorialBioPlate';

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

interface RelationChevronStripProps {
  title: string;
  subtitle: string;
  accent: 'gold' | 'sky';
  items: EntidadConnection[];
  emptyText: string;
  onNavigate: (slug: string) => void;
}

const RelationChevronStrip: React.FC<RelationChevronStripProps> = ({
  title,
  subtitle,
  accent,
  items,
  emptyText,
  onNavigate,
}) => {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isFading, setIsFading] = useState(false);
  const isGold = accent === 'gold';

  const scrollStrip = (dir: -1 | 1) => {
    const el = stripRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (maxScroll <= 4) return;

    setIsFading(true);
    if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);

    fadeTimerRef.current = window.setTimeout(() => {
      if (dir === 1 && el.scrollLeft >= maxScroll - 12) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else if (dir === -1 && el.scrollLeft <= 12) {
        el.scrollTo({ left: maxScroll, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: dir * 320, behavior: 'smooth' });
      }
      window.setTimeout(() => setIsFading(false), 240);
    }, 180);
  };

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (items.length <= 1 || isPaused) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const intervalId = window.setInterval(() => {
      scrollStrip(1);
    }, 5200);

    return () => window.clearInterval(intervalId);
  }, [items.length, isPaused]);

  return (
    <section
      className="space-y-4 border-t border-white/10 pt-8"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h2
            className={`font-google-sans text-xs sm:text-sm font-semibold uppercase tracking-[0.18em] ${
              isGold ? 'text-[#d4af37]' : 'text-sky-400'
            }`}
          >
            {title} ({items.length})
          </h2>
          <p className="font-inter text-xs text-white/45">{subtitle}</p>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => scrollStrip(-1)}
              aria-label={`Anterior en ${title}`}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#18181c] text-base text-white/80 transition hover:border-[#d4af37]/55 hover:bg-[#222228] hover:text-white cursor-pointer"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => scrollStrip(1)}
              aria-label={`Siguiente en ${title}`}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#18181c] text-base text-white/80 transition hover:border-[#d4af37]/55 hover:bg-[#222228] hover:text-white cursor-pointer"
            >
              ›
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="font-inter text-xs text-zinc-500">{emptyText}</p>
      ) : (
        <div className="relative">
          <div
            ref={stripRef}
            className={`flex gap-5 overflow-x-auto px-1 py-2 -mx-1 snap-x snap-mandatory scroll-smooth transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isFading ? 'opacity-65 scale-[0.992]' : 'opacity-100 scale-100'
            }`}
            style={{ scrollbarWidth: 'thin' }}
          >
          {items.map((c) => {
            const thumbUrl = resolveConnectionThumb(c.other);
            const arrow = c.direction === 'outgoing' ? '→' : '←';
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onNavigate(c.other.slug)}
                className={`group relative isolate snap-start shrink-0 w-[285px] sm:w-[310px] text-left rounded-[22px] overflow-hidden border bg-[#18181c] flex flex-col transition-[background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                  isGold
                    ? 'border-white/10 hover:border-[#d4af37]/50 hover:bg-[#1d1d23] hover:shadow-[0_12px_32px_rgba(0,0,0,0.55)] focus-visible:ring-[#d4af37]/60'
                    : 'border-white/10 hover:border-sky-400/50 hover:bg-[#1d1d23] hover:shadow-[0_12px_32px_rgba(0,0,0,0.55)] focus-visible:ring-sky-400/60'
                }`}
              >
                {/* Miniatura 100% limpia y protagonista (cero badges encima) + vignette artsy */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#101014] border-b border-white/8">
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={c.other.label}
                      loading="lazy"
                      className="h-full w-full object-cover object-[50%_22%] grayscale-[15%] contrast-[1.07] brightness-[0.96] will-change-transform transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1f2028] to-[#121216] font-gloock text-3xl text-white/15">
                      {c.other.label.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  {/* Vignette artsy radial + fade inferior sin obstruir el rostro */}
                  <div
                    className="pointer-events-none absolute inset-0 transition-opacity duration-500 group-hover:opacity-80"
                    style={{
                      background:
                        'radial-gradient(ellipse at 50% 40%, transparent 44%, rgba(14,14,18,0.42) 78%, rgba(14,14,18,0.84) 100%)',
                    }}
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#18181c] via-[#18181c]/45 to-transparent" />
                </div>

                {/* Cuerpo editorial con Progressive Reveal quirúrgico */}
                <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                  <div className="space-y-2.5">
                    {/* Fila de metadata fuera de la imagen: Badge + Año + Subtipo */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-inter text-[10px] font-medium uppercase tracking-wider border ${
                          isGold
                            ? 'bg-[#d4af37]/12 text-[#f5d061] border-[#d4af37]/30'
                            : 'bg-sky-400/12 text-sky-300 border-sky-400/30'
                        }`}
                      >
                        {c.verbo_llano}
                      </span>

                      <div className="flex items-center gap-2 font-inter text-[10px] text-white/45">
                        {c.other.subtipo_entidad && (
                          <span className="uppercase tracking-[0.14em]">
                            {arrow} {c.other.subtipo_entidad}
                          </span>
                        )}
                        {c.anio_inicio && (
                          <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-white/70 border border-white/10">
                            {c.anio_inicio}
                          </span>
                        )}
                      </div>
                    </div>

                    <h3
                      className={`font-gloock text-xl leading-snug text-white transition-colors duration-300 ${
                        isGold ? 'group-hover:text-[#f5d061]' : 'group-hover:text-sky-300'
                      }`}
                    >
                      {c.other.label}
                    </h3>

                    <p className="font-google-sans text-xs leading-relaxed text-white/65 line-clamp-2 transition-colors duration-300 group-hover:text-white/85">
                      {c.relation_label}
                    </p>
                  </div>

                  {/* Progressive Reveal quirúrgico en pie de card: fuente + chevron */}
                  <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-3 font-inter text-[11px] opacity-75 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                    <span className="truncate text-white/50 transition-colors duration-300 group-hover:text-white/75">
                      {c.fuente || 'Explorar ficha'}
                    </span>
                    <span
                      className={`shrink-0 text-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1 ${
                        isGold ? 'text-[#d4af37]' : 'text-sky-400'
                      }`}
                    >
                      ›
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#0b0c10] to-transparent" />
        </div>
      )}
    </section>
  );
};

export const EntidadViewApp: React.FC = () => {
  const [slug, setSlug] = useState<string>(() => getSlugFromUrl());
  const [data, setData] = useState<EntidadPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const navigateEntity = (nextSlug: string) => {
    setSlug(nextSlug);
    window.history.pushState({}, '', `/entidad/${nextSlug}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
        <nav className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-zinc-400">
          <a href="/atlas/" className="text-[#d4af37] hover:underline">Atlas TGP</a>
          <span>/</span>
          {puzzles[0] && (
            <>
              <a href={`/puzzles/${puzzles[0]}`} className="text-[#d4af37] hover:underline capitalize">
                Puzzle {puzzles[0]}
              </a>
              <span>/</span>
            </>
          )}
          <span className="text-zinc-300">{entidad.label}</span>
        </nav>

        <EditorialBioPlate entidad={entidad} puzzles={puzzles} />

        <div className="space-y-8">
          <RelationChevronStrip
            title="Relaciones salientes"
            subtitle="Vínculos proyectados desde esta entidad hacia nodos del Atlas"
            accent="gold"
            items={outgoing}
            emptyText="Sin relaciones salientes aprobadas."
            onNavigate={navigateEntity}
          />
          <RelationChevronStrip
            title="Relaciones entrantes"
            subtitle="Influencias, derivaciones y antecedentes que convergen en esta ficha"
            accent="sky"
            items={incoming}
            emptyText="Sin relaciones entrantes aprobadas."
            onNavigate={navigateEntity}
          />
        </div>
      </div>
    </div>
  );
};
