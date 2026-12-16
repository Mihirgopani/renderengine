import React from "react";
import { Composition } from "remotion";
import { ReelSpecSchema, type ReelSpec } from "../schema/reel.js";
import { computeSceneTimings, Reel } from "./Reel.js";

export function calculateReelMetadata({ props }: { props: ReelSpec }) {
  const fps = props.canvas?.fps ?? 30;
  const width = props.canvas?.width ?? 1080;
  const height = props.canvas?.height ?? 1920;

  // Compute scene frames
  const sceneTimings = computeSceneTimings(props.scenes ?? [], fps);
  let maxSceneFrame = 0;
  for (const st of sceneTimings) {
    const endFrame = st.fromFrame + st.durationInFrames;
    if (endFrame > maxSceneFrame) {
      maxSceneFrame = endFrame;
    }
  }

  // Audio track ends
  let maxAudioFrame = 0;
  for (const track of props.audio ?? []) {
    const startSec = track.start ?? 0;
    const durSec = track.trimEnd ? track.trimEnd - (track.trimStart ?? 0) : 0;
    const endFrame = Math.round((startSec + durSec) * fps);
    if (endFrame > maxAudioFrame) {
      maxAudioFrame = endFrame;
    }
  }

  const durationInFrames = Math.max(30, maxSceneFrame, maxAudioFrame);

  return {
    durationInFrames,
    width,
    height,
    fps,
    props,
  };
}

export const defaultReelProps: ReelSpec = ReelSpecSchema.parse({
  schemaVersion: 1,
  meta: { title: "Default Reel", language: "gu" },
  canvas: { width: 1080, height: 1920, fps: 30, background: "#0C1E7D" },
  scenes: [
    {
      id: "scene-1",
      duration: 3,
      elements: [
        {
          id: "title",
          type: "text",
          text: "નમસ્તે",
          style: { fontSize: 80, color: "#FFFFFF" },
        },
      ],
    },
  ],
});

export const Root: React.FC = () => {
  return (
    <>
      <Composition
        id="Reel"
        component={Reel}
        durationInFrames={120}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={defaultReelProps}
        calculateMetadata={calculateReelMetadata}
      />
    </>
  );
};
