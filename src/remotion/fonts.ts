import { loadFont } from "@remotion/fonts";
import { REGISTERED_FONT_FAMILIES, type RegisteredFontFamily } from "../schema/reel.js";

// Font metadata definitions
export interface FontMeta {
  family: RegisteredFontFamily;
  weights: number[];
  styles: string[];
  description: string;
  scripts: string[];
}

export const FONT_CATALOGUE: Record<RegisteredFontFamily, FontMeta> = {
  "Noto Sans Gujarati": {
    family: "Noto Sans Gujarati",
    weights: [400, 700, 900],
    styles: ["normal"],
    description: "Complete Gujarati script font with correct conjunct and matra shaping",
    scripts: ["Gujarati", "Latin"],
  },
  "Noto Sans Devanagari": {
    family: "Noto Sans Devanagari",
    weights: [400, 700, 900],
    styles: ["normal"],
    description: "Complete Hindi/Devanagari script font with conjunct and matra shaping",
    scripts: ["Devanagari", "Latin"],
  },
  "Poppins": {
    family: "Poppins",
    weights: [400, 700, 900],
    styles: ["normal"],
    description: "Geometric sans-serif font for headlines and body text",
    scripts: ["Latin"],
  },
  "Rozha One": {
    family: "Rozha One",
    weights: [400],
    styles: ["normal"],
    description: "High-contrast decorative display font suitable for festive titles",
    scripts: ["Devanagari", "Latin"],
  },
};

let fontsPromise: Promise<void> | null = null;

export function ensureBundledFonts(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }
  if (!fontsPromise) {
    fontsPromise = (async () => {
      try {
        // @ts-ignore
        const gujaratiUrl = (await import("../../fonts/NotoSansGujarati.ttf")).default;
        // @ts-ignore
        const devanagariUrl = (await import("../../fonts/NotoSansDevanagari.ttf")).default;
        // @ts-ignore
        const poppinsRegularUrl = (await import("../../fonts/Poppins-Regular.ttf")).default;
        // @ts-ignore
        const poppinsBoldUrl = (await import("../../fonts/Poppins-Bold.ttf")).default;
        // @ts-ignore
        const poppinsBlackUrl = (await import("../../fonts/Poppins-Black.ttf")).default;
        // @ts-ignore
        const rozhaUrl = (await import("../../fonts/RozhaOne-Regular.ttf")).default;

        await Promise.all([
          loadFont({
            family: "Noto Sans Gujarati",
            url: gujaratiUrl,
            weight: "100 900",
            format: "truetype",
          }),
          loadFont({
            family: "Noto Sans Gujarati",
            url: gujaratiUrl,
            weight: "400",
            format: "truetype",
          }),
          loadFont({
            family: "Noto Sans Gujarati",
            url: gujaratiUrl,
            weight: "700",
            format: "truetype",
          }),
          loadFont({
            family: "Noto Sans Gujarati",
            url: gujaratiUrl,
            weight: "900",
            format: "truetype",
          }),
          loadFont({
            family: "Noto Sans Devanagari",
            url: devanagariUrl,
            weight: "100 900",
            format: "truetype",
          }),
          loadFont({
            family: "Noto Sans Devanagari",
            url: devanagariUrl,
            weight: "400",
            format: "truetype",
          }),
          loadFont({
            family: "Noto Sans Devanagari",
            url: devanagariUrl,
            weight: "700",
            format: "truetype",
          }),
          loadFont({
            family: "Noto Sans Devanagari",
            url: devanagariUrl,
            weight: "900",
            format: "truetype",
          }),
          loadFont({
            family: "Poppins",
            url: poppinsRegularUrl,
            weight: "400",
            format: "truetype",
          }),
          loadFont({
            family: "Poppins",
            url: poppinsBoldUrl,
            weight: "700",
            format: "truetype",
          }),
          loadFont({
            family: "Poppins",
            url: poppinsBlackUrl,
            weight: "900",
            format: "truetype",
          }),
          loadFont({
            family: "Rozha One",
            url: rozhaUrl,
            weight: "400",
            format: "truetype",
          }),
        ]);

        if (typeof document !== "undefined" && (document as any).fonts) {
          await (document as any).fonts.ready;
        }
      } catch (err) {
        console.warn("Could not load fonts via dynamic import:", err);
      }
    })();
  }
  return fontsPromise;
}

export function measureTextWidth(
  text: string,
  fontFamily: string,
  fontWeight: string | number,
  fontSize: number
): number {
  if (typeof document === "undefined") {
    return text.length * fontSize * 0.65;
  }
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return text.length * fontSize * 0.65;
    ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
    return ctx.measureText(text).width;
  } catch {
    return text.length * fontSize * 0.65;
  }
}
