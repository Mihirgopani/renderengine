import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { z } from "zod";
import type { MandalaElementSchema } from "../../schema/reel.js";

type Props = {
  element: z.infer<typeof MandalaElementSchema>;
};

export const MandalaEffect: React.FC<Props> = ({ element }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const {
    colors = ["#FFD700", "#FFFFFF44"],
    size = 600,
    opacity = 0.4,
    rotationSpeed = 10,
    rotationDegreesPerSecond,
    petals = 12,
  } = element;

  const speed = rotationDegreesPerSecond ?? rotationSpeed;
  const currentRotation = ((frame / fps) * speed) % 360;

  const primaryColor = colors[0] ?? "#FFD700";
  const secondaryColor = colors[1] ?? "#FFFFFF44";

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        opacity,
        transform: `rotate(${currentRotation}deg)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <svg viewBox="0 0 400 400" width="100%" height="100%">
        {/* Concentric rings */}
        <circle cx="200" cy="200" r="180" fill="none" stroke={secondaryColor} strokeWidth="2" strokeDasharray="4 6" />
        <circle cx="200" cy="200" r="150" fill="none" stroke={primaryColor} strokeWidth="3" />
        <circle cx="200" cy="200" r="100" fill="none" stroke={secondaryColor} strokeWidth="2" />
        <circle cx="200" cy="200" r="50" fill="none" stroke={primaryColor} strokeWidth="3" />

        {/* Petals */}
        {Array.from({ length: petals }).map((_, i) => {
          const rot = (i * 360) / petals;
          return (
            <g key={i} transform={`rotate(${rot} 200 200)`}>
              <path
                d="M 200 60 C 230 110, 230 150, 200 200 C 170 150, 170 110, 200 60 Z"
                fill="none"
                stroke={primaryColor}
                strokeWidth="2.5"
              />
              <circle cx="200" cy="100" r="5" fill={primaryColor} />
            </g>
          );
        })}

        {/* Inner star / flower */}
        {Array.from({ length: petals }).map((_, i) => {
          const rot = (i * 360) / petals + 360 / (petals * 2);
          return (
            <g key={`inner-${i}`} transform={`rotate(${rot} 200 200)`}>
              <path
                d="M 200 120 C 215 150, 215 170, 200 200 C 185 170, 185 150, 200 120 Z"
                fill="none"
                stroke={secondaryColor}
                strokeWidth="2"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
