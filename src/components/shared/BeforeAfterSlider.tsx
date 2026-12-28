import { useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BeforeAfterSliderProps {
  originalUrl: string;
  resultUrl: string;
  alt?: string;
  bgMode?: 'checker-dark' | 'checker-light' | 'solid-white' | 'solid-black';
  className?: string;
}

const bgClassMap = {
  'checker-dark': 'checkerboard',
  'checker-light': 'checkerboard-light',
  'solid-white': 'bg-white',
  'solid-black': 'bg-black',
};

export function BeforeAfterSlider({
  originalUrl,
  resultUrl,
  alt = 'Background removal comparison',
  bgMode = 'checker-dark',
  className,
}: BeforeAfterSliderProps) {
  const [position, setPosition] = useState(50);

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border border-border/80 select-none aspect-[4/3] w-full',
        bgClassMap[bgMode],
        className,
      )}
    >
      {/* Result (Transparent Cutout) layer */}
      <img
        src={resultUrl}
        alt={`${alt} — background removed`}
        className="absolute inset-0 h-full w-full object-contain pointer-events-none"
      />

      {/* Original clipped layer */}
      <div
        className="absolute inset-0 overflow-hidden bg-neon-bg/90"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <img
          src={originalUrl}
          alt={`${alt} — original`}
          className="h-full w-full object-contain pointer-events-none"
        />
      </div>

      {/* Labels */}
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
        Original
      </span>
      <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-neon-blue/90 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
        Cutout PNG
      </span>

      {/* Divider line & handle */}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_12px_rgba(34,211,238,0.9)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-neon-cyan bg-[#070614]/90 text-neon-cyan shadow-neon-cyan">
          <MoveHorizontal className="h-4 w-4" />
        </div>
      </div>

      {/* Accessible range control */}
      <input
        type="range"
        min={0}
        max={100}
        value={position}
        aria-label="Slide to compare original and background-removed image"
        onChange={(e) => setPosition(Number(e.target.value))}
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
