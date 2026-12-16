import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { z } from "zod";
import type { FireworksElementSchema } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";
import { mulberry32 } from "./prng.js";

type Props = {
  element: z.infer<typeof FireworksElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
};

export const FireworksEffect: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentSec = frame / fps;
  const { seed = 42, colors = ["#FFD700", "#FF4500", "#00FFFF", "#FF1493"], count = 12, bursts: explicitBursts } = element;

  // 1. If explicit bursts are provided
  const configuredBursts = useMemo(() => {
    if (!explicitBursts || explicitBursts.length === 0) return null;
    return explicitBursts.map((b, bi) => {
      const cx = parseCoordinate(b.x, canvasWidth, canvasWidth * 0.5);
      const cy = parseCoordinate(b.y, canvasHeight, canvasHeight * 0.5);
      const burstColors = b.colors || (b.color ? [b.color] : colors);
      const random = mulberry32(seed + bi * 100);
      const particleCount = count || 12;
      const particles = [];
      for (let p = 0; p < particleCount; p++) {
        const angle = random() * Math.PI * 2;
        const speed = 3 + random() * 7;
        const color = burstColors[Math.floor(random() * burstColors.length)];
        const size = 3 + random() * 5;
        particles.push({ angle, speed, color, size });
      }
      return { cx, cy, at: b.at, duration: 1.2, particles };
    });
  }, [explicitBursts, seed, colors, count, canvasWidth, canvasHeight]);

  // 2. Fallback periodic loop bursts
  const fallbackBursts = useMemo(() => {
    if (explicitBursts && explicitBursts.length > 0) return [];
    const random = mulberry32(seed);
    const result = [];
    const numBursts = 4;
    for (let b = 0; b < numBursts; b++) {
      const cx = canvasWidth * (0.2 + random() * 0.6);
      const cy = canvasHeight * (0.15 + random() * 0.4);
      const startFrame = Math.floor(random() * 40) + b * 25;
      const duration = 30;
      const particles = [];
      for (let p = 0; p < count; p++) {
        const angle = random() * Math.PI * 2;
        const speed = 4 + random() * 8;
        const color = colors[Math.floor(random() * colors.length)];
        const size = 3 + random() * 5;
        particles.push({ angle, speed, color, size });
      }
      result.push({ cx, cy, startFrame, duration, particles });
    }
    return result;
  }, [explicitBursts, seed, colors, count, canvasWidth, canvasHeight]);

  if (configuredBursts) {
    return (
      <div style={{ position: "absolute", inset: 0, width: `${canvasWidth}px`, height: `${canvasHeight}px`, pointerEvents: "none", overflow: "visible" }}>
        {configuredBursts.map((burst, bi) => {
          const elapsed = currentSec - burst.at;
          if (elapsed < 0 || elapsed > burst.duration) return null;

          const progress = elapsed / burst.duration;
          const opacity = 1 - progress;
          const elapsedFrames = elapsed * fps;

          return (
            <React.Fragment key={bi}>
              {burst.particles.map((p, pi) => {
                const dist = p.speed * elapsedFrames;
                const gravity = 0.12 * elapsedFrames * elapsedFrames;
                const x = burst.cx + Math.cos(p.angle) * dist;
                const y = burst.cy + Math.sin(p.angle) * dist + gravity;

                return (
                  <div
                    key={pi}
                    style={{
                      position: "absolute",
                      left: `${x}px`,
                      top: `${y}px`,
                      width: `${p.size}px`,
                      height: `${p.size}px`,
                      borderRadius: "50%",
                      backgroundColor: p.color,
                      opacity,
                      boxShadow: `0 0 6px ${p.color}`,
                      transform: "translate(-50%, -50%)",
                    }}
                  />
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  return (
    <div style={{ position: "absolute", inset: 0, width: `${canvasWidth}px`, height: `${canvasHeight}px`, pointerEvents: "none", overflow: "visible" }}>
      {fallbackBursts.map((burst, bi) => {
        const loopFrame = frame % 120;
        const elapsed = loopFrame - burst.startFrame;
        if (elapsed < 0 || elapsed > burst.duration) return null;

        const progress = elapsed / burst.duration;
        const opacity = 1 - progress;

        return (
          <React.Fragment key={bi}>
            {burst.particles.map((p, pi) => {
              const dist = p.speed * elapsed;
              const gravity = 0.15 * elapsed * elapsed;
              const x = burst.cx + Math.cos(p.angle) * dist;
              const y = burst.cy + Math.sin(p.angle) * dist + gravity;

              return (
                <div
                  key={pi}
                  style={{
                    position: "absolute",
                    left: `${x}px`,
                    top: `${y}px`,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    borderRadius: "50%",
                    backgroundColor: p.color,
                    opacity,
                    boxShadow: `0 0 6px ${p.color}`,
                    transform: "translate(-50%, -50%)",
                  }}
                />
              );
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
};
