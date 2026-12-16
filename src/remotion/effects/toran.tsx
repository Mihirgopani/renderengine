import React from "react";
import type { z } from "zod";
import type { ToranElementSchema } from "../../schema/reel.js";

type Props = {
  element: z.infer<typeof ToranElementSchema>;
  canvasWidth: number;
};

export const ToranEffect: React.FC<Props> = ({ element, canvasWidth }) => {
  const { flowerColors = ["#FF8C00", "#FFD700", "#228B22"], drapeHeight = 80 } = element;

  const numDrapes = 5;
  const drapeWidth = canvasWidth / numDrapes;

  return (
    <div style={{ width: `${canvasWidth}px`, height: `${drapeHeight + 40}px`, pointerEvents: "none" }}>
      <svg width={canvasWidth} height={drapeHeight + 40} viewBox={`0 0 ${canvasWidth} ${drapeHeight + 40}`}>
        {/* Top border thread */}
        <line x1="0" y1="10" x2={canvasWidth} y2="10" stroke="#FFD700" strokeWidth="4" />

        {/* Drapes */}
        {Array.from({ length: numDrapes }).map((_, i) => {
          const xStart = i * drapeWidth;
          const xMid = xStart + drapeWidth / 2;
          const xEnd = xStart + drapeWidth;
          const yMid = 10 + drapeHeight;

          return (
            <g key={i}>
              <path
                d={`M ${xStart} 10 Q ${xMid} ${yMid} ${xEnd} 10`}
                fill="none"
                stroke="#228B22"
                strokeWidth="3"
              />
              {/* Flowers along curve */}
              {[0.15, 0.35, 0.5, 0.65, 0.85].map((t, fi) => {
                const cx = (1 - t) * (1 - t) * xStart + 2 * (1 - t) * t * xMid + t * t * xEnd;
                const cy = (1 - t) * (1 - t) * 10 + 2 * (1 - t) * t * yMid + t * t * 10;
                const col = flowerColors[fi % flowerColors.length];

                return (
                  <circle
                    key={fi}
                    cx={cx}
                    cy={cy}
                    r={fi === 2 ? 14 : 10}
                    fill={col}
                    stroke="#FF4500"
                    strokeWidth="1.5"
                  />
                );
              })}
              {/* Hanging leaf pendant at center of drape */}
              <polygon
                points={`${xMid},${yMid} ${xMid - 8},${yMid + 25} ${xMid},${yMid + 35} ${xMid + 8},${yMid + 25}`}
                fill="#2E7D32"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
