import type { z } from "zod";
import type {
  BaseElementSchema,
  ElementAnimationSchema,
} from "../../schema/reel.js";
import { getEasing } from "./easings.js";

export interface ResolvedElementTransform {
  isVisible: boolean;
  opacity: number;
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  clipPath?: string;
  typewriterProgress: number; // 0..1
}

type BaseElement = z.infer<typeof BaseElementSchema>;

export function resolveElementAnimation(
  element: BaseElement,
  sceneFrame: number,
  fps: number,
  canvasWidth: number,
  canvasHeight: number
): ResolvedElementTransform {
  const currentSec = sceneFrame / fps;
  const elementStartSec = element.at ?? 0;
  const elementEndSec = element.until;

  // Not yet started or already ended
  if (currentSec < elementStartSec) {
    return {
      isVisible: false,
      opacity: 0,
      translateX: 0,
      translateY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      typewriterProgress: 0,
    };
  }

  if (elementEndSec !== undefined && currentSec > elementEndSec) {
    return {
      isVisible: false,
      opacity: 0,
      translateX: 0,
      translateY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      typewriterProgress: 1,
    };
  }

  const activeSec = currentSec - elementStartSec;

  // Defaults
  let opacity = element.opacity ?? 1;
  let translateX = 0;
  let translateY = 0;
  let scaleX = element.scale ?? 1;
  let scaleY = element.scale ?? 1;
  let rotation = element.rotation ?? 0;
  let clipPath: string | undefined = undefined;
  let typewriterProgress = 1;

  const anim = element.animation;

  // 1. Enter Animation ("in")
  if (anim?.in) {
    let inOffset = anim.in.at ?? 0;
    // If anim.in.at is given as absolute scene time (>= elementStartSec), convert to relative offset
    if (elementStartSec > 0 && inOffset >= elementStartSec) {
      inOffset = inOffset - elementStartSec;
    }
    const inDur = Math.max(0.01, anim.in.duration ?? 0.5);
    const inElapsed = activeSec - inOffset;

    if (inElapsed < 0) {
      // Before in-animation starts, element is waiting to enter
      opacity = 0;
      scaleX = 0;
      scaleY = 0;
      typewriterProgress = 0;
    } else {
      const rawProgress = Math.max(0, Math.min(1, inElapsed / inDur));
      const ease = getEasing(anim.in.easing);
      const progress = ease(rawProgress);

      if (anim.in.preset === "fadeIn") {
        opacity *= rawProgress;
      } else if (anim.in.preset === "scaleIn") {
        const fromScale = anim.in.from ?? 1.9;
        const currentScale = fromScale + (1 - fromScale) * progress;
        scaleX *= currentScale;
        scaleY *= currentScale;
        opacity *= rawProgress >= 1 ? 1 : Math.min(1, rawProgress * 2);
      } else if (anim.in.preset === "pop") {
        const springProg = getEasing("spring")(rawProgress);
        scaleX *= springProg;
        scaleY *= springProg;
        opacity *= rawProgress >= 1 ? 1 : Math.min(1, rawProgress * 3);
      } else if (anim.in.preset === "slideIn") {
        const dir = anim.in.direction ?? "up";
        const dist = anim.in.distance ?? (dir === "up" || dir === "down" ? canvasHeight * 0.3 : canvasWidth * 0.3);
        if (dir === "up") translateY += (1 - progress) * dist;
        else if (dir === "down") translateY -= (1 - progress) * dist;
        else if (dir === "left") translateX += (1 - progress) * dist;
        else if (dir === "right") translateX -= (1 - progress) * dist;
        opacity *= rawProgress >= 1 ? 1 : Math.min(1, rawProgress * 1.5);
      } else if (anim.in.preset === "wipe") {
        const dir = anim.in.direction ?? "left";
        const pct = progress * 100;
        if (dir === "left") clipPath = `inset(0 ${100 - pct}% 0 0)`;
        else if (dir === "right") clipPath = `inset(0 0 0 ${100 - pct}%)`;
        else if (dir === "up") clipPath = `inset(${100 - pct}% 0 0 0)`;
        else if (dir === "down") clipPath = `inset(0 0 ${100 - pct}% 0)`;
      } else if (anim.in.preset === "typewriter") {
        typewriterProgress = Math.max(0, Math.min(1, rawProgress));
      }

      // Apply custom tweens in "in"
      if (anim.in.tweens) {
        for (const tw of anim.in.tweens) {
          const twProgress = Math.max(0, Math.min(1, (inElapsed - tw.at) / tw.duration));
          const twEase = getEasing(tw.easing)(twProgress);
          const val = tw.from + (tw.to - tw.from) * twEase;
          if (tw.property === "x") translateX += val;
          if (tw.property === "y") translateY += val;
          if (tw.property === "opacity") opacity *= val;
          if (tw.property === "scale") {
            scaleX *= val;
            scaleY *= val;
          }
          if (tw.property === "scaleX") scaleX *= val;
          if (tw.property === "scaleY") scaleY *= val;
          if (tw.property === "rotation") rotation += val;
        }
      }
    }
  }

  // 2. Exit Animation ("out")
  if (anim?.out && elementEndSec !== undefined) {
    const outDur = Math.max(0.01, anim.out.duration ?? 0.5);
    let outAt = anim.out.at !== undefined ? anim.out.at : elementEndSec - elementStartSec - outDur;
    if (elementStartSec > 0 && outAt >= elementStartSec) {
      outAt = outAt - elementStartSec;
    }
    if (activeSec >= outAt) {
      const outElapsed = activeSec - outAt;
      const rawProgress = Math.max(0, Math.min(1, outElapsed / outDur));
      const ease = getEasing(anim.out.easing);
      const progress = ease(rawProgress);

      if (anim.out.preset === "fadeIn") {
        opacity *= 1 - rawProgress;
      } else if (anim.out.preset === "scaleIn") {
        const toScale = anim.out.to ?? 0;
        const currentScale = 1 + (toScale - 1) * progress;
        scaleX *= currentScale;
        scaleY *= currentScale;
        opacity *= 1 - rawProgress;
      } else if (anim.out.preset === "slideIn") {
        const dir = anim.out.direction ?? "down";
        const dist = anim.out.distance ?? (dir === "up" || dir === "down" ? canvasHeight * 0.3 : canvasWidth * 0.3);
        if (dir === "up") translateY -= progress * dist;
        else if (dir === "down") translateY += progress * dist;
        else if (dir === "left") translateX -= progress * dist;
        else if (dir === "right") translateX += progress * dist;
        opacity *= 1 - rawProgress;
      }
    }
  }

  // 3. Loop Animation ("loop")
  if (anim?.loop) {
    const loop = anim.loop;
    const freq = loop.frequency ?? 1;
    const speed = loop.speed ?? 1;
    const elapsed = activeSec * speed;

    if (loop.preset === "float") {
      const amp = loop.amplitude ?? 15;
      translateY += Math.sin(elapsed * freq * 2 * Math.PI) * amp;
    } else if (loop.preset === "pulse") {
      const amp = (loop.amplitude ?? 0.08);
      const p = 1 + Math.sin(elapsed * freq * 2 * Math.PI) * amp;
      scaleX *= p;
      scaleY *= p;
    } else if (loop.preset === "shake") {
      const amp = loop.amplitude ?? 8;
      translateX += Math.sin(elapsed * freq * 4 * Math.PI) * amp;
    } else if (loop.preset === "rotate" || loop.preset === "spin") {
      const spd = loop.speed ?? 36; // 36 deg per sec
      rotation += (elapsed * spd) % 360;
    }
  }

  return {
    isVisible: opacity > 0.001,
    opacity: Math.max(0, Math.min(1, opacity)),
    translateX,
    translateY,
    scaleX,
    scaleY,
    rotation,
    clipPath,
    typewriterProgress,
  };
}
