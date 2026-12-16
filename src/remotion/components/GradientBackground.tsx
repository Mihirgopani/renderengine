import React from "react";
import { useCurrentFrame } from "remotion";
import type { z } from "zod";
import type { GradientBackgroundElementSchema } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";

type Props = {
  element: z.infer<typeof GradientBackgroundElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
};

export const GradientBackground: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const frame = useCurrentFrame();
  const width = parseCoordinate(element.width, canvasWidth, canvasWidth);
  const height = parseCoordinate(element.height, canvasHeight, canvasHeight);

  const { gradientType, angle = 180, stops, animated } = element;

  let currentAngle = angle;
  if (animated) {
    currentAngle = (angle + frame * 0.5) % 360;
  }

  const stopsStr = stops.map((s) => `${s.color} ${s.offset * 100}%`).join(", ");
  const background =
    gradientType === "radial"
      ? `radial-gradient(circle at 50% 50%, ${stopsStr})`
      : `linear-gradient(${currentAngle}deg, ${stopsStr})`;

  return (
    <div
      style={{
        width: `${width}px`,
        height: `${height}px`,
        background,
        position: "absolute",
        top: 0,
        left: 0,
      }}
    />
  );
};
