import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, Sequence, useVideoConfig } from "remotion";
import type { ReelSpec, Scene as SceneType } from "../schema/reel.js";
import { Element } from "./Element.js";
import { Scene } from "./Scene.js";
import { AudioElement } from "./components/AudioElement.js";
import { ensureBundledFonts } from "./fonts.js";

type ResolvedSceneTiming = {
  scene: SceneType;
  fromFrame: number;
  durationInFrames: number;
};

export function computeSceneTimings(scenes: SceneType[], fps: number): ResolvedSceneTiming[] {
  let currentSec = 0;
  const result: ResolvedSceneTiming[] = [];

  for (const scene of scenes) {
    const startSec = scene.start !== undefined ? scene.start : currentSec;
    let durSec = 3; // default fallback

    if (scene.duration !== undefined) {
      durSec = scene.duration;
    } else if (typeof scene.durationSeconds === "number") {
      durSec = scene.durationSeconds;
    } else if (scene.end !== undefined) {
      durSec = Math.max(0.1, scene.end - startSec);
    }

    const fromFrame = Math.round(startSec * fps);
    const durationInFrames = Math.max(1, Math.round(durSec * fps));

    result.push({
      scene,
      fromFrame,
      durationInFrames,
    });

    currentSec = startSec + durSec;
  }

  return result;
}

export const Reel: React.FC<ReelSpec> = (props) => {
  const { canvas, layers = [], audio = [], scenes = [] } = props;
  const { fps, width, height, durationInFrames } = useVideoConfig();

  const [fontHandle] = useState(() => delayRender("Waiting for fonts to load"));
  useEffect(() => {
    ensureBundledFonts()
      .then(() => {
        if (typeof document !== "undefined" && (document as any).fonts) {
          return (document as any).fonts.ready;
        }
      })
      .then(() => {
        continueRender(fontHandle);
      })
      .catch((err) => {
        console.warn("Font loading error:", err);
        continueRender(fontHandle);
      });
  }, [fontHandle]);

  const sceneTimings = computeSceneTimings(scenes, fps);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: canvas.background ?? "#0C1E7D",
        width: `${width}px`,
        height: `${height}px`,
        overflow: "hidden",
      }}
    >
      {/* 1. Global Persistent Layers */}
      {layers.map((layer) => (
        <Element
          key={layer.id}
          element={layer}
          canvasWidth={width}
          canvasHeight={height}
        />
      ))}

      {/* 2. Global Audio Tracks */}
      {audio.map((track) => {
        const fromFrame = Math.round((track.start ?? 0) * fps);
        return (
          <Sequence key={track.id} from={fromFrame} durationInFrames={durationInFrames - fromFrame}>
            <AudioElement element={track} durationInFrames={durationInFrames - fromFrame} />
          </Sequence>
        );
      })}

      {/* 3. Scenes */}
      {sceneTimings.map(({ scene, fromFrame, durationInFrames: sceneFrames }) => (
        <Sequence
          key={scene.id}
          from={fromFrame}
          durationInFrames={sceneFrames}
          name={scene.id}
        >
          <Scene
            scene={scene}
            canvasWidth={width}
            canvasHeight={height}
            sceneDurationInFrames={sceneFrames}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
