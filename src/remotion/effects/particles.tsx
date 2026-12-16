import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import type { z } from "zod";
import type { ParticlesElementSchema } from "../../schema/reel.js";
import { mulberry32 } from "./prng.js";

type Props = {
  element: z.infer<typeof ParticlesElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
};

export const ParticlesEffect: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const frame = useCurrentFrame();
  const { particleType = "petals", count = 40, seed = 12, speed = 1, colors = ["#FFD700", "#FF69B4", "#FFFFFF"] } = element;

  const items = useMemo(() => {
    const random = mulberry32(seed);
    const result = [];
    for (let i = 0; i < count; i++) {
      result.push({
        x: random() * canvasWidth,
        yOffset: random() * canvasHeight,
        fallSpeed: (1.5 + random() * 3) * speed,
        driftSpeed: 0.03 + random() * 0.04,
        size: particleType === "petals" ? 14 + random() * 10 : 4 + random() * 6,
        color: colors[Math.floor(random() * colors.length)],
        rotationSpeed: (random() - 0.5) * 6,
        swayAmp: 15 + random() * 25,
      });
    }
    return result;
  }, [particleType, count, seed, speed, colors, canvasWidth, canvasHeight]);

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      {items.map((it, idx) => {
        const totalY = (it.yOffset + frame * it.fallSpeed) % (canvasHeight + 40);
        const y = totalY - 40;
        const x = it.x + Math.sin(frame * it.driftSpeed + idx) * it.swayAmp;
        const rot = (frame * it.rotationSpeed) % 360;

        if (particleType === "petals") {
          return (
            <div
              key={idx}
              style={{
                position: "absolute",
                left: `${x}px`,
                top: `${y}px`,
                width: `${it.size}px`,
                height: `${it.size * 1.4}px`,
                backgroundColor: it.color,
                borderRadius: "50% 0 50% 50%",
                transform: `rotate(${rot}deg)`,
                opacity: 0.85,
              }}
            />
          );
        }

        // snow or dust
        return (
          <div
            key={idx}
            style={{
              position: "absolute",
              left: `${x}px`,
              top: `${y}px`,
              width: `${it.size}px`,
              height: `${it.size}px`,
              backgroundColor: it.color,
              borderRadius: "50%",
              opacity: 0.7,
              boxShadow: `0 0 4px ${it.color}`,
            }}
          />
        );
      })}
    </div>
  );
};
