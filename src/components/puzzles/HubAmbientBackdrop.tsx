/**
 * src/components/puzzles/HubAmbientBackdrop.tsx
 * Visor ambiental estilo Studio Stage (Rack Focus):
 * - Capa base: bokeh suave periférico a color (blur 14px).
 * - Capa focal: misma imagen nítida en el plano central que se disuelve en bokeh hacia los bordes.
 * Consume las 5 imágenes WebP almacenadas en Cloudflare R2 (src/data/puzzleHubsBackdrops.ts).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { getHubBackdropSet } from '../../data/puzzleHubsBackdrops';

export interface AmbientCollectionImage {
  id: string;
  url: string;
  titulo: string;
  autor?: string;
  licencia?: string;
  source_page_url?: string;
}

interface HubAmbientBackdropProps {
  tema: string;
  collectionImages?: AmbientCollectionImage[];
  intervalMs?: number;
  dimmed?: boolean;
  blurOnly?: boolean;
  showAttributionPill?: boolean;
  className?: string;
}

export const HubAmbientBackdrop: React.FC<HubAmbientBackdropProps> = ({
  tema,
  collectionImages,
  intervalMs = 9500,
  dimmed = false,
  blurOnly = false,
  showAttributionPill = true,
  className = 'fixed inset-0 z-0'
}) => {
  const backdropSet = useMemo(() => getHubBackdropSet(tema), [tema]);
  const images = useMemo(() => {
    if (collectionImages && collectionImages.length >= 2) {
      return collectionImages.slice(0, 10).map((item) => ({
        id: item.id,
        url: item.url,
        titulo: item.titulo,
        autor: item.autor || 'Archivo TGP',
        licencia: item.licencia || 'Wikimedia / R2',
        source_page_url: item.source_page_url || '#'
      }));
    }
    return backdropSet.images;
  }, [collectionImages, backdropSet.images]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [tema, images.length]);

  useEffect(() => {
    if (images.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % images.length);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [images.length, intervalMs, tema]);

  if (images.length === 0) return null;

  const activeImg = images[activeIndex] || images[0];

  return (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none ${className} overflow-hidden bg-[#0b0c10] transition-opacity duration-700 ${
          dimmed ? 'opacity-20' : 'opacity-100'
        }`}
      >
        {/* 1. CAPA BASE BOKEH (profundidad periférica a color) */}
        {images.map((img, idx) => {
          const isActive = idx === activeIndex;
          return (
            <img
              key={`bokeh-${img.id}`}
              src={img.url}
              alt=""
              loading={idx === 0 ? 'eager' : 'lazy'}
              decoding="async"
              className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-[2400ms] ease-in-out will-change-[opacity,transform] ${
                isActive ? 'opacity-[0.42] scale-[1.08]' : 'opacity-0 scale-[1.12]'
              }`}
              style={{
                filter: 'blur(14px) saturate(1.18) brightness(0.75)'
              }}
            />
          );
        })}

        {/* 2. CAPA FOCAL NÍTIDA (se aprecia clara en el plano del visor y se funde en bokeh hacia atrás) */}
        {!blurOnly &&
          images.map((img, idx) => {
            const isActive = idx === activeIndex;
            return (
              <img
                key={`sharp-${img.id}`}
                src={img.url}
                alt=""
                loading={idx === 0 ? 'eager' : 'lazy'}
                decoding="async"
                className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-[2400ms] ease-in-out will-change-[opacity,transform] ${
                  isActive ? 'opacity-[0.44] scale-[1.02]' : 'opacity-0 scale-[1.05]'
                }`}
                style={{
                  filter: 'saturate(1.12) contrast(1.04)',
                  WebkitMaskImage:
                    'radial-gradient(ellipse 66% 58% at 44% 50%, rgba(0,0,0,0.98) 12%, rgba(0,0,0,0.48) 50%, transparent 82%)',
                  maskImage:
                    'radial-gradient(ellipse 66% 58% at 44% 50%, rgba(0,0,0,0.98) 12%, rgba(0,0,0,0.48) 50%, transparent 82%)'
                }}
              />
            );
          })}

        {/* 3. Velo editorial sutil: respeta la nitidez central y oscurece bordes para legibilidad */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 44% 50%, rgba(11,12,16,0.18) 0%, rgba(11,12,16,0.56) 62%, rgba(11,12,16,0.88) 100%)'
          }}
        />
        <div
          className="absolute inset-0 opacity-25"
          style={{
            background: `radial-gradient(circle at 24% 18%, ${backdropSet.acento}38 0%, transparent 54%)`
          }}
        />
      </div>

      {/* Micro-visor discreto de estado y atribución quirúrgica (esquina inferior izquierda) */}
      {showAttributionPill && (
        <div className="fixed bottom-3 left-4 z-20 hidden sm:flex items-center gap-2 rounded-full border border-white/12 bg-[#0d0e13]/75 px-3 py-1 backdrop-blur-md text-[10px] font-inter text-white/60 transition-opacity duration-300 hover:text-white/95 hover:border-white/25">
        <span className="flex items-center gap-1" aria-label="Indicador de fondo ambiental">
          {images.map((img, idx) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              title={`Fondo ${idx + 1}/${images.length}: ${img.titulo}`}
              className={`h-1.5 rounded-full transition-all duration-500 cursor-pointer ${
                idx === activeIndex
                  ? 'w-4 bg-[#d4af37]'
                  : 'w-1.5 bg-white/25 hover:bg-white/55'
              }`}
            />
          ))}
        </span>
        <a
          href={activeImg.source_page_url}
          target="_blank"
          rel="noopener noreferrer"
          title={`${activeImg.titulo} · ${activeImg.autor} (${activeImg.licencia})`}
          className="max-w-[210px] truncate hover:text-[#f5d061] transition-colors"
        >
          {activeImg.titulo} · {activeImg.licencia}
        </a>
        </div>
      )}
    </>
  );
};
