import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

export interface EditorialBioEntity {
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
  epoch?: string | null;
  year_start?: number | null;
  year_end?: number | null;
  region?: string | null;
  city_name?: string | null;
}

interface EditorialBioPlateProps {
  entidad: EditorialBioEntity;
  puzzles?: string[];
  cutoutBaseUrl?: string;
  defaultExpanded?: boolean;
}

const DEFAULT_CUTOUT_BASE = 'https://storage.thegreatpuzzleproject.com/entidades/cutouts';

export const EditorialBioPlate: React.FC<EditorialBioPlateProps> = ({
  entidad,
  puzzles = [],
  cutoutBaseUrl = DEFAULT_CUTOUT_BASE,
  defaultExpanded = false,
}) => {
  const plateRef = useRef<HTMLElement | null>(null);
  const dossierRef = useRef<HTMLDivElement | null>(null);

  const fallbackImg =
    entidad.resolved_image_url ||
    (entidad.r2_thumb_key
      ? `https://storage.thegreatpuzzleproject.com/${entidad.r2_thumb_key.replace(/^\/+/, '')}`
      : entidad.primary_image_url || '');

  const cutoutUrl = `${cutoutBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(entidad.slug)}.webp`;

  const [useCutout, setUseCutout] = useState(true);
  const [imageReady, setImageReady] = useState(false);
  const [dossierOpen, setDossierOpen] = useState(defaultExpanded);

  // Reset image & reveal states when navigating between entities
  useEffect(() => {
    setUseCutout(true);
    setImageReady(false);
    setDossierOpen(defaultExpanded);
  }, [entidad.slug, defaultExpanded]);

  // Act 1 & Act 2: Cinematic progressive reveal on mount / slug change
  useEffect(() => {
    const root = plateRef.current;
    if (!root) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

      tl.fromTo(
        '.bio-stage-subject',
        { opacity: 0, y: 24, scale: 1.04 },
        { opacity: 1, y: 0, scale: 1, duration: 0.9 }
      )
        .fromTo(
          '.bio-reveal-act1',
          { opacity: 0, y: 16 },
          { opacity: 1, y: 0, duration: 0.65, stagger: 0.08 },
          '-=0.65'
        )
        .fromTo(
          '.bio-reveal-act2',
          { opacity: 0, y: 12 },
          { opacity: 1, y: 0, duration: 0.55, stagger: 0.06 },
          '-=0.35'
        );
    }, root);

    return () => ctx.revert();
  }, [entidad.slug]);

  // Act 3: Progressive reveal for the deeper archival dossier
  useEffect(() => {
    const el = dossierRef.current;
    if (!el || !dossierOpen) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.bio-dossier-item',
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.45, stagger: 0.05, ease: 'power2.out' }
      );
    }, el);

    return () => ctx.revert();
  }, [dossierOpen]);

  const activeImageSrc = useCutout ? cutoutUrl : fallbackImg;
  const datosDurosEntries = entidad.enriched_data?.datos_duros
    ? Object.entries(entidad.enriched_data.datos_duros)
    : [];
  const enlacesExternos = entidad.enriched_data?.enlaces_externos || [];
  const extractoWiki =
    entidad.enriched_data?.extracto_wiki_es &&
    entidad.enriched_data.extracto_wiki_es.trim() !== (entidad.summary || '').trim()
      ? entidad.enriched_data.extracto_wiki_es.trim()
      : '';

  const hasDossierContent =
    datosDurosEntries.length > 0 || enlacesExternos.length > 0 || Boolean(extractoWiki);

  const chronology = entidad.year_start
    ? `${entidad.year_start}${entidad.year_end ? `–${entidad.year_end}` : ''}`
    : null;
  const territory = [entidad.city_name, entidad.region].filter(Boolean).join(', ') || null;
  const kickerParts = [
    entidad.subtipo_entidad || entidad.type,
    entidad.epoch,
    chronology,
  ].filter(Boolean);

  return (
    <header
      ref={plateRef}
      className="group/bio relative w-full overflow-hidden rounded-[32px] sm:rounded-[40px] border border-white/10 bg-[#18181c] text-[#f5f5f7] shadow-[0_36px_85px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.08)]"
    >
      {/* Subtle museum ambient rim glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 24% 44%, rgba(255,255,255,0.075) 0%, rgba(212,175,55,0.04) 30%, transparent 64%)',
        }}
      />

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT STAGE (~42%): Cutout WebP Portrait on Dark Museum Obsidian */}
        <div className="relative flex min-h-[340px] sm:min-h-[420px] lg:min-h-[520px] lg:col-span-5 items-end justify-center overflow-hidden border-b border-white/8 lg:border-b-0 lg:border-r bg-gradient-to-b from-[#1e1e24]/55 via-[#18181c] to-[#121216] px-6 pt-10">
          {/* Halo behind subject */}
          <div
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto h-64 w-64 rounded-full blur-3xl opacity-60"
            style={{
              background:
                'radial-gradient(circle, rgba(255,255,255,0.12) 0%, rgba(212,175,55,0.06) 45%, transparent 75%)',
            }}
          />

          {activeImageSrc ? (
            useCutout ? (
              /* CUTOUT WEBP MODE: Sharp alpha cutout anchored to bottom with soft obsidian melt */
              <div className="bio-stage-subject relative z-10 flex h-full w-full items-end justify-center">
                <img
                  src={activeImageSrc}
                  alt={entidad.label}
                  onLoad={() => setImageReady(true)}
                  onError={() => {
                    if (useCutout) setUseCutout(false);
                  }}
                  className={`max-h-[330px] sm:max-h-[410px] lg:max-h-[490px] w-auto max-w-[92%] object-contain object-bottom transition-transform duration-700 group-hover/bio:scale-[1.025] ${
                    imageReady ? 'opacity-100' : 'opacity-95'
                  }`}
                  style={{
                    filter: 'drop-shadow(0 24px 36px rgba(0, 0, 0, 0.78))',
                    WebkitMaskImage:
                      'linear-gradient(to top, transparent 0%, rgba(0,0,0,0.85) 14%, black 26%, black 100%)',
                    maskImage:
                      'linear-gradient(to top, transparent 0%, rgba(0,0,0,0.85) 14%, black 26%, black 100%)',
                  }}
                />
              </div>
            ) : (
              /* FALLBACK EDITORIAL MODE: Graceful framed portrait with radial vignette + bottom fade */
              <div className="bio-stage-subject relative z-10 flex h-full w-full items-end justify-center pb-0">
                <div className="relative h-[310px] sm:h-[380px] lg:h-[440px] w-full max-w-[340px] overflow-hidden rounded-t-[28px]">
                  <img
                    src={activeImageSrc}
                    alt={entidad.label}
                    onLoad={() => setImageReady(true)}
                    className="h-full w-full object-cover object-top transition-transform duration-700 group-hover/bio:scale-[1.03]"
                    style={{
                      WebkitMaskImage:
                        'linear-gradient(to top, transparent 0%, black 24%, black 100%)',
                      maskImage:
                        'linear-gradient(to top, transparent 0%, black 24%, black 100%)',
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(ellipse at 50% 35%, transparent 45%, rgba(24,24,28,0.75) 100%)',
                    }}
                  />
                </div>
              </div>
            )
          ) : (
            <div className="bio-stage-subject flex h-full w-full items-center justify-center pb-12 text-center font-gloock text-6xl text-white/10">
              {entidad.label.slice(0, 2).toUpperCase()}
            </div>
          )}

          {/* Subtle archival image credit */}
          {(entidad.img_autor || entidad.img_licencia) && (
            <div className="absolute bottom-3 left-5 right-5 z-20 flex items-center justify-between text-[10px] font-mono tracking-wider text-white/35 transition-opacity duration-300 group-hover/bio:text-white/60">
              <span className="truncate">
                {[entidad.img_autor, entidad.img_licencia].filter(Boolean).join(' · ')}
              </span>
            </div>
          )}
        </div>

        {/* RIGHT SIDE (~58%): Editorial Data Panel with Progressive Reveal */}
        <div className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-7 lg:p-12">
          <div className="space-y-6">
            {/* ACT 1: Kicker Telemetry + Wikidata QID */}
            <div className="bio-reveal-act1 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.22em] text-white/55">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <span>{kickerParts.join(' · ')}</span>
              </div>

              {entidad.wikidata_qid && (
                <a
                  href={`https://www.wikidata.org/wiki/${entidad.wikidata_qid}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[10px] tracking-wider text-white/55 transition hover:border-amber-400/40 hover:text-white"
                >
                  <span>WIKIDATA {entidad.wikidata_qid}</span>
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>

            {/* ACT 1: Monumental Gloock Display Heading */}
            <div className="bio-reveal-act1 space-y-3">
              <h1 className="font-gloock text-4xl sm:text-5xl lg:text-[56px] leading-[1.04] tracking-tight text-white">
                {entidad.label}
              </h1>

              {entidad.summary && (
                <p className="font-inter text-sm sm:text-base lg:text-[17px] font-light leading-relaxed text-white/70 max-w-2xl">
                  {entidad.summary}
                </p>
              )}
            </div>

            {/* ACT 2: Core Telemetry Grid */}
            <div className="bio-reveal-act2 grid grid-cols-2 sm:grid-cols-3 gap-4 border-y border-white/10 py-5">
              {entidad.epoch && (
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">
                    Época
                  </div>
                  <div className="font-inter text-xs sm:text-sm text-white/90">
                    {entidad.epoch}
                  </div>
                </div>
              )}

              {chronology && (
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">
                    Cronología
                  </div>
                  <div className="font-inter text-xs sm:text-sm text-white/90">{chronology}</div>
                </div>
              )}

              {territory && (
                <div className="col-span-2 sm:col-span-1 space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">
                    Territorio
                  </div>
                  <div className="font-inter text-xs sm:text-sm text-white/90">{territory}</div>
                </div>
              )}
            </div>

            {/* ACT 2: Puzzle Membership Pills */}
            {puzzles.length > 0 && (
              <div className="bio-reveal-act2 flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/40 mr-1">
                  Puzzles:
                </span>
                {puzzles.map((p) => (
                  <a
                    key={p}
                    href={`/puzzles/${p}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 font-inter text-xs text-white/80 capitalize transition hover:border-amber-400/50 hover:bg-white/[0.09] hover:text-white"
                  >
                    <span className="h-1 w-1 rounded-full bg-amber-400/80" />
                    {p.replace(/-/g, ' ')}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* ACT 3: Progressive Reveal Archival Dossier */}
          {hasDossierContent && (
            <div className="bio-reveal-act2 mt-8 pt-5 border-t border-white/8">
              <button
                type="button"
                onClick={() => setDossierOpen((prev) => !prev)}
                aria-expanded={dossierOpen}
                className="group/btn inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.18em] text-[#2997ff] transition-colors hover:text-[#52aaff] cursor-pointer"
              >
                <span>
                  {dossierOpen
                    ? 'Contraer expediente biográfico'
                    : 'Desplegar expediente biográfico'}
                </span>
                <span className="text-[10px] text-white/40">
                  ({datosDurosEntries.length + enlacesExternos.length} registros)
                </span>
                <svg
                  className={`h-3.5 w-3.5 transition-transform duration-300 ${
                    dossierOpen ? 'rotate-180' : 'group-hover/btn:translate-y-0.5'
                  }`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>

              {dossierOpen && (
                <div ref={dossierRef} className="mt-5 space-y-5">
                  {extractoWiki && (
                    <p className="bio-dossier-item font-inter text-xs sm:text-sm leading-relaxed text-white/65 border-l-2 border-amber-400/40 pl-4">
                      {extractoWiki}
                    </p>
                  )}

                  {datosDurosEntries.length > 0 && (
                    <div className="bio-dossier-item grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-white/8 bg-[#121216]/80 p-4 sm:p-5">
                      {datosDurosEntries.map(([k, v]) => (
                        <div key={k} className="space-y-0.5 text-xs">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-white/40">
                            {k.replace(/_/g, ' ')}
                          </div>
                          <div className="font-inter text-white/85">
                            {Array.isArray(v) ? v.join(', ') : v}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {enlacesExternos.length > 0 && (
                    <div className="bio-dossier-item space-y-2">
                      <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">
                        Archivos y referencias externas
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {enlacesExternos.map((link) => (
                          <a
                            key={link.id}
                            href={link.url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-inter text-xs text-white/75 transition hover:border-amber-400/50 hover:text-white"
                          >
                            {link.label} ↗
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
