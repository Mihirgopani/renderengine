import React from "react";
import { Img } from "remotion";
import type { z } from "zod";
import type { CutoutPhotoElementSchema } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";

type Props = {
  element: z.infer<typeof CutoutPhotoElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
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

export const CutoutPhotoElement: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const width = parseCoordinate(element.width, canvasWidth, 500);
  const height = element.height ? parseCoordinate(element.height, canvasHeight, 700) : undefined;

  const { outline, glow, shadow, edgeFade, edgeFadePx } = element;
  const src = element.src || element.assetId || "";

  const filters: string[] = [];

  // 1. Outline effect: tight 8-directional stroke with zero blur
  if (outline && outline.width > 0) {
    const w = outline.width;
    const c = outline.color;
    const diag = Math.max(1, Math.round(w * 0.707));
    filters.push(
      `drop-shadow(${w}px 0 0 ${c})`,
      `drop-shadow(-${w}px 0 0 ${c})`,
      `drop-shadow(0 ${w}px 0 ${c})`,
      `drop-shadow(0 -${w}px 0 ${c})`,
      `drop-shadow(${diag}px ${diag}px 0 ${c})`,
      `drop-shadow(-${diag}px ${diag}px 0 ${c})`,
      `drop-shadow(${diag}px -${diag}px 0 ${c})`,
      `drop-shadow(-${diag}px -${diag}px 0 ${c})`
    );
  }

  // 2. Glow
  if (glow) {
    filters.push(`drop-shadow(0 0 ${glow.blur}px ${glow.color})`);
  }

  // 3. Drop shadow
  if (shadow) {
    let shadowColor = shadow.color;
    if (shadow.opacity !== undefined && shadowColor) {
      shadowColor = hexToRgba(shadowColor, shadow.opacity);
    }
    filters.push(`drop-shadow(${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadowColor})`);
  }

  // 4. Edge fade (gradient mask applied only to the inner image)
  let maskImage: string | undefined = undefined;
  const fadeSize = edgeFadePx ?? (edgeFade && edgeFade.direction !== "none" ? edgeFade.size : 0);
  if (fadeSize > 0) {
    maskImage = `linear-gradient(to bottom, rgba(0,0,0,1) calc(100% - ${fadeSize}px), rgba(0,0,0,0) 100%)`;
  }

  return (
    <div
      style={{
        width: `${width}px`,
        height: height ? `${height}px` : "auto",
        display: "inline-block",
        overflow: "visible",
        filter: filters.length > 0 ? filters.join(" ") : undefined,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          WebkitMaskImage: maskImage,
          maskImage,
          overflow: "visible",
        }}
      >
        <Img
          src={src}
          style={{
            width: "100%",
            height: height ? "100%" : "auto",
            objectFit: height ? "contain" : undefined,
            objectPosition: "bottom center",
            display: "block",
          }}
        />
      </div>
    </div>
  );
};
