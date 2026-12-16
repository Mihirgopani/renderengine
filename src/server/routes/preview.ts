import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { FastifyPluginAsync } from "fastify";
import { FONT_CATALOGUE } from "../../remotion/fonts.js";
import { prepareJobAssets } from "../assets.js";
import { resolveSceneTimingsFromAudio } from "../audio.js";
import { config } from "../config.js";
import { validateAndPreflight } from "../preflight.js";
import { renderReelStill, renderReelToVideo } from "../render.js";
import { COMPONENT_CATALOGUE, getJsonSchema } from "../catalog.js";

export const previewRoutes: FastifyPluginAsync = async (fastify) => {
  // POST /v1/validate
  fastify.post("/validate", async (request, reply) => {
    const rawData = request.body;
    const result = validateAndPreflight(rawData);

    return reply.send({
      valid: result.valid,
      errors: result.errors,
      warnings: result.warnings,
    });
  });

  // POST /v1/preview
  fastify.post("/preview", async (request, reply) => {
    const body = request.body as any;
    const rawSpec = body?.json || body;
    const frame = typeof body?.frame === "number" ? body.frame : undefined;
    const timeSeconds = typeof body?.time === "number" ? body.time : undefined;
    const mode = body?.mode === "lowres" ? "lowres" : "still";

    const validation = validateAndPreflight(rawSpec);
    if (!validation.valid || !validation.data) {
      return reply.status(422).send({
        error: {
          code: "VALIDATION_FAILED",
          message: "Scene specification validation failed",
          details: validation.errors,
        },
      });
    }

    let spec = validation.data;
    const previewId = `prev_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const tempDir = path.resolve(`data/temp/${previewId}`);

    try {
      spec = await prepareJobAssets(spec, tempDir, config.allowedHosts);

      if (spec.audio?.[0]?.src) {
        spec = await resolveSceneTimingsFromAudio(spec, spec.audio[0].src);
      }

      if (mode === "lowres") {
        const outPath = path.join(tempDir, "preview.mp4");
        // Low res: scale 0.333 (~360x640)
        await renderReelToVideo({
          spec,
          outputPath: outPath,
          concurrency: 1,
          scale: 0.333,
        });

        const videoBuffer = fs.readFileSync(outPath);
        return reply
          .header("Content-Type", "video/mp4")
          .header("x-warnings", JSON.stringify(validation.warnings))
          .send(videoBuffer);
      } else {
        const outPath = path.join(tempDir, "preview.png");
        await renderReelStill({
          spec,
          outputPath: outPath,
          frame: frame ?? 30,
          timeSeconds,
        });

        const imageBuffer = fs.readFileSync(outPath);
        return reply
          .header("Content-Type", "image/png")
          .header("x-warnings", JSON.stringify(validation.warnings))
          .send(imageBuffer);
      }
    } finally {
      if (fs.existsSync(tempDir)) {
        try {
          fs.rmSync(tempDir, { recursive: true, force: true });
        } catch {}
      }
    }
  });

  // GET /v1/fonts
  fastify.get("/fonts", async (_request, reply) => {
    return reply.send({
      fonts: Object.values(FONT_CATALOGUE),
    });
  });

  // GET /v1/components
  fastify.get("/components", async (_request, reply) => {
    return reply.send({
      components: COMPONENT_CATALOGUE,
    });
  });

  // GET /v1/schema
  fastify.get("/schema", async (_request, reply) => {
    return reply.send(getJsonSchema());
  });
};
