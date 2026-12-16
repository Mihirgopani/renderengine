import React from "react";
import type { z } from "zod";
import type { ShapeElementSchema } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";

type Props = {
  element: z.infer<typeof ShapeElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
};

export const ShapeElement: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const width = parseCoordinate(element.width, canvasWidth, 100);
  const height = parseCoordinate(element.height, canvasHeight, 100);

  const { shapeType, shape, fill, fillGradient, stroke, borderRadius, points, clip } = element;
  const effectiveShape = shape ?? shapeType ?? "rectangle";

  let background = fill ?? "transparent";
  if (fillGradient && fillGradient.stops.length >= 2) {
    const stopsStr = fillGradient.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(", ");
    if (fillGradient.type === "radial") {
      background = `radial-gradient(circle, ${stopsStr})`;
    } else {
      background = `linear-gradient(${fillGradient.angle ?? 90}deg, ${stopsStr})`;
    }
  }

  const border = stroke ? `${stroke.width}px solid ${stroke.color}` : undefined;

  if (effectiveShape === "swastik") {
    const strokeCol = fill ?? stroke?.color ?? "#FFFFFF";
    return (
      <svg width={width} height={height} viewBox="0 0 100 100" style={{ overflow: "visible" }}>
        {/* Main Cross */}
        <line x1="50" y1="12" x2="50" y2="88" stroke={strokeCol} strokeWidth="10" strokeLinecap="square" />
        <line x1="12" y1="50" x2="88" y2="50" stroke={strokeCol} strokeWidth="10" strokeLinecap="square" />
        {/* 4 Clockwise Bent Arms */}
        <line x1="50" y1="12" x2="88" y2="12" stroke={strokeCol} strokeWidth="10" strokeLinecap="square" />
        <line x1="88" y1="50" x2="88" y2="88" stroke={strokeCol} strokeWidth="10" strokeLinecap="square" />
        <line x1="50" y1="88" x2="12" y2="88" stroke={strokeCol} strokeWidth="10" strokeLinecap="square" />
        <line x1="12" y1="50" x2="12" y2="12" stroke={strokeCol} strokeWidth="10" strokeLinecap="square" />
        {/* 4 Quadrant Dots */}
        <circle cx="31" cy="31" r="4.5" fill={strokeCol} />
        <circle cx="69" cy="31" r="4.5" fill={strokeCol} />
        <circle cx="69" cy="69" r="4.5" fill={strokeCol} />
        <circle cx="31" cy="69" r="4.5" fill={strokeCol} />
      </svg>
    );
  }

  if (effectiveShape === "circle") {
    const diameter = Math.min(width, height);
    return (
      <div
        style={{
          width: `${diameter}px`,
          height: `${diameter}px`,
          borderRadius: "50%",
          background,
          border,
          overflow: clip ? "hidden" : "visible",
        }}
      />
    );
  }

  if (effectiveShape === "polygon" && points && points.length > 2) {
    const svgPoints = points.map(([px, py]) => `${px},${py}`).join(" ");
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <polygon
          points={svgPoints}
          fill={fill ?? "#FFFFFF"}
          stroke={stroke?.color}
          strokeWidth={stroke?.width ?? 0}
        />
      </svg>
    );
  }

  if (effectiveShape === "line" && points && points.length >= 2) {
    const [p1, p2] = points;
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <line
          x1={p1[0]}
          y1={p1[1]}
          x2={p2[0]}
          y2={p2[1]}
          stroke={stroke?.color ?? fill ?? "#FFFFFF"}
          strokeWidth={stroke?.width ?? 2}
        />
      </svg>
    );
  }

  // rectangle or roundedRectangle
  const radius = effectiveShape === "roundedRectangle" ? Math.max(borderRadius, 12) : borderRadius;
  return (
    <div
      style={{
        width: `${width}px`,
        height: `${height}px`,
        borderRadius: `${radius}px`,
        background,
        border,
        overflow: clip ? "hidden" : "visible",
      }}
    />
  );
};
