import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import type { z } from "zod";
import type { ConfettiElementSchema } from "../../schema/reel.js";
import { mulberry32 } from "./prng.js";

type Props = {
  element: z.infer<typeof ConfettiElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
};

export const ConfettiEffect: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const frame = useCurrentFrame();
  const { seed = 77, colors = ["#FFD700", "#FF4500", "#32CD32", "#1E90FF", "#FF1493"], count = 70, speed = 1 } = element;

  const pieces = useMemo(() => {
    const random = mulberry32(seed);
    const result = [];
    for (let i = 0; i < count; i++) {
      result.push({
        x: random() * canvasWidth,
        yOffset: random() * canvasHeight,
        fallSpeed: (2 + random() * 4) * speed,
        rotSpeed: (random() - 0.5) * 10,
        color: colors[Math.floor(random() * colors.length)],
        width: 8 + random() * 8,
        height: 12 + random() * 12,
        wobbleSpeed: 0.05 + random() * 0.05,
      });
    }
    return result;
  }, [seed, colors, count, speed, canvasWidth, canvasHeight]);

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      {pieces.map((p, idx) => {
        const totalY = (p.yOffset + frame * p.fallSpeed) % (canvasHeight + 50);
        const y = totalY - 50;
        const wobbleX = Math.sin(frame * p.wobbleSpeed + idx) * 20;
        const currentRot = (frame * p.rotSpeed) % 360;

        return (
          <div
            key={idx}
            style={{
              position: "absolute",
              left: `${p.x + wobbleX}px`,
              top: `${y}px`,
              width: `${p.width}px`,
              height: `${p.height}px`,
              backgroundColor: p.color,
              transform: `rotate(${currentRot}deg)`,
              borderRadius: "2px",
              opacity: 0.9,
            }}
          />
        );
      })}
    </div>
  );
};
