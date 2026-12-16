import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Scene as SceneType } from "../schema/reel.js";
import { Element } from "./Element.js";

type Props = {
  scene: SceneType;
  canvasWidth: number;
  canvasHeight: number;
  sceneDurationInFrames: number;
};

export const Scene: React.FC<Props> = ({
  scene,
  canvasWidth,
  canvasHeight,
  sceneDurationInFrames,
}) => {
  const sceneFrame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const transition = scene.transition;
  const transFrames = transition ? Math.round((transition.duration ?? 0.3) * fps) : 0;

  let opacity = 1;
  let transform = "none";

  if (transition && transFrames > 0) {
    // In transition
    if (sceneFrame < transFrames) {
      if (transition.type === "fade") {
        opacity = interpolate(sceneFrame, [0, transFrames], [0, 1], { extrapolateRight: "clamp" });
      } else if (transition.type === "slideLeft") {
        const x = interpolate(sceneFrame, [0, transFrames], [canvasWidth, 0], { extrapolateRight: "clamp" });
        transform = `translateX(${x}px)`;
      } else if (transition.type === "slideRight") {
        const x = interpolate(sceneFrame, [0, transFrames], [-canvasWidth, 0], { extrapolateRight: "clamp" });
        transform = `translateX(${x}px)`;
      }
    }
    // Out transition
    else if (sceneFrame > sceneDurationInFrames - transFrames) {
      const exitElapsed = sceneFrame - (sceneDurationInFrames - transFrames);
      if (transition.type === "fade") {
        opacity = interpolate(exitElapsed, [0, transFrames], [1, 0], { extrapolateLeft: "clamp" });
      } else if (transition.type === "slideLeft") {
        const x = interpolate(exitElapsed, [0, transFrames], [0, -canvasWidth], { extrapolateLeft: "clamp" });
        transform = `translateX(${x}px)`;
      } else if (transition.type === "slideRight") {
        const x = interpolate(exitElapsed, [0, transFrames], [0, canvasWidth], { extrapolateLeft: "clamp" });
        transform = `translateX(${x}px)`;
      }
    }
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        width: `${canvasWidth}px`,
        height: `${canvasHeight}px`,
        opacity,
        transform,
      }}
    >
      {scene.elements.map((element) => (
        <Element
          key={element.id}
          element={element}
          sceneFrame={sceneFrame}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
        />
      ))}
    </div>
  );
};
