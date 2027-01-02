import React, { useEffect, useRef, useState } from 'react';
import { buildGreenPublicUrl } from '../../lib/greenAtlasLensAdapter';
import type { GreenSheetNeighbor, GreenSheetPhoto } from './GreenEditorialSheetModal';

export interface MagazineEditionPhoto {
  r2_key: string;
  source_repo?: string;
  author?: string;
  license?: string;
  source_url?: string;
  width?: number | null;
  height?: number | null;
  aspect_ratio?: number | null;
  layout_fit?: string | null;
  caption_es?: string | null;
  aesthetic_score?: number | null;
  coherence_score?: number | null;
  judge_mode?: string | null;
}

export interface MagazineEditionSpread {
  id: string;
  chapter_label: string;
  headline: string;
  lead_quote?: string;
  body_paragraphs: string[];
  field_notes?: Array<{ label: string; value: string }>;
  layout_style: 'photo_full_right' | 'photo_full_left' | 'editorial_panoramic' | 'typographic_quote' | string;
  focal_species_scientific?: string | null;
  photo_query_en?: string;
  photo_query_es?: string;
  expected_visual_subject?: string;
  photo?: MagazineEditionPhoto | null;
  judge_mode?: string | null;
}

export interface MagazineEditionData {
  version?: number;
  slug: string;
  country: string;
  generated_at?: string;
  updated_at?: string;
  script_model?: string;
  generation_ms?: number;
  cover: {
    eyebrow: string;
    title: string;
    deck: string;
    edition_label: string;
    photo_query_en?: string;
    photo_query_es?: string;
    expected_visual_subject?: string;
    orientation?: string;
    photo?: MagazineEditionPhoto | null;
    judge_mode?: string | null;
  };
  spreads: MagazineEditionSpread[];
  colophon?: {
    closing_note?: string;
    conservation_status?: string;
    related_slugs?: string[];
  };
}

export interface GreenMagazineViewerModalProps {
  open: boolean;
  embedded?: boolean;
  onClose: () => void;
  mediaVersion: number;
  slug: string;
  titleEs: string;
  country: string;
  kind: string;
  entityKind?: string | null;
  dossierPath?: string | null;
  heroR2Key: string | null;
  heroFallbackUrl: string | null;
  edition: MagazineEditionData | null;
  producingEdition?: boolean;
  onProduceEdition?: (force?: boolean) => void;
  magazinePool?: GreenSheetPhoto[];
  relatedNodes?: GreenSheetNeighbor[];
  biomeMeta: {
    publicHubLabel: string;
    taxonomyMetaLine: string;
    ecoregionId?: string | null;
    iucnCategory?: string | null;
    wikidataId?: string | null;
    license?: string | null;
    sourceUrl?: string | null;
  };
}

type PaperMode = 'couche' | 'obsidiana';

function proxyAsset(r2Key: string, version: number): string {
  return `/api/v1/green-magazine-asset?key=${encodeURIComponent(r2Key)}&v=${encodeURIComponent(String(version))}`;
}

function formatSpreadIndicator(pageIdx: number, totalPages: number): string {
  if (pageIdx <= 0) return 'Tapa';
  if (pageIdx >= totalPages - 1) return 'Contratapa';
  const left = pageIdx % 2 === 1 ? pageIdx + 1 : pageIdx;
  const right = Math.min(totalPages - 1, left + 1);
  return `Págs. ${left}–${right}`;
}

