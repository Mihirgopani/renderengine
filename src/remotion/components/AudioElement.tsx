import React from "react";
import { Audio as RemotionAudio, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { z } from "zod";
import type { AudioElementSchema, AudioTrackSchema } from "../../schema/reel.js";

type Props = {
  element: z.infer<typeof AudioElementSchema> | z.infer<typeof AudioTrackSchema>;
  durationInFrames?: number;
};

export const AudioElement: React.FC<Props> = ({ element, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const volume = element.volume ?? 1;
  const fadeInFrames = Math.round((element.fadeInSeconds ?? 0) * fps);
  const fadeOutFrames = Math.round((element.fadeOutSeconds ?? 0) * fps);
  const totalFrames = durationInFrames ?? 300;

  let currentVolume = volume;

  if (fadeInFrames > 0 && frame < fadeInFrames) {
    currentVolume = interpolate(frame, [0, fadeInFrames], [0, volume], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  } else if (fadeOutFrames > 0 && frame > totalFrames - fadeOutFrames) {
    currentVolume = interpolate(frame, [totalFrames - fadeOutFrames, totalFrames], [volume, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  }

  const startFromFrame = Math.round((element.trimStart ?? 0) * fps);
  const endAtFrame = element.trimEnd ? Math.round(element.trimEnd * fps) : undefined;

  return (
    <RemotionAudio
      src={element.src}
      volume={currentVolume}
      startFrom={startFromFrame}
      endAt={endAtFrame}
    />
  );
};
