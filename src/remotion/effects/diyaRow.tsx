import React from "react";
import { useCurrentFrame } from "remotion";
import type { z } from "zod";
import type { DiyaRowElementSchema } from "../../schema/reel.js";

type Props = {
  element: z.infer<typeof DiyaRowElementSchema>;
};

export const DiyaRowEffect: React.FC<Props> = ({ element }) => {
  const frame = useCurrentFrame();
  const { count = 5, flameColor = "#FFA500", flickerIntensity = 0.3, spacing = 120, size = 80, seed = 0 } = element;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: `${spacing - size}px`,
      }}
    >
      {Array.from({ length: count }).map((_, i) => {
        // Flicker flame deterministically per diya
        const seedOffset = seed * 10;
        const flicker = Math.sin(frame * 0.3 + i * 1.7 + seedOffset) * Math.cos(frame * 0.2 + i * 2.3 + seedOffset) * flickerIntensity;
        const scaleY = 1 + flicker;
        const flameHeight = size * 0.45 * scaleY;

        return (
          <div
            key={i}
            style={{
              width: `${size}px`,
              height: `${size}px`,
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "flex-end",
            }}
          >
            {/* Flame */}
            <div
              style={{
                width: `${size * 0.25}px`,
                height: `${flameHeight}px`,
                backgroundColor: flameColor,
                borderRadius: "50% 50% 35% 35% / 60% 60% 40% 40%",
                boxShadow: `0 0 16px ${flameColor}, 0 0 30px #FF4500`,
                marginBottom: "-4px",
                transformOrigin: "bottom center",
                zIndex: 2,
              }}
            />
            {/* Diya Clay Base */}
            <svg viewBox="0 0 100 50" width={size} height={size * 0.5}>
              <path
                d="M 10 10 Q 50 50 90 10 Q 95 15 80 35 Q 50 45 20 35 Q 5 15 10 10 Z"
                fill="#C86D3B"
                stroke="#FFD700"
                strokeWidth="2"
              />
              <ellipse cx="50" cy="12" rx="40" ry="8" fill="#8B3E10" stroke="#FFD700" strokeWidth="1" />
            </svg>
          </div>
        );
      })}
    </div>
  );
};
