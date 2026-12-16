import React from "react";
import type { CardElement as CardElementType, ReelElement } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";

type Props = {
  element: CardElementType;
  canvasWidth: number;
  canvasHeight: number;
  renderChild: (child: ReelElement) => React.ReactNode;
};

function hexToRgba(hex: string, alpha: number): string {
  if (hex.startsWith("#")) {
    let clean = hex.slice(1);
    if (clean.length === 3) {
      clean = clean.split("").map((c) => c + c).join("");
    }
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return hex;
}

export const CardElement: React.FC<Props> = ({ element, canvasWidth, canvasHeight, renderChild }) => {
  const width = element.width ? parseCoordinate(element.width, canvasWidth, 900) : undefined;
  const height = element.height ? parseCoordinate(element.height, canvasHeight, 200) : undefined;

  const {
    backgroundColor = "rgba(255, 255, 255, 0.12)",
    fill,
    backgroundGradient,
    borderRadius = 16,
    radius,
    border,
    shadow,
    padding = 20,
    accentStripe,
    elements = [],
  } = element;

  let background = fill || backgroundColor;
  if (backgroundGradient && backgroundGradient.stops.length >= 2) {
    const stopsStr = backgroundGradient.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(", ");
    background = `linear-gradient(${backgroundGradient.angle ?? 90}deg, ${stopsStr})`;
  }

  const effectiveRadius = radius ?? borderRadius;
  const borderStr = border ? `${border.width}px solid ${border.color}` : undefined;

  let shadowColor = shadow?.color;
  if (shadow?.opacity !== undefined && shadowColor) {
    shadowColor = hexToRgba(shadowColor, shadow.opacity);
  }

  const boxShadow = shadow
    ? `${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadowColor}`
    : "0 8px 32px rgba(0, 0, 0, 0.25)";

  return (
    <div
      style={{
        width: width ? `${width}px` : "auto",
        height: height ? `${height}px` : "auto",
        background,
        borderRadius: `${effectiveRadius}px`,
        border: borderStr,
        boxShadow,
        padding: `${padding}px`,
        position: "relative",
        boxSizing: "border-box",
        overflow: "visible",
      }}
    >
      {accentStripe && accentStripe.width > 0 && (
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: `${accentStripe.width}px`,
            backgroundColor: accentStripe.color,
            borderTopLeftRadius: `${effectiveRadius}px`,
            borderBottomLeftRadius: `${effectiveRadius}px`,
          }}
        />
      )}
      {elements.map((child, idx) => (
        <React.Fragment key={child.id ?? idx}>{renderChild(child)}</React.Fragment>
      ))}
    </div>
  );
};
