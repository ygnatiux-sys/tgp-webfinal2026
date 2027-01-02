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
  caption_long_es?: string | null;
  body_paragraphs: string[];
  epilogue_title?: string | null;
  epilogue_paragraph?: string | null;
  field_notes?: Array<{ label: string; value: string }>;
  layout_style: string;
  focal_species_scientific?: string | null;
  photo_query_en?: string;
  photo_query_es?: string;
  expected_visual_subject?: string;
  photo?: MagazineEditionPhoto | null;
  judge_mode?: string | null;
}

export interface MagazineEditionData {
  version?: number;
  pages_count?: number;
  slug: string;
  country: string;
  collection_type?: string | null;
  park_scope?: string | null;
  r2_folder?: string | null;
  generated_at?: string;
  updated_at?: string;
  script_model?: string;
  generation_ms?: number;
  cover: {
    eyebrow: string;
    title: string;
    subtitle?: string;
    deck?: string;
    edition_label: string;
    volume_hint?: string;
    photo?: MagazineEditionPhoto | null;
    judge_mode?: string | null;
  };
  prologue?: {
    title: string;
    paragraphs: string[];
    author_line?: string;
  };
  spreads: MagazineEditionSpread[];
  back_cover?: {
    blurb_es: string;
    upcoming_titles?: Array<{
      title: string;
      hook_line?: string;
      country_or_region?: string;
    }>;
    isbn_mockup?: string;
  };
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
  r2Folder?: string | null;
  isbnCode?: string | null;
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
  if (pageIdx <= 0) return 'Tapa (Pág. 1)';
  if (pageIdx >= totalPages - 1) return `Contratapa (Pág. ${totalPages})`;
  const left = pageIdx % 2 === 1 ? pageIdx + 1 : pageIdx;
  const right = Math.min(totalPages - 1, left + 1);
  return `Págs. ${left}–${right} / ${totalPages}`;
}

