import path from "path";
import { bundle } from "@remotion/bundler";
import { ensureBrowser } from "@remotion/renderer";
import { getRemotionWebpackOverride } from "../server/render.js";

async function main() {
  const entryPoint = path.resolve(process.cwd(), "src/remotion/index.ts");
  const outDir = path.resolve(process.cwd(), "dist/remotion-bundle");

  console.log(`[Build] Bundling Remotion entry ${entryPoint} -> ${outDir}`);
  await bundle({
    entryPoint,
    outDir,
    webpackOverride: getRemotionWebpackOverride(),
  });
  console.log("[Build] Remotion bundle created");

  console.log("[Build] Ensuring Remotion browser is installed...");
  await ensureBrowser({ logLevel: "info" });
  console.log("[Build] Remotion browser ready");
}

main().catch((err) => {
  console.error("[Build] Failed:", err);
  process.exit(1);
});
