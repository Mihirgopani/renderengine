import React from "react";
import { useCurrentFrame } from "remotion";
import type { z } from "zod";
import type { FlagWaveElementSchema } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";

type Props = {
  element: z.infer<typeof FlagWaveElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
};

export const FlagWaveEffect: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const frame = useCurrentFrame();
  const width = parseCoordinate(element.width, canvasWidth, 240);
  const height = parseCoordinate(element.height, canvasHeight, 160);

  const { colors = ["#FF9933", "#FFFFFF", "#128807"], waveSpeed = 2, waveAmplitude = 15 } = element;
  const stripeHeight = height / colors.length;

  return (
    <div style={{ width: `${width}px`, height: `${height}px`, overflow: "hidden" }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {colors.map((col, idx) => {
          const y0 = idx * stripeHeight;
          const y1 = (idx + 1) * stripeHeight;
          const phase = (frame / 30) * waveSpeed * Math.PI * 2;
          const wave0 = Math.sin(phase) * waveAmplitude;
          const wave1 = Math.sin(phase + Math.PI / 2) * waveAmplitude;

          const pathD = `
            M 0 ${y0}
            Q ${width * 0.5} ${y0 + wave0} ${width} ${y0 + wave1}
            L ${width} ${y1 + wave1}
            Q ${width * 0.5} ${y1 + wave0} 0 ${y1}
            Z
          `;

          return <path key={idx} d={pathD} fill={col} />;
        })}
      </svg>
    </div>
  );
};
