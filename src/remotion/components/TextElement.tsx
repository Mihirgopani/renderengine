import React from "react";
import type { z } from "zod";
import type { TextElementSchema } from "../../schema/reel.js";
import { measureTextWidth } from "../fonts.js";

type Props = {
  element: z.infer<typeof TextElementSchema>;
  typewriterProgress?: number;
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

export const TextElement: React.FC<Props> = ({ element, typewriterProgress = 1 }) => {
  const { text, style } = element;
  const fontFamily = style.fontFamily || "Noto Sans Gujarati";
  const fontWeight = style.fontWeight || 700;
  const initialFontSize = style.fontSize || 48;

  // Fit text to maxWidth if needed by auto-shrinking font size
  let fittedFontSize = initialFontSize;
  if (style.maxWidth && text) {
    const measuredWidth = measureTextWidth(text, fontFamily, fontWeight, initialFontSize);
    if (measuredWidth > style.maxWidth) {
      const scale = style.maxWidth / measuredWidth;
      fittedFontSize = Math.max(16, Math.floor(initialFontSize * scale));
    }
  }

  let displayText = text;
  if (typewriterProgress < 1) {
    const charsToShow = Math.floor(text.length * Math.max(0, Math.min(1, typewriterProgress)));
    displayText = text.slice(0, charsToShow);
  }

  const textStyle: React.CSSProperties = {
    fontFamily: `"${fontFamily}", sans-serif`,
    fontSize: `${fittedFontSize}px`,
    fontWeight: fontWeight as any,
    fontStyle: style.fontStyle ?? "normal",
    color: style.color ?? "#FFFFFF",
    textAlign: style.align ?? "center",
    textTransform: style.textTransform ?? "none",
    lineHeight: style.lineHeight ?? 1.25,
    letterSpacing: style.letterSpacing !== undefined ? `${style.letterSpacing}px` : undefined,
    whiteSpace: text.includes("\n") ? "pre-line" : "nowrap",
    textRendering: "optimizeLegibility",
    WebkitFontSmoothing: "antialiased",
    overflow: "visible",
    display: "inline-block",
  };

  if (style.shadow) {
    let shadowColor = style.shadow.color;
    if (style.shadow.opacity !== undefined && shadowColor) {
      shadowColor = hexToRgba(shadowColor, style.shadow.opacity);
    }
    textStyle.textShadow = `${style.shadow.x}px ${style.shadow.y}px ${style.shadow.blur}px ${shadowColor}`;
  }

  if (style.stroke) {
    (textStyle as any).WebkitTextStroke = `${style.stroke.width}px ${style.stroke.color}`;
  }

  if (style.gradient && style.gradient.colors.length >= 2) {
    const angle = style.gradient.angle ?? 90;
    const gradientStr = `linear-gradient(${angle}deg, ${style.gradient.colors.join(", ")})`;
    textStyle.backgroundImage = gradientStr;
    (textStyle as any).WebkitBackgroundClip = "text";
    (textStyle as any).WebkitTextFillColor = "transparent";
  }

  return (
    <div
      style={{
        display: "inline-block",
        whiteSpace: text.includes("\n") ? "pre-line" : "nowrap",
        overflow: "visible",
        textAlign: style.align ?? "center",
      }}
    >
      <span style={textStyle}>{displayText}</span>
    </div>
  );
};