function renderIsbnBarcodeSvg(isbn: string, strokeColor: string) {
  const digits = isbn.replace(/[^0-9]/g, '') || '9789870000010';
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 4;
  for (let i = 0; i < digits.length; i++) {
    const d = Number(digits[i]) || 1;
    const w1 = d % 2 === 0 ? 2 : 1;
    const w2 = d > 5 ? 3 : 1.5;
    bars.push({ x: cursor, w: w1 });
    cursor += w1 + 2;
    bars.push({ x: cursor, w: w2 });
    cursor += w2 + (d % 3 === 0 ? 2.5 : 1.5);
  }
  return (
    <svg viewBox={`0 0 ${Math.max(120, Math.ceil(cursor + 4))} 34`} className="h-8 w-36" aria-hidden="true">
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={2} width={b.w} height={30} fill={strokeColor} />
      ))}
    </svg>
  );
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
  r2Folder,
  isbnCode,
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

  const isBook14 = Boolean(
    edition && edition.cover && edition.prologue && Array.isArray(edition.spreads) && edition.spreads.length === 5
  );
  const totalPages = 14;
  const publicUrl = buildGreenPublicUrl({
    slug,
    country,
    kind,
    entity_kind: entityKind,
    dossier_path: dossierPath
  });

  const flipMountKey = `${slug}-${paperMode}-${edition?.updated_at || 'noed'}-${mediaVersion}`;

  useEffect(() => {
    if (!open || !isBook14) return;
    const container = bookContainerRef.current;
    if (!container) return;

    const pages = container.querySelectorAll<HTMLElement>('.tgp-book-page');
    if (pages.length === 0) return;

    let cancelled = false;
    let flipLocal: { flipNext: () => void; flipPrev: () => void; destroy: () => void } | null = null;

    (async () => {
      const mod: any = await import('page-flip');
      if (cancelled) return;
      const PageFlipCtor = mod.PageFlip || mod.default?.PageFlip || mod.default;
      if (!PageFlipCtor) return;

      const flip = new PageFlipCtor(container, {
        width: 430,
        height: 575,
        size: 'stretch',
        minWidth: 260,
        maxWidth: 560,
        minHeight: 350,
        maxHeight: 700,
        showCover: true,
        drawShadow: true,
        maxShadowOpacity: 0.45,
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
  }, [open, isBook14, flipMountKey]);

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
  const stageBg = isObsidian
    ? 'radial-gradient(ellipse at center, #141920 0%, #07090C 78%)'
    : 'radial-gradient(ellipse at center, #ECE6DB 0%, #DDD6CA 62%, #CCC2B2 100%)';

  const pageBg = isObsidian ? 'bg-[#101216] text-[#F2EFE9]' : 'bg-[#FAF7F1] text-[#1B1E21]';
  const accentText = isObsidian ? 'text-[#9BC2AE]' : 'text-[#244B3C]';
  const mutedText = isObsidian ? 'text-[#A2ABB5]' : 'text-[#5A6169]';
  const subtleCard = isObsidian ? 'bg-white/[0.04] border-white/12' : 'bg-[#F0EAE0] border-[#DDD5C7]';
  const borderHair = isObsidian ? 'border-white/12' : 'border-[#E0D9CC]';

  const activeR2Folder = r2Folder || edition?.r2_folder || null;
  const activeIsbn = isbnCode || edition?.back_cover?.isbn_mockup || '978-987-0000-01-0';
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
        slot: sp.id === 'center_panoramic' ? 'Central' : `Pliego ${i + 1}`,
        author: sp.photo.author || 'Archivo editorial',
        license: sp.photo.license || 'CC',
        source_repo: sp.photo.source_repo || 'R2'
      });
    }
  });

  // Página de texto con sangrías editoriales reales (cero line-clamp, cero "...")
  const renderTextPage = (sp: MagazineEditionSpread, pageNum: number, side: 'left' | 'right') => {
    const paddingStyle =
      side === 'left'
        ? { padding: '8.5% 11.5% 8% 9.5%' }
        : { padding: '8.5% 9.5% 8% 11.5%' };
    const spineShadow =
      side === 'left'
        ? 'inset -14px 0 22px -14px rgba(0,0,0,0.18)'
        : 'inset 14px 0 22px -14px rgba(0,0,0,0.18)';

    return (
      <div
        className={`tgp-book-page h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
        style={{ ...paddingStyle, boxShadow: spineShadow }}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.2em]">
            <span className={`font-semibold ${accentText}`}>{sp.chapter_label}</span>
            <span className={mutedText}>{country}</span>
          </div>

          <h2
            className="font-['Gloock',serif] leading-[1.15] tracking-tight"
            style={{ fontSize: 'clamp(17px, 1.8vw, 22px)' }}
          >
            {sp.headline}
          </h2>

          {sp.lead_quote && (
            <blockquote
              className={`border-l-2 pl-2.5 italic leading-snug ${
                isObsidian ? 'border-[#9BC2AE]/70 text-[#DCE7E0]' : 'border-[#244B3C]/70 text-[#2C3A33]'
              }`}
              style={{ fontSize: 'clamp(10px, 0.95vw, 11.5px)' }}
            >
              «{sp.lead_quote}»
            </blockquote>
          )}

          {sp.focal_species_scientific && (
            <div className={`text-[10px] italic ${accentText}`}>Especie focal: {sp.focal_species_scientific}</div>
          )}

          <div
            className="space-y-2 leading-[1.54] opacity-92"
            style={{ fontSize: 'clamp(10px, 0.98vw, 11.5px)' }}
          >
            {(sp.body_paragraphs || []).slice(0, 2).map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>

          {sp.field_notes && sp.field_notes.length > 0 && (
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {sp.field_notes.slice(0, 3).map((fn, i) => (
                <div key={i} className={`rounded border px-2 py-1 ${subtleCard}`}>
                  <div className={`uppercase tracking-wider text-[7.5px] ${mutedText}`}>{fn.label}</div>
                  <div className="text-[9.5px] font-semibold leading-tight mt-0.5">{fn.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`pt-2 border-t ${borderHair} flex items-center justify-between text-[8.5px] font-mono ${mutedText}`}>
          <span>{side === 'left' ? pageNum : edition?.cover?.title || titleEs}</span>
          <span>{side === 'right' ? pageNum : edition?.cover?.title || titleEs}</span>
        </div>
      </div>
    );
  };

  // Página fotográfica con view:fit y sangría equilibrada (o respaldo tipográfico sin duplicar la página opuesta)
  const renderPhotoPage = (sp: MagazineEditionSpread, pageNum: number, side: 'left' | 'right') => {
    const photo = sp.photo || null;
    const photoSrc = photo?.r2_key ? proxyAsset(photo.r2_key, mediaVersion) : null;
    const paddingStyle =
      side === 'left'
        ? { padding: '8.5% 11.5% 8% 9%' }
        : { padding: '8.5% 9% 8% 11.5%' };
    const spineShadow =
      side === 'left'
        ? 'inset -14px 0 22px -14px rgba(0,0,0,0.18)'
        : 'inset 14px 0 22px -14px rgba(0,0,0,0.18)';

    if (!photoSrc) {
      return (
        <div
          className={`tgp-book-page h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
          style={{ ...paddingStyle, boxShadow: spineShadow }}
        >
          <div className={`text-[9px] uppercase tracking-[0.22em] font-semibold ${accentText}`}>
            Cuaderno de campo · {sp.chapter_label}
          </div>
          <div className="my-auto space-y-3">
            <div className={`h-0.5 w-10 ${isObsidian ? 'bg-[#9BC2AE]' : 'bg-[#244B3C]'}`} />
            <p className="font-['Gloock',serif] text-xl leading-snug">{sp.expected_visual_subject || sp.headline}</p>
            <p className={`text-[10.5px] leading-relaxed ${mutedText}`}>
              Lámina en reserva editorial. Podés regenerar este pliego desde «2. Fotos y Guion» para buscar nuevas capturas.
            </p>
          </div>
          <div className={`pt-2 border-t ${borderHair} flex items-center justify-between text-[8.5px] font-mono ${mutedText}`}>
            <span>{biomeMeta.publicHubLabel}</span>
            <span>{pageNum}</span>
          </div>
        </div>
      );
    }

    const ratio = Number(photo?.aspect_ratio || 1.4);
    const useCover = ratio >= 0.72 && ratio <= 1.15;

    return (
      <div
        className={`tgp-book-page h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
        style={{ ...paddingStyle, boxShadow: spineShadow }}
      >
        <div className={`text-[8.5px] uppercase tracking-[0.2em] font-semibold ${accentText}`}>
          Lámina · {sp.chapter_label}
        </div>

        <div className="my-auto flex-1 min-h-0 py-3 flex flex-col justify-center">
          <div
            className={`w-full max-h-[360px] rounded-md overflow-hidden border ${borderHair} ${
              isObsidian ? 'bg-[#090B0E]' : 'bg-[#EDE7DA]'
            } flex items-center justify-center`}
          >
            <img
              src={photoSrc}
              alt={sp.headline}
              className={useCover ? 'w-full h-full object-cover' : 'w-full h-full max-h-[356px] object-contain'}
            />
          </div>
          {photo?.caption_es && (
            <p className={`mt-2.5 text-[10px] italic leading-snug ${mutedText}`}>{photo.caption_es}</p>
          )}
        </div>

        <div className={`pt-2 border-t ${borderHair} flex items-center justify-between text-[8.5px] font-mono ${mutedText}`}>
          <span className="truncate">
            {photo?.author || 'Archivo editorial'} · {photo?.license || 'CC'} ({photo?.source_repo || 'R2'})
          </span>
          <span className="ml-2 shrink-0">{pageNum}</span>
        </div>
      </div>
    );
  };

  // Pliego Central Panorámico 16:9 dividido con precisión entre Pág. 8 (izq) y Pág. 9 (der)
  const renderCenterPanoramicPages = (sp: MagazineEditionSpread) => {
    const photoSrc = sp.photo?.r2_key ? proxyAsset(sp.photo.r2_key, mediaVersion) : coverPhotoSrc;
    return [
      // Pág. 8 (mitad izquierda de la foto panorámica)
      <div
        key="center-p8"
        className={`tgp-book-page h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
        style={{ padding: '7.5% 0% 7.5% 8%', boxShadow: 'inset -14px 0 22px -14px rgba(0,0,0,0.22)' }}
      >
        <div className="pr-4 flex items-center justify-between text-[9px] uppercase tracking-[0.22em]">
          <span className={`font-semibold ${accentText}`}>{sp.chapter_label}</span>
          <span className={mutedText}>Pliego Central</span>
        </div>

        <div className="relative my-3 flex-1 min-h-0 w-full overflow-hidden bg-black/20">
          {photoSrc && (
            <img
              src={photoSrc}
              alt={`${sp.headline} (izquierda)`}
              className="h-full max-w-none object-cover"
              style={{ width: '200%', transform: 'translateX(0%)' }}
            />
          )}
        </div>

        <div className="pr-5 space-y-1">
          <div className="font-['Gloock',serif] text-base leading-tight">{sp.headline}</div>
          <div className={`text-[8.5px] font-mono ${mutedText}`}>8 · {country.toUpperCase()}</div>
        </div>
      </div>,

      // Pág. 9 (mitad derecha de la foto panorámica)
      <div
        key="center-p9"
        className={`tgp-book-page h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
        style={{ padding: '7.5% 8% 7.5% 0%', boxShadow: 'inset 14px 0 22px -14px rgba(0,0,0,0.22)' }}
      >
        <div className="pl-4 flex items-center justify-between text-[9px] uppercase tracking-[0.22em]">
          <span className={mutedText}>{biomeMeta.publicHubLabel}</span>
          <span className={`font-mono ${mutedText}`}>16:9</span>
        </div>

        <div className="relative my-3 flex-1 min-h-0 w-full overflow-hidden bg-black/20">
          {photoSrc && (
            <img
              src={photoSrc}
              alt={`${sp.headline} (derecha)`}
              className="h-full max-w-none object-cover"
              style={{ width: '200%', transform: 'translateX(-50%)' }}
            />
          )}
        </div>

        <div className="pl-5 space-y-1">
          <p className={`text-[10px] italic leading-snug ${mutedText}`}>
            {sp.caption_long_es || sp.lead_quote || sp.photo?.caption_es}
          </p>
          <div className={`flex items-center justify-between text-[8.5px] font-mono ${mutedText}`}>
            <span className="truncate">
              {sp.photo?.author || 'Archivo editorial'} · {sp.photo?.license || 'CC'}
            </span>
            <span className="ml-2 shrink-0">9</span>
          </div>
        </div>
      </div>
    ];
  };

  // Pág. 13: Epílogo + foto/crónica de cierre
  const renderEpiloguePage = (sp: MagazineEditionSpread) => {
    const photoSrc = sp.photo?.r2_key ? proxyAsset(sp.photo.r2_key, mediaVersion) : null;
    return (
      <div
        className={`tgp-book-page h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
        style={{ padding: '8.5% 9.5% 8% 11.5%', boxShadow: 'inset 14px 0 22px -14px rgba(0,0,0,0.18)' }}
      >
        <div className="space-y-3">
          <div className={`text-[9px] uppercase tracking-[0.22em] font-semibold ${accentText}`}>Epílogo</div>
          {photoSrc && (
            <div className={`aspect-[16/9] w-full rounded-md overflow-hidden border ${borderHair}`}>
              <img src={photoSrc} alt={sp.epilogue_title || sp.headline} className="w-full h-full object-cover" />
            </div>
          )}
          <h3 className="font-['Gloock',serif] text-xl leading-snug">{sp.epilogue_title || 'Epílogo de campo'}</h3>
          <p className="leading-[1.58] opacity-92" style={{ fontSize: 'clamp(10px, 0.98vw, 11.5px)' }}>
            {sp.epilogue_paragraph || sp.lead_quote || edition?.back_cover?.blurb_es}
          </p>
          {sp.photo && (
            <div className={`text-[8.5px] font-mono ${mutedText}`}>
              Foto: {sp.photo.author || 'Archivo'} · {sp.photo.license || 'CC'} ({sp.photo.source_repo || 'R2'})
            </div>
          )}
        </div>

        <div className={`pt-2 border-t ${borderHair} flex items-center justify-between text-[8.5px] font-mono ${mutedText}`}>
          <span>THE GREEN PUZZLE PROJECT</span>
          <span>13</span>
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
        .tgp-hardcover-front {
          box-shadow:
            inset 18px 0 0 rgba(0, 0, 0, 0.08),
            inset 19px 0 1px rgba(255, 255, 255, 0.16),
            inset 0 0 0 1px rgba(0, 0, 0, 0.14),
            0 22px 46px -12px rgba(0, 0, 0, 0.48);
        }
        .tgp-hardcover-back {
          box-shadow:
            inset -18px 0 0 rgba(0, 0, 0, 0.08),
            inset -19px 0 1px rgba(255, 255, 255, 0.16),
            inset 0 0 0 1px rgba(0, 0, 0, 0.14),
            0 22px 46px -12px rgba(0, 0, 0, 0.48);
        }
        .tgp-dropcap::first-letter {
          float: left;
          font-family: 'Gloock', serif;
          font-size: 2.8em;
          line-height: 0.85;
          padding-right: 0.14em;
          padding-top: 0.05em;
        }
        @media print {
          .tgp-pf-no-print { display: none !important; }
        }
      `}</style>

      {/* Barra superior compacta */}
      <div
        className={`tgp-pf-no-print shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b ${
          embedded
            ? 'bg-[var(--cabina-surface)] border-[color:var(--cabina-border)] text-[var(--cabina-text)]'
            : 'bg-[#12161B] border-white/10 text-[#F2EFE9]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="rounded-full bg-[#244B3C] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#E9F5EE]">
            Libro 14 págs · Tapa Dura
          </span>
          {isBook14 && (
            <span className="text-[11px] font-mono opacity-80">
              {formatSpreadIndicator(currentPage, totalPages)}
            </span>
          )}
          {activeR2Folder && (
            <span
              className="hidden sm:inline-block rounded-full border border-[color:var(--green-border)] bg-[var(--green-surface)]/70 px-2.5 py-0.5 text-[9.5px] font-mono text-[var(--green-text)] truncate max-w-[320px]"
              title={`Guardado en R2: ${activeR2Folder} · D1 (green_magazines) · RAG (VECTORIZE_GREEN_MEDIA)`}
            >
              Guardado en R2: {activeR2Folder} · D1 · RAG
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex rounded-full border p-0.5 text-[10.5px] ${
              embedded
                ? 'border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)]'
                : 'border-white/15 bg-white/5'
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
              onClick={() => onProduceEdition(true)}
              className="rounded-full bg-[#244B3C] hover:bg-[#2F614E] text-[#F4F8F5] px-3 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
            >
              {producingEdition ? 'Produciendo…' : isBook14 ? 'Regenerar 14 págs (IA)' : 'Producir 14 págs (IA)'}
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

      {/* Escenario de mesa real — wrapper PageFlip 100 % transparente */}
      <div
        className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-5 overflow-hidden"
        style={{ background: stageBg }}
      >
        {!isBook14 ? (
          <div
            className={`max-w-md w-full rounded-2xl border p-7 text-center space-y-4 shadow-xl ${
              isObsidian
                ? 'bg-[#12161C] border-white/10 text-[#F2EFE9]'
                : 'bg-[#FAF7F1] border-[#DDD5C7] text-[#1B1E21]'
            }`}
          >
            <div className={`text-[10.5px] uppercase tracking-[0.2em] font-semibold ${accentText}`}>
              Edición Coleccionable · 14 Páginas + R2/D1/RAG
            </div>
            <h3 className="font-['Gloock',serif] text-2xl leading-snug">{titleEs}</h3>
            <p className={`text-xs leading-relaxed ${mutedText}`}>
              Producí la edición completa de 14 páginas (Tapa dura, Portadilla, Prólogo, 4 pliegos con cascada fotográfica de 4 niveles, Pliego Central Panorámico 16:9, Epílogo y Contratapa con ISBN mockup).
            </p>
            {onProduceEdition && (
              <button
                type="button"
                disabled={producingEdition}
                onClick={() => onProduceEdition(true)}
                className="w-full rounded-full bg-[#244B3C] hover:bg-[#2F614E] text-[#F5F9F6] py-2.5 px-5 text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
              >
                {producingEdition
                  ? 'Produciendo libro de 14 páginas…'
                  : 'Producir Libro Magazine 14 págs con IA'}
              </button>
            )}
          </div>
        ) : (
          <div className="w-full max-w-[900px] h-full max-h-[590px] flex items-center justify-center bg-transparent">
            <div key={flipMountKey} ref={bookContainerRef} className="w-full h-full bg-transparent">
              {/* PÁG 1: Tapa Dura Cerrada */}
              <div
                className={`tgp-book-page tgp-hardcover-front h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
                data-density="hard"
              >
                {isObsidian ? (
                  <div className="relative h-full w-full bg-[#101216] text-[#F2EFE9] overflow-hidden">
                    {coverPhotoSrc && (
                      <img src={coverPhotoSrc} alt={edition!.cover.title} className="w-full h-full object-cover" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#090B0E]/92 via-[#090B0E]/32 to-[#090B0E]/45" />
                    <div className="absolute inset-0 pl-8 pr-6 py-6 flex flex-col justify-between">
                      <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.22em] font-semibold text-[#9BC2AE]">
                        <span>{edition!.cover.edition_label}</span>
                        <span className="font-mono opacity-80">{edition!.collection_type || 'GREEN'}</span>
                      </div>
                      <div className="space-y-2">
                        <div className="inline-block rounded-full bg-white/12 backdrop-blur-sm border border-white/20 px-2.5 py-0.5 text-[9px] uppercase tracking-[0.18em] font-semibold text-[#DCEEE4]">
                          {biomeMeta.publicHubLabel}
                        </div>
                        <h1 className="font-['Gloock',serif] text-2xl sm:text-3xl leading-[1.08] text-[#F2EFE9]">
                          {edition!.cover.title || titleEs}
                        </h1>
                        <p className="text-[11px] leading-snug text-[#E3E0D8]/90">
                          {edition!.cover.subtitle || edition!.cover.deck}
                        </p>
                        <div className="pt-2 text-[8.5px] uppercase tracking-[0.22em] text-white/65">
                          Ygnatiux · The Green Puzzle Project
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full w-full bg-[#FAF7F1] text-[#1B1E21] pl-8 pr-6 py-6 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[8.5px] uppercase tracking-[0.22em] font-semibold text-[#244B3C]">
                        <span>{edition!.cover.edition_label}</span>
                        <span className="font-mono text-[#5A6169]">{(edition!.collection_type || country).toUpperCase()}</span>
                      </div>
                      <div className="h-px w-full bg-[#DCD4C6]" />
                    </div>

                    <div className="my-3 flex-1 min-h-0 overflow-hidden rounded border border-[#DDD5C6] bg-[#EDE7DA]">
                      {coverPhotoSrc && (
                        <img src={coverPhotoSrc} alt={edition!.cover.title} className="w-full h-full object-cover" />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[9px] uppercase tracking-[0.2em] font-semibold text-[#244B3C]">
                        {biomeMeta.publicHubLabel}
                      </div>
                      <h1 className="font-['Gloock',serif] text-2xl sm:text-[27px] leading-[1.08] text-[#1B1E21]">
                        {edition!.cover.title || titleEs}
                      </h1>
                      <p className="text-[10.5px] leading-snug text-[#4E555C]">
                        {edition!.cover.subtitle || edition!.cover.deck}
                      </p>
                      <div className="pt-1 text-[8px] uppercase tracking-[0.22em] text-[#6A7178]">
                        Ygnatiux · The Green Puzzle Project
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* PÁG 2: Portadilla y Ficha Editorial */}
              <div
                className={`tgp-book-page h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
                style={{ padding: '10% 11.5% 9% 9.5%', boxShadow: 'inset -14px 0 22px -14px rgba(0,0,0,0.18)' }}
              >
                <div className={`text-[9px] uppercase tracking-[0.24em] font-semibold ${accentText}`}>
                  {edition!.cover.volume_hint || 'Colección Atlas Verde'}
                </div>

                <div className="my-auto space-y-3">
                  <div className={`h-0.5 w-10 ${isObsidian ? 'bg-[#9BC2AE]' : 'bg-[#244B3C]'}`} />
                  <h2 className="font-['Gloock',serif] text-2xl leading-tight">{edition!.cover.title || titleEs}</h2>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    {edition!.cover.subtitle || edition!.cover.deck}
                  </p>
                  <div className={`rounded-lg border p-3 space-y-1 text-[9.5px] ${subtleCard}`}>
                    <div>
                      <span className={mutedText}>Hub editorial: </span>
                      <strong>{biomeMeta.publicHubLabel}</strong>
                    </div>
                    {biomeMeta.taxonomyMetaLine && (
                      <div className={`font-mono text-[8.5px] ${mutedText}`}>{biomeMeta.taxonomyMetaLine}</div>
                    )}
                    <div className={`font-mono text-[8.5px] ${mutedText}`}>ISBN {activeIsbn}</div>
                  </div>
                </div>

                <div className={`pt-2 border-t ${borderHair} flex items-center justify-between text-[8.5px] font-mono ${mutedText}`}>
                  <span>2</span>
                  <span>THE GREEN PUZZLE PROJECT</span>
                </div>
              </div>

              {/* PÁG 3: Prólogo con capitular */}
              <div
                className={`tgp-book-page h-full w-full ${pageBg} flex flex-col justify-between overflow-hidden select-none`}
                style={{ padding: '9% 9.5% 8.5% 11.5%', boxShadow: 'inset 14px 0 22px -14px rgba(0,0,0,0.18)' }}
              >
                <div className="space-y-3">
                  <div className={`text-[9px] uppercase tracking-[0.22em] font-semibold ${accentText}`}>Prólogo</div>
                  <h2 className="font-['Gloock',serif] text-xl sm:text-2xl leading-snug">
                    {edition!.prologue?.title || 'Nota al lector'}
                  </h2>
                  <div className="space-y-2.5 leading-[1.58] opacity-92" style={{ fontSize: 'clamp(10px, 0.98vw, 11.5px)' }}>
                    {(edition!.prologue?.paragraphs || []).slice(0, 2).map((p, i) => (
                      <p key={i} className={i === 0 ? 'tgp-dropcap' : ''}>
                        {p}
                      </p>
                    ))}
                  </div>
                  <div className={`pt-2 text-[9.5px] italic ${mutedText}`}>
                    — {edition!.prologue?.author_line || 'Cuaderno Editorial · The Green Puzzle Project'}
                  </div>
                </div>

                <div className={`pt-2 border-t ${borderHair} flex items-center justify-between text-[8.5px] font-mono ${mutedText}`}>
                  <span>{country.toUpperCase()}</span>
                  <span>3</span>
                </div>
              </div>

              {/* PÁGS 4–5: Pliego 1 (Territorio) */}
              {renderTextPage(edition!.spreads[0], 4, 'left')}
              {renderPhotoPage(edition!.spreads[0], 5, 'right')}

              {/* PÁGS 6–7: Pliego 2 (Geología) */}
              {renderPhotoPage(edition!.spreads[1], 6, 'left')}
              {renderTextPage(edition!.spreads[1], 7, 'right')}

              {/* PÁGS 8–9: Pliego Central Panorámico 16:9 */}
              {renderCenterPanoramicPages(edition!.spreads[2])}

              {/* PÁGS 10–11: Pliego 4 (Vida Silvestre) */}
              {renderTextPage(edition!.spreads[3], 10, 'left')}
              {renderPhotoPage(edition!.spreads[3], 11, 'right')}

              {/* PÁGS 12–13: Pliego 5 (Agua/Luz + Epílogo) */}
              {renderTextPage(edition!.spreads[4], 12, 'left')}
              {renderEpiloguePage(edition!.spreads[4])}

              {/* PÁG 14: Contratapa Dura Cerrada */}
              <div
                className={`tgp-book-page tgp-hardcover-back h-full w-full ${pageBg} pl-6 pr-8 py-6 flex flex-col justify-between overflow-hidden select-none`}
                data-density="hard"
              >
                <div className="space-y-3">
                  <div className={`text-[9px] uppercase tracking-[0.22em] font-semibold ${accentText}`}>
                    The Green Puzzle · Colección de Campo
                  </div>

                  {/* Sinopsis editorial */}
                  <p className="leading-[1.52] opacity-92" style={{ fontSize: 'clamp(10px, 0.96vw, 11.2px)' }}>
                    {edition!.back_cover?.blurb_es}
                  </p>

                  {/* Próximos títulos en la colección */}
                  {edition!.back_cover?.upcoming_titles && edition!.back_cover.upcoming_titles.length > 0 && (
                    <div className={`rounded-lg border p-2.5 space-y-1.5 ${subtleCard}`}>
                      <div className={`text-[8.5px] uppercase tracking-[0.18em] font-semibold ${accentText}`}>
                        Próximos títulos en la colección
                      </div>
                      <ul className="space-y-1 text-[9.5px]">
                        {edition!.back_cover.upcoming_titles.slice(0, 3).map((u, i) => (
                          <li key={i} className="leading-snug">
                            <strong className="block">{u.title}</strong>
                            {u.hook_line && <span className={`text-[8.5px] ${mutedText}`}>{u.hook_line}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Créditos compactos */}
                  {allCredits.length > 0 && (
                    <div className={`text-[8px] leading-snug ${mutedText}`}>
                      <strong className="uppercase tracking-wider">Créditos: </strong>
                      {allCredits.map((c) => `${c.slot}: ${c.author} (${c.license})`).join(' · ')}
                    </div>
                  )}
                </div>

                {/* Código de barras ISBN SVG Mockup + Link canónico */}
                <div className={`pt-2.5 border-t ${borderHair} space-y-1.5`}>
                  <div className="flex items-end justify-between gap-2">
                    <div className="space-y-0.5">
                      {renderIsbnBarcodeSvg(activeIsbn, isObsidian ? '#F2EFE9' : '#1B1E21')}
                      <div className={`text-[7.5px] font-mono ${mutedText}`}>
                        ISBN {activeIsbn} · EDICIÓN MOCKUP · GOOGLE PLAY BOOKS
                      </div>
                    </div>
                    <a
                      href={publicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`text-[9.5px] font-semibold hover:underline shrink-0 ${accentText}`}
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

      {/* Controles inferiores dentro de 100dvh */}
      {isBook14 && (
        <div
          className={`tgp-pf-no-print shrink-0 flex items-center justify-between gap-3 px-4 py-2 border-t ${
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

          <div className="text-xs font-mono font-semibold">{formatSpreadIndicator(currentPage, totalPages)}</div>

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
