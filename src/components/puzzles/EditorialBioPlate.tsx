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
  const [orientation, setOrientation] = useState<'portrait' | 'landscape' | 'square'>('portrait');

  // Reset image & reveal states when navigating between entities
  useEffect(() => {
    setUseCutout(true);
    setImageReady(false);
    setDossierOpen(defaultExpanded);
    setOrientation('portrait');
  }, [entidad.slug, defaultExpanded]);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) {
      const ratio = naturalWidth / naturalHeight;
      if (ratio >= 1.15) {
        setOrientation('landscape');
      } else if (ratio <= 0.88) {
        setOrientation('portrait');
      } else {
        setOrientation('square');
      }
    }
    setImageReady(true);
  };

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

  const gridLayoutClass =
    orientation === 'portrait'
      ? 'lg:grid-cols-[minmax(0,3fr)_minmax(300px,1fr)]'
      : orientation === 'landscape'
      ? 'lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)]'
      : 'lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,1fr)]';

  const frameAspectClass =
    orientation === 'landscape'
      ? 'aspect-[16/10] w-full max-w-[780px]'
      : orientation === 'portrait'
      ? 'aspect-[3/4] w-full max-w-[520px] lg:max-w-[560px]'
      : 'aspect-square w-full max-w-[480px]';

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
            'radial-gradient(circle at 28% 46%, rgba(255,255,255,0.065) 0%, rgba(139,180,224,0.045) 32%, transparent 66%)',
        }}
      />

      <div className={`relative z-10 grid grid-cols-1 ${gridLayoutClass}`}>
        {/* IMAX ADAPTIVE MEDIA STAGE: Centered on all viewports + Artsy B&W Cinematic Vignette */}
        <div className="relative flex min-h-[360px] sm:min-h-[460px] lg:min-h-[580px] items-center justify-center overflow-hidden border-b border-white/8 lg:border-b-0 lg:border-r bg-gradient-to-b from-[#1d1d24]/65 via-[#16161b] to-[#111115] p-6 sm:p-10 lg:p-12">
          {/* Ambient studio halo behind subject */}
          <div
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto h-72 w-72 rounded-full blur-3xl opacity-65"
            style={{
              background:
                'radial-gradient(circle, rgba(255,255,255,0.11) 0%, rgba(139,180,224,0.07) 45%, transparent 75%)',
            }}
          />

          {activeImageSrc ? (
            <div
              className={`bio-stage-subject relative z-10 flex items-center justify-center overflow-hidden rounded-[24px] sm:rounded-[28px] bg-[#121216] ring-1 ring-inset ring-white/10 shadow-[0_28px_70px_rgba(0,0,0,0.82)] ${frameAspectClass}`}
            >
              <img
                src={activeImageSrc}
                alt={entidad.label}
                onLoad={handleImageLoad}
                onError={() => {
                  if (useCutout) setUseCutout(false);
                }}
                className={`h-full w-full ${
                  useCutout ? 'object-contain object-center' : 'object-cover object-center'
                } grayscale contrast-[1.07] brightness-[0.97] transition-transform duration-700 group-hover/bio:scale-[1.025] ${
                  imageReady ? 'opacity-100' : 'opacity-95'
                }`}
              />

              {/* Artsy Cinematic B&W Vignette (radial + letterbox obsidian fade) */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 44%, transparent 36%, rgba(12,12,16,0.44) 72%, rgba(12,12,16,0.88) 100%)',
                }}
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to bottom, rgba(16,16,20,0.42) 0%, transparent 18%, transparent 74%, rgba(14,14,18,0.84) 100%)',
                }}
              />
              {/* Subtle silver-halide / warm rim accent */}
              <div
                className="pointer-events-none absolute inset-0 rounded-[24px] sm:rounded-[28px]"
                style={{
                  boxShadow: 'inset 0 0 42px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.12)',
                }}
              />
            </div>
          ) : (
            <div className="bio-stage-subject flex h-full w-full items-center justify-center text-center font-gloock text-6xl text-white/10">
              {entidad.label.slice(0, 2).toUpperCase()}
            </div>
          )}

          {/* Subtle archival image credit (Inter metadata) */}
          {(entidad.img_autor || entidad.img_licencia) && (
            <div className="absolute bottom-3 left-6 right-6 z-20 flex items-center justify-between text-[11px] font-inter tracking-wide text-white/40 transition-opacity duration-300 group-hover/bio:text-white/65">
              <span className="truncate">
                {[entidad.img_autor, entidad.img_licencia].filter(Boolean).join(' · ')}
              </span>
            </div>
          )}
        </div>

        {/* DATA SIDE PANEL: 25% on Vertical IMAX Portrait / Side Panel on 16:10 Landscape */}
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:p-9">
          <div className="space-y-6">
            {/* ACT 1: Kicker Telemetry + Wikidata QID (Inter metadata) */}
            <div className="bio-reveal-act1 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-[11px] font-inter font-medium uppercase tracking-[0.16em] text-[#8bb4e0]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#8bb4e0]" />
                <span>{kickerParts.join(' · ')}</span>
              </div>

              {entidad.wikidata_qid && (
                <a
                  href={`https://www.wikidata.org/wiki/${entidad.wikidata_qid}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#8bb4e0]/30 bg-[#8bb4e0]/10 px-3 py-1 font-inter text-[11px] tracking-wide text-[#8bb4e0] transition hover:border-[#52aaff]/60 hover:text-white"
                >
                  <span>WIKIDATA {entidad.wikidata_qid}</span>
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>

            {/* ACT 1: H1 Gloock + Subtitle Plus Jakarta Sans */}
            <div className="bio-reveal-act1 space-y-3">
              <h1 className="font-gloock text-3xl sm:text-4xl xl:text-[48px] leading-[1.05] tracking-tight text-white">
                {entidad.label}
              </h1>

              {entidad.summary && (
                <p className="font-google-sans text-sm sm:text-base font-normal leading-relaxed text-white/75">
                  {entidad.summary}
                </p>
              )}
            </div>

            {/* ACT 2: Core Telemetry Grid (Inter metadata) */}
            <div className="bio-reveal-act2 grid grid-cols-2 gap-4 border-y border-white/10 py-5">
              {entidad.epoch && (
                <div className="space-y-1">
                  <div className="font-inter text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
                    Época
                  </div>
                  <div className="font-inter text-xs sm:text-sm text-white/90">
                    {entidad.epoch}
                  </div>
                </div>
              )}

              {chronology && (
                <div className="space-y-1">
                  <div className="font-inter text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
                    Cronología
                  </div>
                  <div className="font-inter text-xs sm:text-sm text-white/90">{chronology}</div>
                </div>
              )}

              {territory && (
                <div className="col-span-2 space-y-1">
                  <div className="font-inter text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
                    Territorio
                  </div>
                  <div className="font-inter text-xs sm:text-sm text-white/90">{territory}</div>
                </div>
              )}
            </div>

            {/* ACT 2: Puzzle Membership Pills */}
            {puzzles.length > 0 && (
              <div className="bio-reveal-act2 flex flex-wrap items-center gap-2">
                <span className="font-inter text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40 mr-1">
                  Puzzles:
                </span>
                {puzzles.map((p) => (
                  <a
                    key={p}
                    href={`/puzzles/${p}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#8bb4e0]/25 bg-[#8bb4e0]/10 px-3 py-1 font-inter text-xs text-[#8bb4e0] capitalize transition hover:border-[#52aaff]/50 hover:bg-[#8bb4e0]/18 hover:text-white"
                  >
                    <span className="h-1 w-1 rounded-full bg-[#8bb4e0]" />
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
                className="group/btn inline-flex items-center gap-2 text-xs font-inter font-medium uppercase tracking-[0.14em] text-[#2997ff] transition-colors hover:text-[#52aaff] cursor-pointer"
              >
                <span>
                  {dossierOpen
                    ? 'Contraer expediente biográfico'
                    : 'Desplegar expediente biográfico'}
                </span>
                <span className="text-[11px] text-white/40">
                  ({datosDurosEntries.length + enlacesExternos.length})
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
                    <p className="bio-dossier-item font-google-sans text-xs sm:text-sm leading-relaxed text-white/70 border-l-2 border-[#8bb4e0]/50 pl-4">
                      {extractoWiki}
                    </p>
                  )}

                  {datosDurosEntries.length > 0 && (
                    <div className="bio-dossier-item grid grid-cols-1 gap-3 rounded-2xl border border-white/8 bg-[#121216]/80 p-4">
                      {datosDurosEntries.map(([k, v]) => (
                        <div key={k} className="space-y-0.5 text-xs font-inter">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/40">
                            {k.replace(/_/g, ' ')}
                          </div>
                          <div className="text-white/85">
                            {Array.isArray(v) ? v.join(', ') : v}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {enlacesExternos.length > 0 && (
                    <div className="bio-dossier-item space-y-2">
                      <div className="font-inter text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
                        Archivos y referencias externas
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {enlacesExternos.map((link) => (
                          <a
                            key={link.id}
                            href={link.url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-inter text-xs text-[#8bb4e0] transition hover:border-[#52aaff]/50 hover:text-white"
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
