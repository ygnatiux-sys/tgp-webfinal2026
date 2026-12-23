/**
 * src/components/puzzles/HubAmbientBackdrop.tsx
 * Visor ambiental sutil a color (blur suave + crossfade tranquilo) para cada Hub Temático.
 * Consume las 5 imágenes WebP almacenadas en Cloudflare R2 (src/data/puzzleHubsBackdrops.ts).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { getHubBackdropSet } from '../../data/puzzleHubsBackdrops';

interface HubAmbientBackdropProps {
  tema: string;
  intervalMs?: number;
}

export const HubAmbientBackdrop: React.FC<HubAmbientBackdropProps> = ({
  tema,
  intervalMs = 9500
}) => {
  const backdropSet = useMemo(() => getHubBackdropSet(tema), [tema]);
  const images = backdropSet.images;
  const [activeIndex, setActiveIndex] = useState(0);

  // Reiniciar al cambiar de hub temático
  useEffect(() => {
    setActiveIndex(0);
  }, [tema]);

  // Rotación tranquila respetando prefers-reduced-motion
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
      {/* Fondo ambiental a color con desenfoque sutil y crossfade lento */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0b0c10]"
      >
        {images.map((img, idx) => {
          const isActive = idx === activeIndex;
          return (
            <img
              key={img.id}
              src={img.url}
              alt=""
              loading={idx === 0 ? 'eager' : 'lazy'}
              decoding="async"
              className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-[2600ms] ease-in-out will-change-[opacity,transform] ${
                isActive
                  ? 'opacity-[0.34] scale-[1.05]'
                  : 'opacity-0 scale-[1.09]'
              }`}
              style={{
                filter: 'blur(8px) saturate(1.12) contrast(1.03)'
              }}
            />
          );
        })}

        {/* Velo Dark Academia translúcido para legibilidad impecable del grafo y tipografía */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 18%, rgba(11,12,16,0.42) 0%, rgba(11,12,16,0.74) 62%, rgba(11,12,16,0.92) 100%)'
          }}
        />
        <div
          className="absolute inset-0 opacity-20"
          style={{
            background: `radial-gradient(circle at 22% 14%, ${backdropSet.acento}33 0%, transparent 52%)`
          }}
        />
      </div>

      {/* Micro-visor discreto de estado y atribución quirúrgica (esquina inferior izquierda) */}
      <div className="fixed bottom-3 left-4 z-20 hidden sm:flex items-center gap-2 rounded-full border border-white/10 bg-[#0d0e13]/75 px-3 py-1 backdrop-blur-md text-[10px] font-inter text-white/55 transition-opacity duration-300 hover:text-white/90 hover:border-white/20">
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
    </>
  );
};
