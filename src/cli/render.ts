import fs from "fs";
import path from "path";
import { formatZodErrors, ReelSpecSchema } from "../schema/reel.js";
import { prepareJobAssets } from "../server/assets.js";
import { resolveSceneTimingsFromAudio } from "../server/audio.js";
import { renderReelToVideo } from "../server/render.js";

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error("Usage: npm run render -- <path-to-json> [--out <output.mp4>] [--concurrency <n>]");
    process.exit(1);
  }

  const jsonPath = args[0];
  let outputPath = "output.mp4";
  let concurrency = 2;

  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--out" && args[i + 1]) {
      outputPath = args[i + 1];
      i++;
    } else if (args[i] === "--concurrency" && args[i + 1]) {
      concurrency = parseInt(args[i + 1], 10);
      i++;
    }
  }

  const resolvedJsonPath = path.resolve(process.cwd(), jsonPath);
  if (!fs.existsSync(resolvedJsonPath)) {
    console.error(`File not found: ${resolvedJsonPath}`);
    process.exit(1);
  }

  console.log(`[CLI] Reading scene specification: ${resolvedJsonPath}`);
  const rawData = JSON.parse(fs.readFileSync(resolvedJsonPath, "utf-8"));

  const parseResult = ReelSpecSchema.safeParse(rawData);
  if (!parseResult.success) {
    console.error("[CLI] Schema validation failed:");
    for (const err of formatZodErrors(parseResult.error)) {
      console.error(`  - ${err.path}: ${err.message}`);
    }
    process.exit(1);
  }

  let spec = parseResult.data;

  // Check audio if local file exists
  if (spec.audio?.[0]?.src && fs.existsSync(spec.audio[0].src)) {
    console.log(`[CLI] Resolving timings from audio: ${spec.audio[0].src}`);
    spec = await resolveSceneTimingsFromAudio(spec, spec.audio[0].src);
  }

  // Prepare assets for offline rendering
  spec = await prepareJobAssets(spec, path.resolve("data/temp/render"));

  const resolvedOut = path.resolve(process.cwd(), outputPath);
  console.log(`[CLI] Starting render -> ${resolvedOut} (concurrency: ${concurrency})...`);
  const startTime = Date.now();

  const { durationInFrames, durationSeconds } = await renderReelToVideo({
    spec,
    outputPath: resolvedOut,
    concurrency,
    onProgress: (p: { progress: number; renderedFrames: number }) => {
      const pct = Math.round(p.progress * 100);
      process.stdout.write(`\r[CLI] Rendering progress: ${pct}% (rendered ${p.renderedFrames} frames)`);
    },
  });

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  const fileSizeMb = (fs.statSync(resolvedOut).size / (1024 * 1024)).toFixed(2);

  console.log(`\n[CLI] Render complete in ${elapsed}s!`);
  console.log(`[CLI] Output: ${resolvedOut}`);
  console.log(`[CLI] Duration: ${durationSeconds.toFixed(2)}s (${durationInFrames} frames)`);
  console.log(`[CLI] File size: ${fileSizeMb} MB`);
}

main().catch((err) => {
  console.error("[CLI] Error:", err);
  process.exit(1);
});
