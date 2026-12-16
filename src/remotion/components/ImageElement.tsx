import React from "react";
import { Img } from "remotion";
import type { z } from "zod";
import type { ImageElementSchema } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";

type Props = {
  element: z.infer<typeof ImageElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
};

export const ImageElement: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const width = parseCoordinate(element.width, canvasWidth, 300);
  const height = parseCoordinate(element.height, canvasHeight, 300);

  const { objectFit, borderRadius, shadow, mask } = element;
  const src = element.src || element.assetId || "";

  const style: React.CSSProperties = {
    width: `${width}px`,
    height: `${height}px`,
    objectFit,
    borderRadius: borderRadius ? `${borderRadius}px` : undefined,
    maskImage: mask ? `url(${mask})` : undefined,
    WebkitMaskImage: mask ? `url(${mask})` : undefined,
  };

  if (shadow) {
    style.filter = `drop-shadow(${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.color})`;
  }

  return <Img src={src} style={style} />;
};
