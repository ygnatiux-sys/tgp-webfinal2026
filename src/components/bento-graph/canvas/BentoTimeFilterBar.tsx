// src/components/bento-graph/canvas/BentoTimeFilterBar.tsx
import React from 'react';

interface BentoTimeFilterBarProps {
  timeMinYear: number;
  setTimeMinYear: (yr: number) => void;
  timeMaxYear: number;
  setTimeMaxYear: (yr: number) => void;
}

export const BentoTimeFilterBar: React.FC<BentoTimeFilterBarProps> = ({
  timeMinYear,
  setTimeMinYear,
  timeMaxYear,
  setTimeMaxYear
}) => {
  return (
    <div className="absolute bottom-16 left-4 z-20 flex flex-wrap items-center gap-3 bg-[#1E2024]/95 backdrop-blur-md px-4 py-2.5 rounded-[10px] border border-[#A8C7FA]/40 shadow-2xl text-[11px] animate-fade-in">
      <span className="text-[#A8C7FA] font-medium text-xs">
        Ventana Temporal: <strong className="text-white">{timeMinYear} — {timeMaxYear}</strong>
      </span>
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-[#8E939B]">1100</span>
        <input
          type="range"
          min={1100}
          max={1700}
          step={10}
          value={timeMinYear}
          onChange={(e) => setTimeMinYear(Math.min(Number(e.target.value), timeMaxYear - 10))}
          className="w-24 accent-[#A8C7FA] cursor-pointer"
        />
        <input
          type="range"
          min={1150}
          max={1950}
          step={10}
          value={timeMaxYear}
          onChange={(e) => setTimeMaxYear(Math.max(Number(e.target.value), timeMinYear + 10))}
          className="w-24 accent-[#A8C7FA] cursor-pointer"
        />
        <span className="text-[10px] text-[#8E939B]">1950</span>
      </div>
      <button
        onClick={() => {
          setTimeMinYear(1100);
          setTimeMaxYear(1750);
        }}
        className="px-2 py-0.5 rounded bg-white/6 hover:bg-white/10 text-[10px] text-[#C4C7CE] cursor-pointer"
      >
        Reset
      </button>
    </div>
  );
};

