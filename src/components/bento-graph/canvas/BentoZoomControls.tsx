// src/components/bento-graph/canvas/BentoZoomControls.tsx
import React from 'react';

interface BentoZoomControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onCenter: () => void;
}

export const BentoZoomControls: React.FC<BentoZoomControlsProps> = ({
  onZoomIn,
  onZoomOut,
  onCenter
}) => {
  return (
    <div className="absolute bottom-5 right-5 z-20 flex flex-col items-center gap-1.5 bg-[#1E2024]/90 backdrop-blur-md p-1.5 rounded-[10px] border border-white/10 shadow-xl">
      <button
        onClick={onZoomIn}
        className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/15 text-white flex items-center justify-center text-sm cursor-pointer transition"
        title="Acercar (+)"
      >
        +
      </button>
      <button
        onClick={onZoomOut}
        className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/15 text-white flex items-center justify-center text-sm cursor-pointer transition"
        title="Alejar (-)"
      >
        −
      </button>
      <button
        onClick={onCenter}
        className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/15 text-white flex items-center justify-center text-[10px] tracking-wider cursor-pointer transition"
        title="Centrar lienzo"
      >
        ⊙
      </button>
    </div>
  );
};

