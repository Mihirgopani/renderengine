import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { ReelElement } from "../schema/reel.js";
import { resolveElementAnimation } from "./animation/resolver.js";
import { getAnchorTranslation, parseCoordinate } from "./coords.js";

// Components
import { AudioElement } from "./components/AudioElement.js";
import { CardElement } from "./components/CardElement.js";
import { ChipElement } from "./components/ChipElement.js";
import { CutoutPhotoElement } from "./components/CutoutPhotoElement.js";
import { GradientBackground } from "./components/GradientBackground.js";
import { GroupElement } from "./components/GroupElement.js";
import { ImageElement } from "./components/ImageElement.js";
import { ShapeElement } from "./components/ShapeElement.js";
import { TextElement } from "./components/TextElement.js";
import { VideoElement } from "./components/VideoElement.js";

// Effects
import { ConfettiEffect } from "./effects/confetti.js";
import { DiagonalPanelEffect, RibbonEffect } from "./effects/diagonalPanel.js";
import { DiyaRowEffect } from "./effects/diyaRow.js";
import { FireworksEffect } from "./effects/fireworks.js";
import { FlagWaveEffect } from "./effects/flagWave.js";
import { LanternEffect } from "./effects/lantern.js";
import { MandalaEffect } from "./effects/mandala.js";
import { ParticlesEffect } from "./effects/particles.js";
import { SparklesEffect } from "./effects/sparkles.js";
import { ToranEffect } from "./effects/toran.js";

type Props = {
  element: ReelElement;
  sceneFrame?: number; // frame relative to scene or container
  canvasWidth: number;
  canvasHeight: number;
};

export const Element: React.FC<Props> = ({
  element,
  sceneFrame,
  canvasWidth,
  canvasHeight,
}) => {
  const currentVideoFrame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const activeFrame = sceneFrame !== undefined ? sceneFrame : currentVideoFrame;

  // Resolve animation
  const anim = resolveElementAnimation(element, activeFrame, fps, canvasWidth, canvasHeight);

  if (!anim.isVisible) {
    return null;
  }

  // Audio elements do not need visual positioning
  if (element.type === "audio") {
    return <AudioElement element={element} />;
  }

  // Calculate coordinates & anchor
  const isCanvasOverlay =
    element.type === "gradientBackground" ||
    element.type === "fireworks" ||
    (element.type === "diagonalPanel" && Boolean((element as any).points));

  const x = isCanvasOverlay ? 0 : parseCoordinate(element.x, canvasWidth, canvasWidth * 0.5);
  const y = isCanvasOverlay ? 0 : parseCoordinate(element.y, canvasHeight, canvasHeight * 0.5);
  const { xPct, yPct } = isCanvasOverlay ? { xPct: 0, yPct: 0 } : getAnchorTranslation(element.anchor);

  // Combine anchor translation and animation transform
  // Transform string: translate(xPct, yPct) translate(animX, animY) scale(scaleX, scaleY) rotate(rotation)
  const transform = [
    `translate(${xPct}%, ${yPct}%)`,
    `translate(${anim.translateX}px, ${anim.translateY}px)`,
    `scale(${anim.scaleX}, ${anim.scaleY})`,
    `rotate(${anim.rotation}deg)`,
  ].join(" ");

  const containerStyle: React.CSSProperties = {
    position: "absolute",
    left: `${x}px`,
    top: `${y}px`,
    transform,
    opacity: anim.opacity,
    clipPath: anim.clipPath,
    zIndex: element.zIndex ?? 0,
    overflow: "visible",
    pointerEvents: "none",
  };

  const renderChild = (child: ReelElement) => (
    <Element
      key={child.id}
      element={child}
      sceneFrame={activeFrame}
      canvasWidth={canvasWidth}
      canvasHeight={canvasHeight}
    />
  );

  const renderContent = () => {
    switch (element.type) {
      case "text":
        return <TextElement element={element} typewriterProgress={anim.typewriterProgress} />;
      case "shape":
        return <ShapeElement element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "image":
        return <ImageElement element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "cutoutPhoto":
        return <CutoutPhotoElement element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "chip":
        return <ChipElement element={element} />;
      case "card":
        return (
          <CardElement
            element={element}
            canvasWidth={canvasWidth}
            canvasHeight={canvasHeight}
            renderChild={renderChild}
          />
        );
      case "group":
        return (
          <GroupElement
            element={element}
            canvasWidth={canvasWidth}
            canvasHeight={canvasHeight}
            renderChild={renderChild}
          />
        );
      case "gradientBackground":
        return <GradientBackground element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "video":
        return <VideoElement element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "fireworks":
        return <FireworksEffect element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "confetti":
        return <ConfettiEffect element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "sparkles":
        return <SparklesEffect element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "mandala":
        return <MandalaEffect element={element} />;
      case "diyaRow":
        return <DiyaRowEffect element={element} />;
      case "lantern":
        return <LanternEffect element={element} />;
      case "toran":
        return <ToranEffect element={element} canvasWidth={canvasWidth} />;
      case "flagWave":
        return <FlagWaveEffect element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "diagonalPanel":
        return <DiagonalPanelEffect element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "ribbon":
        return <RibbonEffect element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      case "particles":
        return <ParticlesEffect element={element} canvasWidth={canvasWidth} canvasHeight={canvasHeight} />;
      default:
        console.warn(`Unknown element type: ${(element as any).type}`);
        return null;
    }
  };

  return <div style={containerStyle}>{renderContent()}</div>;
};
