import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import type { z } from "zod";
import type { SparklesElementSchema } from "../../schema/reel.js";
import { mulberry32 } from "./prng.js";

type Props = {
  element: z.infer<typeof SparklesElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
};

export const SparklesEffect: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const frame = useCurrentFrame();
  const { seed = 101, colors = ["#FFD700", "#FFFFFF", "#FFF8DC"], count = 25, size = 16, speed = 1, area } = element;

  const sparkles = useMemo(() => {
    const random = mulberry32(seed);
    const result = [];
    const minX = area ? area.x : 0;
    const maxX = area ? area.x + area.width : canvasWidth;
    const minY = area ? area.y : 0;
    const maxY = area ? area.y + area.height : canvasHeight;

    for (let i = 0; i < count; i++) {
      result.push({
        x: minX + random() * (maxX - minX),
        y: minY + random() * (maxY - minY),
        baseSize: size * (0.6 + random() * 0.8),
        color: colors[Math.floor(random() * colors.length)],
        twinkleSpeed: (0.05 + random() * 0.08) * speed,
        phase: random() * Math.PI * 2,
      });
    }
    return result;
  }, [seed, colors, count, size, speed, area, canvasWidth, canvasHeight]);

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {sparkles.map((s, idx) => {
        const factor = (Math.sin(frame * s.twinkleSpeed + s.phase) + 1) / 2; // 0..1
        const scale = 0.2 + factor * 0.8;
        const opacity = 0.2 + factor * 0.8;

        return (
          <div
            key={idx}
            style={{
              position: "absolute",
              left: `${s.x}px`,
              top: `${s.y}px`,
              width: `${s.baseSize}px`,
              height: `${s.baseSize}px`,
              transform: `translate(-50%, -50%) scale(${scale})`,
              opacity,
            }}
          >
            <svg viewBox="0 0 24 24" width="100%" height="100%">
              <path
                d="M12 0L14 9L23 12L14 15L12 24L10 15L1 12L10 9Z"
                fill={s.color}
              />
            </svg>
          </div>
        );
      })}
    </div>
  );
};