export const GreenMagazineViewerModal: React.FC<GreenMagazineViewerModalProps> = ({
  open,
  embedded = false,
  onClose,
  mediaVersion,
  slug,
  titleEs,
  country,
  kind,
  entityKind,
  dossierPath,
  heroR2Key,
  heroFallbackUrl,
  edition,
  producingEdition = false,
  onProduceEdition,
  biomeMeta
}) => {
  const [paperMode, setPaperMode] = useState<PaperMode>('couche');
  const [currentPage, setCurrentPage] = useState(0);
  const bookContainerRef = useRef<HTMLDivElement | null>(null);
  const flipInstanceRef = useRef<{ flipNext: () => void; flipPrev: () => void; destroy: () => void } | null>(null);

  const hasEdition = Boolean(edition && edition.cover && Array.isArray(edition.spreads) && edition.spreads.length === 4);
  const totalPages = 10;
  const publicUrl = buildGreenPublicUrl({
    slug,
    country,
    kind,
    entity_kind: entityKind,
    dossier_path: dossierPath
  });

  const flipMountKey = `${slug}-${paperMode}-${edition?.updated_at || 'noed'}-${mediaVersion}`;

  useEffect(() => {
    if (!open || !hasEdition) return;
    const container = bookContainerRef.current;
    if (!container) return;

    const pages = container.querySelectorAll<HTMLElement>('.tgp-pf-page');
    if (pages.length === 0) return;

    let cancelled = false;
    let flipLocal: { flipNext: () => void; flipPrev: () => void; destroy: () => void } | null = null;

    (async () => {
      const mod: any = await import('page-flip');
      if (cancelled) return;
      const PageFlipCtor = mod.PageFlip || mod.default?.PageFlip || mod.default;
      if (!PageFlipCtor) return;

      const flip = new PageFlipCtor(container, {
        width: 440,
        height: 580,
        size: 'stretch',
        minWidth: 260,
        maxWidth: 600,
        minHeight: 350,
        maxHeight: 720,
        showCover: true,
        drawShadow: true,
        maxShadowOpacity: 0.48,
        flippingTime: 780,
        usePortrait: true,
        showPageCorners: true,
        mobileScrollSupport: false,
        startPage: 0
      });

      flip.loadFromHTML(pages);
      flip.on('flip', (e: { data: number }) => {
        if (!cancelled) setCurrentPage(Number(e?.data || 0));
      });
      flipLocal = flip;
      flipInstanceRef.current = flip;
      setCurrentPage(0);
    })();

    return () => {
      cancelled = true;
      if (flipLocal) {
        try {
          flipLocal.destroy();
        } catch {
          // noop
        }
      }
      flipInstanceRef.current = null;
    };
  }, [open, hasEdition, flipMountKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !embedded) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        flipInstanceRef.current?.flipNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        flipInstanceRef.current?.flipPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, embedded, onClose]);

  if (!open) return null;

  const isObsidian = paperMode === 'obsidiana';
  const pageBg = isObsidian ? 'bg-[#101216] text-[#F2EFE9]' : 'bg-[#FAF7F1] text-[#1B1E21]';
  const accentText = isObsidian ? 'text-[#9BC2AE]' : 'text-[#244B3C]';
  const mutedText = isObsidian ? 'text-[#9FA8B2]' : 'text-[#5A6169]';
  const subtleCard = isObsidian
    ? 'bg-white/[0.04] border-white/10'
    : 'bg-[#F0EBE0] border-[#DFD8CA]';
  const borderHair = isObsidian ? 'border-white/12' : 'border-[#E0D9CC]';

  const coverPhotoSrc = edition?.cover?.photo?.r2_key
    ? proxyAsset(edition.cover.photo.r2_key, mediaVersion)
    : heroR2Key
      ? proxyAsset(heroR2Key, mediaVersion)
      : heroFallbackUrl;

  const allCredits: Array<{ slot: string; author: string; license: string; source_repo: string }> = [];
  if (edition?.cover?.photo) {
    allCredits.push({
      slot: 'Tapa',
      author: edition.cover.photo.author || 'Archivo editorial',
      license: edition.cover.photo.license || 'CC',
      source_repo: edition.cover.photo.source_repo || 'R2'
    });
  }
  (edition?.spreads || []).forEach((sp, i) => {
    if (sp?.photo) {
      allCredits.push({
        slot: `Pliego ${i + 1}`,
        author: sp.photo.author || 'Archivo editorial',
        license: sp.photo.license || 'CC',
        source_repo: sp.photo.source_repo || 'R2'
      });
    }
  });

  const renderTextPage = (sp: MagazineEditionSpread, pageNum: number) => (
    <div className={`tgp-pf-page h-full w-full ${pageBg} p-6 sm:p-7 flex flex-col justify-between overflow-hidden select-none`}>
      <div className="space-y-3 overflow-hidden">
        <div className="flex items-center justify-between text-[9.5px] uppercase tracking-[0.2em]">
          <span className={`font-semibold ${accentText}`}>{sp.chapter_label}</span>
          <span className={mutedText}>{country}</span>
        </div>

        <h2 className="font-['Gloock',serif] text-xl sm:text-2xl leading-[1.14] tracking-tight">
          {sp.headline}
        </h2>

        {sp.lead_quote && (
          <blockquote className={`border-l-2 pl-3 text-[11.5px] italic leading-snug ${isObsidian ? 'border-[#9BC2AE]/70 text-[#DCE7E0]' : 'border-[#244B3C]/70 text-[#2C3A33]'}`}>
            «{sp.lead_quote}»
          </blockquote>
        )}

        <div className="space-y-2 text-[11.5px] leading-[1.58] opacity-92">
          {(sp.body_paragraphs || []).slice(0, 3).map((para, i) => (
            <p key={i} className="line-clamp-5">
              {para}
            </p>
          ))}
        </div>

        {sp.field_notes && sp.field_notes.length > 0 && (
          <div className={`grid grid-cols-2 gap-1.5 pt-1`}>
            {sp.field_notes.slice(0, 4).map((fn, i) => (
              <div key={i} className={`rounded-md border px-2 py-1 text-[9.5px] ${subtleCard}`}>
                <div className={`uppercase tracking-wider text-[8.5px] ${mutedText}`}>{fn.label}</div>
                <div className="font-semibold truncate">{fn.value}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={`pt-2 border-t ${borderHair} flex items-center justify-between text-[9px] font-mono ${mutedText}`}>
        <span>{pageNum}</span>
        <span className="truncate ml-2">{edition?.cover?.title || titleEs}</span>
      </div>
    </div>
  );

  const renderPhotoOrQuotePage = (sp: MagazineEditionSpread, pageNum: number) => {
    const photo = sp.photo || null;
    const photoSrc = photo?.r2_key ? proxyAsset(photo.r2_key, mediaVersion) : null;
    const isTypographic = !photoSrc || sp.layout_style === 'typographic_quote';
    const isPanoramic = sp.layout_style === 'editorial_panoramic' && Boolean(photoSrc);

    if (isTypographic) {
      return (
        <div className={`tgp-pf-page h-full w-full ${pageBg} p-7 sm:p-9 flex flex-col justify-between overflow-hidden select-none`}>
          <div className={`text-[9.5px] uppercase tracking-[0.22em] font-semibold ${accentText}`}>
            Cuaderno de campo · {sp.chapter_label}
          </div>

          <div className="my-auto space-y-4">
            <div className={`h-0.5 w-10 ${isObsidian ? 'bg-[#9BC2AE]' : 'bg-[#244B3C]'}`} />
            <blockquote className="font-['Gloock',serif] text-2xl sm:text-[26px] leading-[1.22]">
              «{sp.lead_quote || sp.headline}»
            </blockquote>
            {sp.focal_species_scientific && (
              <div className={`text-xs italic ${accentText}`}>{sp.focal_species_scientific}</div>
            )}
            {sp.field_notes && sp.field_notes.length > 0 && (
              <div className={`rounded-lg border p-3 space-y-1.5 ${subtleCard}`}>
                {sp.field_notes.slice(0, 3).map((fn, i) => (
                  <div key={i} className="flex items-baseline justify-between gap-2 text-[10.5px]">
                    <span className={mutedText}>{fn.label}</span>
                    <span className="font-semibold text-right">{fn.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={`pt-2 border-t ${borderHair} flex items-center justify-between text-[9px] font-mono ${mutedText}`}>
            <span>{biomeMeta.publicHubLabel}</span>
            <span>{pageNum}</span>
          </div>
        </div>
      );
    }

    if (isPanoramic) {
      return (
        <div className={`tgp-pf-page h-full w-full ${pageBg} p-6 sm:p-7 flex flex-col justify-between overflow-hidden select-none`}>
          <div className={`text-[9.5px] uppercase tracking-[0.2em] font-semibold ${accentText}`}>
            Lámina panorámica · {sp.chapter_label}
          </div>

          <div className="my-auto space-y-3">
            <div className={`aspect-[16/10] w-full overflow-hidden rounded-lg border ${borderHair}`}>
              <img src={photoSrc!} alt={sp.headline} className="w-full h-full object-cover" />
            </div>
            {photo?.caption_es && (
              <p className={`text-[11px] italic leading-snug ${mutedText}`}>{photo.caption_es}</p>
            )}
            <div className={`text-[9.5px] font-mono ${mutedText}`}>
              {photo?.author || 'Archivo editorial'} · {photo?.license || 'CC'} · {photo?.source_repo || 'R2'}
            </div>
          </div>

          <div className={`pt-2 border-t ${borderHair} flex items-center justify-between text-[9px] font-mono ${mutedText}`}>
            <span>{country.toUpperCase()}</span>
            <span>{pageNum}</span>
          </div>
        </div>
      );
    }

    return (
      <div className={`tgp-pf-page h-full w-full relative overflow-hidden select-none ${isObsidian ? 'bg-[#101216]' : 'bg-[#FAF7F1]'}`}>
        <img src={photoSrc!} alt={sp.headline} className="w-full h-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/82 via-black/35 to-transparent px-5 py-4 text-white space-y-1">
          {photo?.caption_es && <p className="text-[11px] leading-snug text-white/95">{photo.caption_es}</p>}
          <div className="flex items-center justify-between text-[9.5px] font-mono text-white/75">
            <span className="truncate">
              {photo?.author || 'Archivo editorial'} · {photo?.license || 'CC'} ({photo?.source_repo || 'R2'})
            </span>
            <span className="ml-2 shrink-0">{pageNum}</span>
          </div>
        </div>
      </div>
    );
  };

  const containerClass = embedded
    ? 'flex flex-col h-full w-full overflow-hidden'
    : 'fixed inset-0 z-[92] flex flex-col h-[100dvh] w-screen bg-[#0D1014]/94 backdrop-blur-md text-[#F2EFE9] overflow-hidden';

  return (
    <div
      className={`${containerClass} font-['Plus_Jakarta_Sans',sans-serif]`}
      role={embedded ? undefined : 'dialog'}
      aria-modal={embedded ? undefined : true}
      aria-label={`Magazine 3D: ${titleEs}`}
    >
      <style>{`
        .tgp-pf-outer-stack {
          box-shadow:
            0 24px 55px -16px rgba(0, 0, 0, 0.55),
            6px 6px 0 -2px rgba(250, 247, 241, 0.22),
            11px 11px 0 -4px rgba(250, 247, 241, 0.12);
        }
        .tgp-pf-outer-stack-obsidian {
          box-shadow:
            0 26px 60px -16px rgba(0, 0, 0, 0.8),
            6px 6px 0 -2px rgba(255, 255, 255, 0.08),
            11px 11px 0 -4px rgba(255, 255, 255, 0.04);
        }
        @media print {
          .tgp-pf-no-print { display: none !important; }
        }
      `}</style>

      {/* Barra superior compacta */}
      <div
        className={`tgp-pf-no-print shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b ${
          embedded
            ? 'bg-[var(--cabina-surface)] border-[color:var(--cabina-border)] text-[var(--cabina-text)]'
            : 'bg-[#12161B] border-white/10 text-[#F2EFE9]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="rounded-full bg-[#244B3C] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#E9F5EE]">
            Magazine 3D · 10 págs
          </span>
          {hasEdition && (
            <span className="text-[11px] font-mono opacity-75">
              {formatSpreadIndicator(currentPage, totalPages)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de papel */}
          <div
            className={`inline-flex rounded-full border p-0.5 text-[10.5px] ${
              embedded ? 'border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)]' : 'border-white/15 bg-white/5'
            }`}
          >
            <button
              type="button"
              onClick={() => setPaperMode('couche')}
              className={`rounded-full px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                paperMode === 'couche'
                  ? 'bg-[#FAF7F1] text-[#1B1E21] shadow-xs'
                  : embedded
                    ? 'text-[var(--cabina-text-muted)]'
                    : 'text-white/75 hover:text-white'
              }`}
            >
              Couché Blanco
            </button>
            <button
              type="button"
              onClick={() => setPaperMode('obsidiana')}
              className={`rounded-full px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                paperMode === 'obsidiana'
                  ? 'bg-[#101216] text-[#F2EFE9] shadow-xs'
                  : embedded
                    ? 'text-[var(--cabina-text-muted)]'
                    : 'text-white/75 hover:text-white'
              }`}
            >
              Obsidiana Brillosa
            </button>
          </div>

          {onProduceEdition && (
            <button
              type="button"
              disabled={producingEdition}
              onClick={() => onProduceEdition(hasEdition)}
              className="rounded-full bg-[#244B3C] hover:bg-[#2F614E] text-[#F4F8F5] px-3 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
            >
              {producingEdition
                ? 'Produciendo edición…'
                : hasEdition
                  ? 'Regenerar Magazine (IA)'
                  : 'Producir Magazine (IA)'}
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
              embedded
                ? 'border-[color:var(--cabina-border)] bg-transparent text-[var(--cabina-text-secondary)]'
                : 'border-white/15 bg-white/5 text-white/90 hover:bg-white/10'
            }`}
          >
            Imprimir / PDF
          </button>

          {!embedded && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/15 bg-transparent hover:bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/85 cursor-pointer"
            >
              Cerrar (Esc)
            </button>
          )}
        </div>
      </div>

      {/* Escenario central del libro (sin scrollbars ni desbordes dentro de 100dvh) */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-5 overflow-hidden">
        {!hasEdition ? (
          <div
            className={`max-w-md w-full rounded-2xl border p-7 text-center space-y-4 ${
              embedded
                ? 'bg-[var(--cabina-surface)] border-[color:var(--cabina-border)] text-[var(--cabina-text)]'
                : 'bg-[#14181E] border-white/10 text-[#F2EFE9]'
            }`}
          >
            <div className="text-[10.5px] uppercase tracking-[0.2em] font-semibold text-[#9BC2AE]">
              Director Editorial · 4 pliegos + Juez Multimodal
            </div>
            <h3 className="font-['Gloock',serif] text-2xl leading-snug">{titleEs}</h3>
            <p className="text-xs leading-relaxed opacity-75">
              Este territorio todavía no tiene una Edición Magazine producida. El motor editorial redactará 4 pliegos narrativos y seleccionará fotografías coherentes verificadas por visión multimodal.
            </p>
            {onProduceEdition && (
              <button
                type="button"
                disabled={producingEdition}
                onClick={() => onProduceEdition(false)}
                className="w-full rounded-full bg-[#244B3C] hover:bg-[#2F614E] text-[#F5F9F6] py-2.5 px-5 text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
              >
                {producingEdition
                  ? 'Produciendo Edición Magazine (12–22 s)…'
                  : 'Producir Edición Magazine con IA (4 pliegos)'}
              </button>
            )}
          </div>
        ) : (
          <div
            className={`w-full max-w-[920px] h-full max-h-[600px] flex items-center justify-center rounded-lg ${
              isObsidian ? 'tgp-pf-outer-stack-obsidian' : 'tgp-pf-outer-stack'
            }`}
          >
            <div key={flipMountKey} ref={bookContainerRef} className="w-full h-full">
              {/* Pág. 1 (Tapa dura cerrada) */}
              <div
                className={`tgp-pf-page h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
                data-density="hard"
              >
                {isObsidian ? (
                  <div className="relative h-full w-full bg-[#101216] text-[#F2EFE9] overflow-hidden">
                    {coverPhotoSrc && (
                      <img src={coverPhotoSrc} alt={edition!.cover.title} className="w-full h-full object-cover" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A0C0F]/92 via-[#0A0C0F]/35 to-[#0A0C0F]/45" />
                    <div className="absolute inset-0 p-6 sm:p-7 flex flex-col justify-between">
                      <div className="text-[9.5px] uppercase tracking-[0.22em] font-semibold text-[#9BC2AE]">
                        {edition!.cover.edition_label || 'THE GREEN PUZZLE · EDICIÓN DE CAMPO'}
                      </div>
                      <div className="space-y-2">
                        <div className="inline-block rounded-full bg-white/12 backdrop-blur-sm border border-white/20 px-2.5 py-0.5 text-[9.5px] uppercase tracking-[0.18em] font-semibold text-[#DCEEE4]">
                          {biomeMeta.publicHubLabel}
                        </div>
                        <h1 className="font-['Gloock',serif] text-2xl sm:text-3xl leading-[1.08] text-[#F2EFE9]">
                          {edition!.cover.title || titleEs}
                        </h1>
                        <p className="text-[11.5px] leading-relaxed text-[#E3E0D8]/90 line-clamp-3">
                          {edition!.cover.deck}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full w-full bg-[#FAF7F1] text-[#1B1E21] p-5 sm:p-6 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.22em] font-semibold text-[#244B3C]">
                        <span>{edition!.cover.edition_label || 'THE GREEN PUZZLE · EDICIÓN DE CAMPO'}</span>
                        <span className="font-mono text-[#5A6169]">{country.toUpperCase()}</span>
                      </div>
                      <div className="h-px w-full bg-[#DCD4C6]" />
                    </div>

                    <div className="my-3 flex-1 min-h-0 overflow-hidden rounded-md border border-[#E0D8C8] bg-[#EDE7DA]">
                      {coverPhotoSrc && (
                        <img src={coverPhotoSrc} alt={edition!.cover.title} className="w-full h-full object-cover" />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[9.5px] uppercase tracking-[0.2em] font-semibold text-[#244B3C]">
                        {biomeMeta.publicHubLabel}
                      </div>
                      <h1 className="font-['Gloock',serif] text-2xl sm:text-[28px] leading-[1.08] text-[#1B1E21]">
                        {edition!.cover.title || titleEs}
                      </h1>
                      <p className="text-[11px] leading-snug text-[#4E555C] line-clamp-2">
                        {edition!.cover.deck}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Págs. 2–9: 4 pliegos narrativos */}
              {edition!.spreads.flatMap((sp, idx) => {
                const leftPageNum = idx * 2 + 2;
                const rightPageNum = idx * 2 + 3;
                const photoOnLeft = sp.layout_style === 'photo_full_left';
                return photoOnLeft
                  ? [
                      <React.Fragment key={`${sp.id}-L`}>{renderPhotoOrQuotePage(sp, leftPageNum)}</React.Fragment>,
                      <React.Fragment key={`${sp.id}-R`}>{renderTextPage(sp, rightPageNum)}</React.Fragment>
                    ]
                  : [
                      <React.Fragment key={`${sp.id}-L`}>{renderTextPage(sp, leftPageNum)}</React.Fragment>,
                      <React.Fragment key={`${sp.id}-R`}>{renderPhotoOrQuotePage(sp, rightPageNum)}</React.Fragment>
                    ];
              })}

              {/* Pág. 10 (Contratapa dura cerrada) */}
              <div
                className={`tgp-pf-page h-full w-full ${pageBg} p-6 sm:p-7 flex flex-col justify-between overflow-hidden select-none`}
                data-density="hard"
              >
                <div className="space-y-3">
                  <div className={`text-[9.5px] uppercase tracking-[0.22em] font-semibold ${accentText}`}>
                    Colofón · Créditos y Licencias
                  </div>
                  <h3 className="font-['Gloock',serif] text-xl leading-snug">{edition!.cover.title || titleEs}</h3>

                  {edition!.colophon?.closing_note && (
                    <p className={`text-[11px] leading-relaxed ${mutedText}`}>{edition!.colophon.closing_note}</p>
                  )}
                  {edition!.colophon?.conservation_status && (
                    <div className={`rounded-md border px-2.5 py-1.5 text-[10px] ${subtleCard}`}>
                      <span className={`uppercase tracking-wider text-[8.5px] block ${mutedText}`}>Conservación</span>
                      <span className="font-medium">{edition!.colophon.conservation_status}</span>
                    </div>
                  )}

                  {allCredits.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <div className={`text-[9px] uppercase tracking-wider font-semibold ${mutedText}`}>
                        Atribución fotográfica
                      </div>
                      <ul className="space-y-1 text-[9.5px]">
                        {allCredits.map((c, i) => (
                          <li key={i} className={`flex items-baseline justify-between gap-2 border-b pb-0.5 ${borderHair}`}>
                            <span className="font-semibold shrink-0">{c.slot}</span>
                            <span className={`truncate ${mutedText}`}>
                              {c.author} · {c.license} ({c.source_repo})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className={`pt-2 border-t ${borderHair} space-y-1.5 text-[9.5px]`}>
                  {biomeMeta.taxonomyMetaLine && (
                    <div className={`font-mono text-[9px] truncate ${mutedText}`}>{biomeMeta.taxonomyMetaLine}</div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-[9px] ${mutedText}`}>
                      {biomeMeta.wikidataId ? `Wikidata ${biomeMeta.wikidataId}` : 'THE GREEN PUZZLE'}
                    </span>
                    <a
                      href={publicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`font-semibold hover:underline ${accentText}`}
                    >
                      Ficha pública ↗
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controles inferiores visibles dentro de 100dvh */}
      {hasEdition && (
        <div
          className={`tgp-pf-no-print shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 border-t ${
            embedded
              ? 'bg-[var(--cabina-surface)] border-[color:var(--cabina-border)] text-[var(--cabina-text)]'
              : 'bg-[#12161B] border-white/10 text-[#F2EFE9]'
          }`}
        >
          <button
            type="button"
            disabled={currentPage <= 0}
            onClick={() => flipInstanceRef.current?.flipPrev()}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-35 ${
              embedded
                ? 'border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)]'
                : 'border-white/15 bg-white/5 hover:bg-white/10'
            }`}
          >
            ← Anterior
          </button>

          <div className="text-xs font-mono font-semibold">
            {formatSpreadIndicator(currentPage, totalPages)}
          </div>

          <button
            type="button"
            disabled={currentPage >= totalPages - 1}
            onClick={() => flipInstanceRef.current?.flipNext()}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-35 ${
              embedded
                ? 'border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)]'
                : 'border-white/15 bg-white/5 hover:bg-white/10'
            }`}
          >
            Siguiente →
          </button>
        </div>
      )}
    </div>
  );
};
