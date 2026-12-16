import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { ReelSpecSchema, formatZodErrors } from "../src/schema/reel.js";
import { validateAndPreflight } from "../src/server/preflight.js";

describe("Scene-Graph JSON Schema Validation", () => {
  it("should successfully validate labh-pancham-gu.json example", () => {
    const raw = JSON.parse(
      fs.readFileSync(path.resolve("src/schema/examples/labh-pancham-gu.json"), "utf-8")
    );
    const parsed = ReelSpecSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
  });

  it("should successfully validate diwali-greeting-hi.json example", () => {
    const raw = JSON.parse(
      fs.readFileSync(path.resolve("src/schema/examples/diwali-greeting-hi.json"), "utf-8")
    );
    const parsed = ReelSpecSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
  });

  it("should successfully validate promo-product-en.json example", () => {
    const raw = JSON.parse(
      fs.readFileSync(path.resolve("src/schema/examples/promo-product-en.json"), "utf-8")
    );
    const parsed = ReelSpecSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
  });

  it("should reject specification with no scenes", () => {
    const invalidSpec = {
      schemaVersion: 1,
      scenes: [],
    };
    const parsed = ReelSpecSchema.safeParse(invalidSpec);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const formatted = formatZodErrors(parsed.error);
      expect(formatted.some((e) => e.path.includes("scenes"))).toBe(true);
    }
  });

  it("should reject invalid color strings", () => {
    const invalidSpec = {
      schemaVersion: 1,
      scenes: [
        {
          id: "s1",
          elements: [
            {
              id: "t1",
              type: "text",
              text: "Hello",
              style: { color: "not-a-valid-color" },
            },
          ],
        },
      ],
    };
    const parsed = ReelSpecSchema.safeParse(invalidSpec);
    expect(parsed.success).toBe(false);
  });

  it("should reject unregistered font families", () => {
    const invalidSpec = {
      schemaVersion: 1,
      fonts: [{ family: "Unknown Nonexistent Font" }],
      scenes: [
        {
          id: "s1",
          elements: [],
        },
      ],
    };
    const parsed = ReelSpecSchema.safeParse(invalidSpec);
    expect(parsed.success).toBe(false);
  });

  it("should emit preflight warnings for elements in safe zone and overflow", () => {
    const specWithWarnings = {
      schemaVersion: 1,
      canvas: { width: 1080, height: 1920, fps: 30, background: "#000000" },
      safeZone: { top: 250, bottom: 250, left: 50, right: 50 },
      scenes: [
        {
          id: "s1",
          elements: [
            {
              id: "overflowing-text",
              type: "text",
              text: "This is an extremely long paragraph of text that is definitely going to exceed the maxWidth and cause preflight warnings for the LLM to inspect and repair.",
              x: "50%",
              y: 100, // in top safe zone!
              style: { fontSize: 80, maxWidth: 300, color: "#111111" }, // low contrast against #000000!
            },
          ],
        },
      ],
    };

    const res = validateAndPreflight(specWithWarnings);
    expect(res.valid).toBe(true);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.warnings.some((w) => w.code === "SAFE_ZONE_VIOLATION")).toBe(true);
    expect(res.warnings.some((w) => w.code === "TEXT_OVERFLOW")).toBe(true);
    expect(res.warnings.some((w) => w.code === "LOW_CONTRAST")).toBe(true);
  });

  it("should successfully validate reference_reel.request.json with strict schema", () => {
    const raw = JSON.parse(
      fs.readFileSync(path.resolve("src/schema/examples/reference_reel.request.json"), "utf-8")
    );
    const parsed = ReelSpecSchema.safeParse(raw);
    if (!parsed.success) {
      console.error(formatZodErrors(parsed.error));
    }
    expect(parsed.success).toBe(true);
  });

  it("should strictly reject any unrecognized fields in root or elements", () => {
    const withUnknownRoot = {
      schemaVersion: 1,
      scenes: [{ id: "s1", elements: [] }],
      unsupportedExtraField: "bad",
    };
    const parsedRoot = ReelSpecSchema.safeParse(withUnknownRoot);
    expect(parsedRoot.success).toBe(false);

    const withUnknownElement = {
      schemaVersion: 1,
      scenes: [
        {
          id: "s1",
          elements: [
            {
              id: "t1",
              type: "text",
              text: "Hello",
              unknownProp: 123,
            },
          ],
        },
      ],
    };
    const parsedElem = ReelSpecSchema.safeParse(withUnknownElement);
    expect(parsedElem.success).toBe(false);
  });

  it("should validate diagonalPanel with points and edgeStripe", () => {
    const spec = {
      schemaVersion: 1,
      scenes: [
        {
          id: "s1",
          elements: [
            {
              id: "dp1",
              type: "diagonalPanel",
              points: [
                [0, 880],
                [1080, 560],
                [1080, 1700],
                [0, 1700],
              ],
              fill: { from: "#DE203A", to: "#A00C20" },
              edgeStripe: { color: "#FFFFFF", width: 40 },
            },
          ],
        },
      ],
    };
    const res = ReelSpecSchema.safeParse(spec);
    expect(res.success).toBe(true);
  });

  it("should validate fireworks with bursts array", () => {
    const spec = {
      schemaVersion: 1,
      scenes: [
        {
          id: "s1",
          elements: [
            {
              id: "fw1",
              type: "fireworks",
              seed: 7,
              bursts: [
                { at: 0.15, x: 270, y: 640, color: "#FFD65A" },
                { at: 0.55, x: 820, y: 520, colors: ["#FFFFFF", "#96C8FF"] },
              ],
            },
          ],
        },
      ],
    };
    const res = ReelSpecSchema.safeParse(spec);
    expect(res.success).toBe(true);
  });

  it("should validate chip with color, background, and maxWidth", () => {
    const spec = {
      schemaVersion: 1,
      scenes: [
        {
          id: "s1",
          elements: [
            {
              id: "c1",
              type: "chip",
              text: "દરેક કામમાં લાભ • દરેક ઘરમાં ખુશહાલી",
              x: "50%",
              y: 1390,
              style: {
                fontSize: 38,
                color: "#0C1E7D",
                background: "#FFFFFF",
                maxWidth: 980,
              },
            },
          ],
        },
      ],
    };
    const res = ReelSpecSchema.safeParse(spec);
    expect(res.success).toBe(true);
  });
});
