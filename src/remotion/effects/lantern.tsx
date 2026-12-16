import React from "react";
import { useCurrentFrame } from "remotion";
import type { z } from "zod";
import type { LanternElementSchema } from "../../schema/reel.js";

type Props = {
  element: z.infer<typeof LanternElementSchema>;
};

export const LanternEffect: React.FC<Props> = ({ element }) => {
  const frame = useCurrentFrame();
  const { count = 3, swingIntensity = 0.2, swingDegrees, phase = 0, color = "#FF4500", size = 90 } = element;
  const maxSwing = swingDegrees ?? swingIntensity * 25;

  return (
    <div style={{ display: "flex", gap: "60px", justifyContent: "center" }}>
      {Array.from({ length: count }).map((_, i) => {
        const swing = Math.sin((frame / 30) * 3 + phase + i * 1.5) * maxSwing; // degrees
        return (
          <div
            key={i}
            style={{
              width: `${size}px`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              transform: `rotate(${swing}deg)`,
              transformOrigin: "top center",
            }}
          >
            {/* Hanging thread */}
            <div style={{ width: "2px", height: "40px", backgroundColor: "#FFD700" }} />
            {/* Lantern Body */}
            <svg viewBox="0 0 100 120" width={size} height={size * 1.2}>
              {/* Top cap */}
              <polygon points="30,10 70,10 80,25 20,25" fill="#FFD700" />
              {/* Main octagon body */}
              <polygon points="20,25 80,25 95,65 5,65" fill={color} opacity="0.9" />
              <polygon points="5,65 95,65 80,100 20,100" fill={color} />
              {/* Inner glow window */}
              <polygon points="30,40 70,40 80,75 20,75" fill="#FFE082" />
              {/* Hanging tassels */}
              <line x1="25" y1="100" x2="25" y2="120" stroke="#FFD700" strokeWidth="2" />
              <line x1="50" y1="100" x2="50" y2="125" stroke="#FFD700" strokeWidth="2.5" />
              <line x1="75" y1="100" x2="75" y2="120" stroke="#FFD700" strokeWidth="2" />
            </svg>
          </div>
        );
      })}
    </div>
  );
};
