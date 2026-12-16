import React from "react";
import type { z } from "zod";
import type { ChipElementSchema } from "../../schema/reel.js";
import { measureTextWidth } from "../fonts.js";

type Props = {
  element: z.infer<typeof ChipElementSchema>;
};

export const ChipElement: React.FC<Props> = ({ element }) => {
  const { text, icon, style } = element;

  const textColor = style.color || style.textColor || "#FFFFFF";
  const bgColor = style.background || style.backgroundColor || "#FFFFFF22";
  const fontFamily = style.fontFamily || "Noto Sans Gujarati";
  const fontWeight = style.fontWeight || 700;
  const paddingX = style.paddingX ?? 24;
  const paddingY = style.paddingY ?? 10;
  const borderWidth = style.borderWidth ?? 0;
  const initialFontSize = style.fontSize ?? 28;

  // Auto-shrink font size if chip exceeds maxWidth
  let fittedFontSize = initialFontSize;
  let measuredTextWidth = measureTextWidth(text, fontFamily, fontWeight, initialFontSize);

  const maxWidth = typeof style.maxWidth === "number"
    ? style.maxWidth
    : typeof style.maxWidth === "string"
    ? parseFloat(style.maxWidth)
    : undefined;

  if (maxWidth) {
    const availableTextWidth = maxWidth - 2 * paddingX - 2 * borderWidth;
    if (availableTextWidth > 0 && measuredTextWidth > availableTextWidth) {
      const scale = availableTextWidth / measuredTextWidth;
      fittedFontSize = Math.max(14, Math.floor(initialFontSize * scale));
      measuredTextWidth = measureTextWidth(text, fontFamily, fontWeight, fittedFontSize);
    }
  }

  // Chip width = measured text width + 2*paddingX + 2*borderWidth
  const chipWidth = Math.ceil(measuredTextWidth + 2 * paddingX + 2 * borderWidth);

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: `${chipWidth}px`,
        boxSizing: "border-box",
        backgroundColor: bgColor,
        border: borderWidth > 0 && style.borderColor ? `${borderWidth}px solid ${style.borderColor}` : undefined,
        borderRadius: `${style.borderRadius ?? 24}px`,
        padding: `${paddingY}px ${paddingX}px`,
        overflow: "visible",
        whiteSpace: "nowrap",
        boxShadow: "0 4px 14px rgba(0,0,0,0.25)",
      }}
    >
      {icon && <span style={{ marginRight: "10px", overflow: "visible" }}>{icon}</span>}
      <span
        style={{
          color: textColor,
          fontFamily: `"${fontFamily}", sans-serif`,
          fontSize: `${fittedFontSize}px`,
          fontWeight: fontWeight as any,
          whiteSpace: "nowrap",
          overflow: "visible",
          lineHeight: 1.3,
          display: "inline-block",
        }}
      >
        {text}
      </span>
    </div>
  );
};
