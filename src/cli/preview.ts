import fs from "fs";
import path from "path";
import { formatZodErrors, ReelSpecSchema } from "../schema/reel.js";
import { prepareJobAssets } from "../server/assets.js";
import { resolveSceneTimingsFromAudio } from "../server/audio.js";
import { renderReelStill } from "../server/render.js";

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error("Usage: npm run preview -- <path-to-json> [--frame <n>] [--time <sec>] [--out <preview.png>]");
    process.exit(1);
  }

  const jsonPath = args[0];
  let outputPath = "preview.png";
  let frame = 30;
  let timeSeconds: number | undefined;

  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--out" && args[i + 1]) {
      outputPath = args[i + 1];
      i++;
    } else if (args[i] === "--frame" && args[i + 1]) {
      frame = parseInt(args[i + 1], 10);
      i++;
    } else if (args[i] === "--time" && args[i + 1]) {
      timeSeconds = parseFloat(args[i + 1]);
      i++;
    }
  }

  const resolvedJsonPath = path.resolve(process.cwd(), jsonPath);
  if (!fs.existsSync(resolvedJsonPath)) {
    console.error(`File not found: ${resolvedJsonPath}`);
    process.exit(1);
  }

  const rawData = JSON.parse(fs.readFileSync(resolvedJsonPath, "utf-8"));
  const parseResult = ReelSpecSchema.safeParse(rawData);
  if (!parseResult.success) {
    console.error("[CLI] Schema validation failed:", formatZodErrors(parseResult.error));
    process.exit(1);
  }

  let spec = parseResult.data;
  if (spec.audio?.[0]?.src && fs.existsSync(spec.audio[0].src)) {
    spec = await resolveSceneTimingsFromAudio(spec, spec.audio[0].src);
  }

  // Prepare assets for offline rendering
  spec = await prepareJobAssets(spec, path.resolve("data/temp/preview"));

  const resolvedOut = path.resolve(process.cwd(), outputPath);
  console.log(`[CLI] Rendering preview still frame to ${resolvedOut}...`);
  const startTime = Date.now();

  await renderReelStill({
    spec,
    outputPath: resolvedOut,
    frame,
    timeSeconds,
  });

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`[CLI] Preview still rendered in ${elapsed}s: ${resolvedOut}`);
}

main().catch((err) => {
  console.error("[CLI] Error:", err);
  process.exit(1);
});
