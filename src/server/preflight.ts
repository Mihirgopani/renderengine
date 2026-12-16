import {
  REGISTERED_FONT_FAMILIES,
  ReelSpecSchema,
  formatZodErrors,
  type PreflightWarning,
  type ReelElement,
  type ReelSpec,
} from "../schema/reel.js";
import { parseCoordinate } from "../remotion/coords.js";

// Helper: parse hex color to [r, g, b]
export function hexToRgb(hex: string): [number, number, number] | null {
  if (!hex || !hex.startsWith("#")) return null;
  const h = hex.replace("#", "");
  if (h.length === 3) {
    return [
      parseInt(h[0] + h[0], 16),
      parseInt(h[1] + h[1], 16),
      parseInt(h[2] + h[2], 16),
    ];
  }
  if (h.length >= 6) {
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }
  return null;
}

// Color distance (Euclidean in RGB space)
export function colorDistance(c1: string, c2: string): number {
  const rgb1 = hexToRgb(c1);
  const rgb2 = hexToRgb(c2);
  if (!rgb1 || !rgb2) return 100; // cannot parse, assume ok
  return Math.sqrt(
    Math.pow(rgb1[0] - rgb2[0], 2) +
    Math.pow(rgb1[1] - rgb2[1], 2) +
    Math.pow(rgb1[2] - rgb2[2], 2)
  );
}

export interface ValidationAndPreflightResult {
  valid: boolean;
  errors: Array<{ path: string; message: string }>;
  warnings: PreflightWarning[];
  data?: ReelSpec;
}

export function validateAndPreflight(rawData: unknown): ValidationAndPreflightResult {
  const parseResult = ReelSpecSchema.safeParse(rawData);
  if (!parseResult.success) {
    return {
      valid: false,
      errors: formatZodErrors(parseResult.error),
      warnings: [],
    };
  }

  const spec = parseResult.data;
  const warnings = runPreflightChecks(spec);

  return {
    valid: true,
    errors: [],
    warnings,
    data: spec,
  };
}

export function runPreflightChecks(spec: ReelSpec): PreflightWarning[] {
  const warnings: PreflightWarning[] = [];
  const canvasWidth = spec.canvas?.width ?? 1080;
  const canvasHeight = spec.canvas?.height ?? 1920;
  const safeZone = spec.safeZone ?? { top: 120, bottom: 240, left: 60, right: 60 };
  const defaultBg = spec.canvas?.background ?? "#000000";

  // 1. Font checks
  for (const font of spec.fonts || []) {
    if (!(REGISTERED_FONT_FAMILIES as readonly string[]).includes(font.family)) {
      warnings.push({
        code: "UNREGISTERED_FONT",
        message: `Font '${font.family}' is not in bundled font catalogue. Fallback font will be used.`,
      });
    }
  }

  // 2. Element checks per scene
  for (const scene of spec.scenes || []) {
    const textElements: Array<{
      id: string;
      x: number;
      y: number;
      text: string;
      fontSize: number;
      color: string;
      at: number;
      until: number;
    }> = [];

    for (const elem of scene.elements) {
      checkElement(elem, scene.id, defaultBg, canvasWidth, canvasHeight, safeZone, warnings, textElements);
    }

    // 3. Text-on-text overlap check
    for (let i = 0; i < textElements.length; i++) {
      for (let j = i + 1; j < textElements.length; j++) {
        const a = textElements[i];
        const b = textElements[j];

        // Check time overlap
        const timesOverlap = Math.max(a.at, b.at) < Math.min(a.until, b.until);
        if (timesOverlap) {
          const dy = Math.abs(a.y - b.y);
          const dx = Math.abs(a.x - b.x);
          const minSafeY = Math.max(a.fontSize, b.fontSize) * 0.8;
          if (dy < minSafeY && dx < 200) {
            warnings.push({
              sceneId: scene.id,
              elementId: a.id,
              code: "TEXT_OVERLAP",
              message: `Text element '${a.id}' visually collides or overlaps with text element '${b.id}' at y=${a.y}px.`,
            });
          }
        }
      }
    }
  }

  return warnings;
}

function checkElement(
  elem: ReelElement,
  sceneId: string,
  background: string,
  canvasWidth: number,
  canvasHeight: number,
  safeZone: { top: number; bottom: number; left: number; right: number },
  warnings: PreflightWarning[],
  textElements: any[]
) {
  const x = parseCoordinate(elem.x, canvasWidth, canvasWidth * 0.5);
  const y = parseCoordinate(elem.y, canvasHeight, canvasHeight * 0.5);

  // Bounds checks
  if (x < -100 || x > canvasWidth + 100 || y < -100 || y > canvasHeight + 100) {
    warnings.push({
      sceneId,
      elementId: elem.id,
      code: "OUT_OF_BOUNDS",
      message: `Element '${elem.id}' position (${x}, ${y}) is outside canvas dimensions (${canvasWidth}x${canvasHeight}).`,
    });
  }

  // Safe zone checks
  if (
    y < safeZone.top &&
    elem.type !== "toran" &&
    elem.type !== "gradientBackground" &&
    elem.type !== "sparkles"
  ) {
    warnings.push({
      sceneId,
      elementId: elem.id,
      code: "SAFE_ZONE_VIOLATION",
      message: `Element '${elem.id}' at y=${y}px enters top safe zone (${safeZone.top}px). May be obscured by platform UI.`,
    });
  }

  if (
    y > canvasHeight - safeZone.bottom &&
    elem.type !== "card" &&
    elem.type !== "cutoutPhoto" &&
    elem.type !== "gradientBackground"
  ) {
    warnings.push({
      sceneId,
      elementId: elem.id,
      code: "SAFE_ZONE_VIOLATION",
      message: `Element '${elem.id}' at y=${y}px enters bottom safe zone (${safeZone.bottom}px). May be obscured by reel controls.`,
    });
  }

  // Text specific checks
  if (elem.type === "text") {
    const fontSize = elem.style?.fontSize ?? 48;
    const estCharWidth = fontSize * 0.6;
    const estTotalWidth = elem.text.length * estCharWidth;
    const maxWidth = elem.style?.maxWidth ?? (canvasWidth - 100);

    if (maxWidth && estTotalWidth > maxWidth * 2.5) {
      warnings.push({
        sceneId,
        elementId: elem.id,
        code: "TEXT_OVERFLOW",
        message: `Text in element '${elem.id}' (${elem.text.length} chars) is likely too long for maxWidth ${maxWidth}px at fontSize ${fontSize}px.`,
      });
    }

    // Contrast check
    if (elem.style?.color && background) {
      const dist = colorDistance(elem.style.color, background);
      if (dist < 45) {
        warnings.push({
          sceneId,
          elementId: elem.id,
          code: "LOW_CONTRAST",
          message: `Text element '${elem.id}' color (${elem.style.color}) has low contrast against background (${background}).`,
        });
      }
    }

    textElements.push({
      id: elem.id,
      x,
      y,
      text: elem.text,
      fontSize,
      color: elem.style?.color ?? "#ffffff",
      at: elem.at ?? 0,
      until: elem.until ?? 999,
    });
  }

  // Recursively check children
  if (elem.type === "card" && elem.elements) {
    for (const child of elem.elements) {
      checkElement(child, sceneId, background, canvasWidth, canvasHeight, safeZone, warnings, textElements);
    }
  }
}
