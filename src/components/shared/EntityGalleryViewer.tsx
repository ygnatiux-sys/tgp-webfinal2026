/**
 * src/components/shared/EntityGalleryViewer.tsx
 * Visor compacto y sobrio de galería curada (hasta 10 imágenes WebP en R2) + fuentes primarias.
 * Compartido entre grafo.* (BentoNodeDetailPanel) y atlas.* (AtlasPilotApp).
 */
import React, { useState, useEffect } from 'react';

export interface CuratedGalleryItem {
  url_r2: string;
  titulo: string;
  fecha?: string | null;
  fuente: 'Wikimedia' | 'Gallica' | string;
  credito?: string;
  url_origen?: string;
}

export interface PrimaryTextItem {
  titulo: string;
  idioma?: string;
  fuente?: string;
  peso_kb?: number;
  estado?: 'descargado' | 'pendiente_hitl' | string;
  url_r2?: string | null;
  url_origen?: string;
}

interface EntityGalleryViewerProps {
  galeria?: CuratedGalleryItem[] | string | null;
  textos?: PrimaryTextItem[] | string | null;
  entityLabel?: string;
}

function parseArray<T>(input: T[] | string | null | undefined): T[] {
  if (Array.isArray(input)) return input;
  if (typeof input === 'string' && input.trim()) {
    try {
      const parsed = JSON.parse(input);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export const EntityGalleryViewer: React.FC<EntityGalleryViewerProps> = ({
  galeria,
  textos,
  entityLabel = 'Entidad'
}) => {
  const items = parseArray<CuratedGalleryItem>(galeria).filter((x) => x?.url_r2);
  const textItems = parseArray<PrimaryTextItem>(textos).filter((x) => x?.titulo);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      else if (e.key === 'ArrowRight') setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % items.length));
      else if (e.key === 'ArrowLeft') setLightboxIdx((prev) => (prev === null ? null : (prev - 1 + items.length) % items.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, items.length]);

  if (items.length === 0 && textItems.length === 0) return null;

  const active = lightboxIdx !== null ? items[lightboxIdx] : null;

  return (
    <div className="space-y-4 pt-3 border-t border-white/[0.08]">
      {items.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-['Inter',sans-serif] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D4A359]">
              Galería curada ({items.length})
            </span>
            <span className="font-['Inter',sans-serif] text-[10px] text-[#8C919A]">
              WebP · R2
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {items.map((img, idx) => (
              <button
                key={`${img.url_r2}-${idx}`}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                title={`${img.titulo}${img.fecha ? ` (${img.fecha})` : ''}`}
                className="group relative aspect-square rounded-xl overflow-hidden bg-[#121316] border border-white/[0.08] hover:border-[#D4A359]/55 cursor-pointer transition-all"
              >
                <img
                  src={img.url_r2}
                  alt={img.titulo || entityLabel}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                />
                <span className="pointer-events-none absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-[#0D0E10]/80 text-[8.5px] font-['Inter',sans-serif] uppercase tracking-wider text-white/75">
                  {img.fuente === 'Gallica' ? 'BnF' : 'Wiki'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {textItems.length > 0 && (
        <div className="space-y-2">
          <div className="font-['Inter',sans-serif] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8C919A]">
            Fuentes primarias ({textItems.length})
          </div>
          <div className="space-y-1.5">
            {textItems.map((tx, idx) => (
              <div
                key={`${tx.titulo}-${idx}`}
                className="rounded-xl bg-[#121316] border border-white/[0.07] px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="text-white/90 font-medium truncate">{tx.titulo}</div>
                  <div className="text-[10px] text-[#8C919A] font-['Inter',sans-serif]">
                    {tx.fuente || 'Wikisource'} · {(tx.idioma || 'und').toUpperCase()} · {tx.peso_kb ? `${tx.peso_kb} KB` : 'liviano'}
                  </div>
                </div>
                {tx.url_r2 ? (
                  <a
                    href={tx.url_r2}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 px-2.5 py-1 rounded-full bg-[#D4A359]/15 border border-[#D4A359]/35 text-[10px] font-medium text-[#E8C88A] hover:bg-[#D4A359] hover:text-[#111214] transition-colors no-underline"
                  >
                    Leer R2 ↗
                  </a>
                ) : (
                  <a
                    href={tx.url_origen || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.12] text-[10px] text-white/70 hover:text-white transition-colors no-underline"
                  >
                    {tx.estado === 'pendiente_hitl' ? 'HITL ↗' : 'Fuente ↗'}
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lightbox sobrio Material You */}
      {active && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 sm:p-8"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="w-full max-w-4xl rounded-[22px] bg-[#16171A] border border-white/[0.12] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative flex-1 min-h-0 bg-[#0D0E10] flex items-center justify-center p-4">
              <img
                src={active.url_r2}
                alt={active.titulo}
                className="max-h-[68vh] max-w-full object-contain rounded-lg"
              />
              {items.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setLightboxIdx((lightboxIdx - 1 + items.length) % items.length)}
                    aria-label="Anterior"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#16171A]/90 hover:bg-[#1E2024] border border-white/[0.15] text-white flex items-center justify-center cursor-pointer"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIdx((lightboxIdx + 1) % items.length)}
                    aria-label="Siguiente"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#16171A]/90 hover:bg-[#1E2024] border border-white/[0.15] text-white flex items-center justify-center cursor-pointer"
                  >
                    ›
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Cerrar"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-[#16171A]/90 hover:bg-[#1E2024] border border-white/[0.15] text-white/85 flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="px-5 py-4 bg-[#16171A] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="font-['Plus_Jakarta_Sans',sans-serif] text-sm font-medium text-white truncate">
                  {active.titulo}
                </div>
                <div className="font-['Inter',sans-serif] text-[11px] text-[#8C919A]">
                  {active.fecha ? `${active.fecha} · ` : ''}
                  {active.fuente}
                  {active.credito ? ` · ${active.credito}` : ''}
                  {' · '}
                  {lightboxIdx + 1}/{items.length}
                </div>
              </div>
              {active.url_origen && (
                <a
                  href={active.url_origen}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 px-3.5 py-1.5 rounded-full bg-white/[0.05] hover:bg-[#D4A359]/20 border border-white/[0.12] hover:border-[#D4A359]/45 font-['Inter',sans-serif] text-[11px] text-white/85 hover:text-[#F3CF8E] transition-colors no-underline"
                >
                  Ficha original ({active.fuente}) ↗
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
