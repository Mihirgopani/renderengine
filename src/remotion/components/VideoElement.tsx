import React from "react";
import { OffthreadVideo, staticFile } from "remotion";
import type { z } from "zod";
import type { VideoElementSchema } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";

type Props = {
  element: z.infer<typeof VideoElementSchema>;
  canvasWidth: number;
  canvasHeight: number;
};

export const VideoElement: React.FC<Props> = ({ element, canvasWidth, canvasHeight }) => {
  const width = parseCoordinate(element.width, canvasWidth, canvasWidth);
  const height = parseCoordinate(element.height, canvasHeight, canvasHeight);

  const { src, objectFit, muted = true } = element;

  return (
    <div
      style={{
        width: `${width}px`,
        height: `${height}px`,
        overflow: "hidden",
      }}
    >
      <OffthreadVideo
        src={src}
        muted={muted}
        style={{
          width: "100%",
          height: "100%",
          objectFit,
        }}
      />
    </div>
  );
};
