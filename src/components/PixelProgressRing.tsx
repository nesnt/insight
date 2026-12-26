import React from "react";

interface PixelProgressRingProps {
  elapsedRatio: number;
  activeColor: string;
  sizeClass?: string;
  segments?: number;
  radius?: number;
  blockSize?: number;
}

/** Segmented square-block SVG progress ring with crisp pixel edges. */
export const PixelProgressRing: React.FC<PixelProgressRingProps> = ({
  elapsedRatio,
  activeColor,
  sizeClass = "h-60 w-60",
  segments = 36,
  radius = 96,
  blockSize = 9,
}) => {
  const clamped = Math.min(1, Math.max(0, elapsedRatio));
  const filledCount = Math.round(clamped * segments);
  const center = 110;

  return (
    <svg
      className={sizeClass}
      viewBox="0 0 220 220"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {Array.from({ length: segments }).map((_, i) => {
        const angleDeg = -90 + (360 / segments) * i;
        const angleRad = (angleDeg * Math.PI) / 180;
        const x = Math.round(center + radius * Math.cos(angleRad) - blockSize / 2);
        const y = Math.round(center + radius * Math.sin(angleRad) - blockSize / 2);
        const isFilled = i < filledCount;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={blockSize}
            height={blockSize}
            fill={isFilled ? activeColor : "var(--border-hairline)"}
            opacity={isFilled ? 1 : 0.7}
          />
        );
      })}
    </svg>
  );
};
