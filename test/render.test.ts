import fs from "fs";
import path from "path";
import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { ReelSpecSchema } from "../src/schema/reel.js";
import { prepareJobAssets } from "../src/server/assets.js";
import { renderReelStill } from "../src/server/render.js";

describe("Render Engine Integration and Font Tests", () => {
  it("should render Gujarati, Hindi, and English complex scripts cleanly without error", async () => {
    const testSpec = ReelSpecSchema.parse({
      schemaVersion: 1,
      canvas: { width: 1080, height: 1920, fps: 30, background: "#0C1E7D" },
      fonts: [
        { family: "Noto Sans Gujarati", weight: 900 },
        { family: "Noto Sans Devanagari", weight: 900 },
        { family: "Poppins", weight: 700 },
      ],
      scenes: [
        {
          id: "font-test-scene",
          duration: 2,
          elements: [
            {
              id: "gujarati-text",
              type: "text",
              text: "કોર્પોરેટર, સુરત, વોર્ડ નંબર ૧૨",
              x: "50%",
              y: 500,
              style: { fontFamily: "Noto Sans Gujarati", fontSize: 60, color: "#FFD700" },
            },
            {
              id: "hindi-text",
              type: "text",
              text: "विक्रम संवत २०८३",
              x: "50%",
              y: 700,
              style: { fontFamily: "Noto Sans Devanagari", fontSize: 60, color: "#FFFFFF" },
            },
            {
              id: "english-text",
              type: "text",
              text: "Ward No. 12, Surat Municipal Corp (2026-2027)!",
              x: "50%",
              y: 900,
              style: { fontFamily: "Poppins", fontSize: 48, color: "#38BDF8" },
            },
          ],
        },
      ],
    });

    const outPath = path.resolve("data/temp/font_test_still.png");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });

    await renderReelStill({
      spec: testSpec,
      outputPath: outPath,
      frame: 15,
      scale: 0.5,
    });

    expect(fs.existsSync(outPath)).toBe(true);
    expect(fs.statSync(outPath).size).toBeGreaterThan(1000);
  });

  it("should be 100% deterministic: same spec and frame produces identical output hash", async () => {
    const spec = ReelSpecSchema.parse({
      schemaVersion: 1,
      canvas: { width: 1080, height: 1920, fps: 30, background: "#0C1E7D" },
      scenes: [
        {
          id: "det-scene",
          duration: 2,
          elements: [
            {
              id: "sparkles",
              type: "sparkles",
              seed: 42,
              count: 15,
            },
            {
              id: "title",
              type: "text",
              text: "DETERMINISM TEST",
              x: "50%",
              y: 600,
              style: { fontSize: 72, color: "#FFD700" },
            },
          ],
        },
      ],
    });

    const out1 = path.resolve("data/temp/det_1.png");
    const out2 = path.resolve("data/temp/det_2.png");

    await renderReelStill({ spec, outputPath: out1, frame: 20, scale: 0.3 });
    await renderReelStill({ spec, outputPath: out2, frame: 20, scale: 0.3 });

    const hash1 = crypto.createHash("sha256").update(fs.readFileSync(out1)).digest("hex");
    const hash2 = crypto.createHash("sha256").update(fs.readFileSync(out2)).digest("hex");

    expect(hash1).toBe(hash2);
  });
});
