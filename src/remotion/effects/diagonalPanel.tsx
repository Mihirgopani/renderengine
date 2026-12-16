import React from "react";
import type { z } from "zod";
import type { DiagonalPanelElementSchema, RibbonElementSchema } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";

type DiagonalProps = {
  element: z.infer<typeof DiagonalPanelElementSchema>;
  canvasWidth?: number;
  canvasHeight?: number;
};

export const DiagonalPanelEffect: React.FC<DiagonalProps> = ({
  element,
  canvasWidth = 1080,
  canvasHeight = 1920,
}) => {
  const {
    color = "#780014",
    fill,
    points,
    edgeStripe,
    angle = -12,
    panelWidth = 1200,
    panelHeight = 400,
    stripeColor = "#FFD700",
    stripeWidth = 6,
  } = element;

  // If points are provided, render an SVG polygon with optional edge stripe
  if (points && points.length >= 3) {
    const gradId = `diag-grad-${element.id}`;
    let fillValue = color;
    let gradientEl: React.ReactNode = null;

    if (fill && typeof fill === "object" && "from" in fill && "to" in fill) {
      fillValue = `url(#${gradId})`;
      gradientEl = (
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fill.from} />
            <stop offset="100%" stopColor={fill.to} />
          </linearGradient>
        </defs>
      );
    } else if (typeof fill === "string") {
      fillValue = fill;
    }

    const svgPoints = points.map(([px, py]) => `${px},${py}`).join(" ");

    return (
      <svg
        width={canvasWidth}
        height={canvasHeight}
        viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          overflow: "visible",
          pointerEvents: "none",
        }}
      >
        {gradientEl}
        <polygon points={svgPoints} fill={fillValue} />
        {edgeStripe && edgeStripe.width > 0 && points.length >= 2 && (
          <line
            x1={points[0][0]}
            y1={points[0][1]}
            x2={points[1][0]}
            y2={points[1][1]}
            stroke={edgeStripe.color}
            strokeWidth={edgeStripe.width}
          />
        )}
      </svg>
    );
  }

  // Fallback rotated rectangular panel
  return (
    <div
      style={{
        width: `${panelWidth}px`,
        height: `${panelHeight}px`,
        backgroundColor: typeof fill === "string" ? fill : color,
        transform: `rotate(${angle}deg)`,
        position: "relative",
        boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
      }}
    >
      {stripeColor && stripeWidth > 0 && (
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: `${stripeWidth}px`,
            backgroundColor: stripeColor,
          }}
        />
      )}
    </div>
  );
};

type RibbonProps = {
  element: z.infer<typeof RibbonElementSchema>;
  canvasWidth: number;
  canvasHeight?: number;
};

export const RibbonEffect: React.FC<RibbonProps> = ({ element, canvasWidth, canvasHeight = 1920 }) => {
  const { colors = ["#D4AF37", "#780014"], ribbonHeight = 80, angle = 0 } = element;

  const w = element.width ? parseCoordinate(element.width, canvasWidth, canvasWidth * 1.5) : canvasWidth * 1.5;
  const h = element.height ? parseCoordinate(element.height, canvasHeight, ribbonHeight) : ribbonHeight;

  const gradientStops = colors
    .map((c, i) => `${c} ${(i / Math.max(1, colors.length - 1)) * 100}%`)
    .join(", ");

  return (
    <div
      style={{
        width: `${w}px`,
        height: `${h}px`,
        background: `linear-gradient(90deg, ${gradientStops})`,
        transform: `rotate(${angle}deg)`,
        boxShadow: "0 4px 15px rgba(0,0,0,0.3)",
      }}
    />
  );
};
