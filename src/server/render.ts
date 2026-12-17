import fs from "fs";
import path from "path";
import { bundle } from "@remotion/bundler";
import {
  ensureBrowser,
  renderMedia,
  renderStill,
  selectComposition,
  type CancelSignal,
  type RenderMediaOnProgress,
} from "@remotion/renderer";
import ffmpegPath from "ffmpeg-static";
import type { ReelSpec } from "../schema/reel.js";

// Ensure ffmpeg directory is in PATH for Remotion and child processes
if (ffmpegPath) {
  const dir = path.dirname(String(ffmpegPath));
  if (!process.env.PATH?.includes(dir)) {
    process.env.PATH = `${dir}:${process.env.PATH}`;
  }
}

let cachedBundleUrl: string | null = null;
let bundlingPromise: Promise<string> | null = null;

const PREBUILT_BUNDLE_DIR = path.resolve(process.cwd(), "dist/remotion-bundle");

export function getRemotionWebpackOverride() {
  return (currentConfig: any) => ({
    ...currentConfig,
    resolve: {
      ...currentConfig.resolve,
      extensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
      extensionAlias: {
        ".js": [".ts", ".tsx", ".js"],
      },
    },
    module: {
      ...currentConfig.module,
      rules: [
        ...(currentConfig.module?.rules ?? []),
        {
          test: /\.(ttf|woff|woff2|eot|otf)$/i,
          type: "asset/resource",
        },
      ],
    },
  });
}

export async function getOrCreateBundle(): Promise<string> {
  if (cachedBundleUrl) {
    return cachedBundleUrl;
  }

  if (fs.existsSync(path.join(PREBUILT_BUNDLE_DIR, "index.html"))) {
    console.log(`[Render] Using prebuilt Remotion bundle at ${PREBUILT_BUNDLE_DIR}`);
    cachedBundleUrl = PREBUILT_BUNDLE_DIR;
    return cachedBundleUrl;
  }

  if (bundlingPromise) {
    return bundlingPromise;
  }

  bundlingPromise = (async () => {
    const startMs = Date.now();
    try {
      const entryPoint = path.resolve(process.cwd(), "src/remotion/index.ts");
      console.log(`[Render] Bundling Remotion entry: ${entryPoint}`);
      const serveUrl = await bundle({
        entryPoint,
        // Ensure webpack handles .ttf files as assets
        webpackOverride: getRemotionWebpackOverride(),
      });
      cachedBundleUrl = serveUrl;
      console.log(`[Render] Remotion bundle ready in ${Date.now() - startMs}ms`);
      return serveUrl;
    } catch (err) {
      bundlingPromise = null;
      throw err;
    }
  })();

  return bundlingPromise;
}

export async function warmUpRenderer(): Promise<void> {
  const logLevel = process.env.NODE_ENV === "test" ? "error" : "info";
  try {
    console.log("[Render] Warming up Remotion bundle and browser...");
    await getOrCreateBundle();
    await ensureBrowser({ logLevel });
    console.log("[Render] Remotion warmup complete");
  } catch (err) {
    console.warn("[Render] Remotion warmup warning:", (err as Error).message);
  }
}

export interface RenderMediaOptions {
  spec: ReelSpec;
  outputPath: string;
  concurrency?: number;
  onProgress?: RenderMediaOnProgress;
  scale?: number;
  cancelSignal?: CancelSignal;
}

export async function renderReelToVideo({
  spec,
  outputPath,
  concurrency = 2,
  onProgress,
  scale = 1,
  cancelSignal,
}: RenderMediaOptions): Promise<{ durationInFrames: number; durationSeconds: number }> {
  const logLevel = process.env.NODE_ENV === "test" ? "error" : "info";
  const serveUrl = await getOrCreateBundle();

  console.log("[Render] Selecting composition...");
  const selectStart = Date.now();
  const composition = await selectComposition({
    serveUrl,
    id: "Reel",
    inputProps: spec,
    logLevel,
  });
  console.log(`[Render] Composition selected in ${Date.now() - selectStart}ms (${composition.durationInFrames} frames)`);

  const renderStart = Date.now();
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: outputPath,
    inputProps: spec,
    concurrency,
    scale,
    logLevel,
    cancelSignal,
    onProgress,
  });
  console.log(`[Render] renderMedia completed in ${Date.now() - renderStart}ms`);

  const fps = composition.fps || 30;
  const durationInFrames = composition.durationInFrames;
  const durationSeconds = durationInFrames / fps;

  return { durationInFrames, durationSeconds };
}

export interface RenderStillOptions {
  spec: ReelSpec;
  outputPath: string;
  frame?: number;
  timeSeconds?: number;
  scale?: number;
}

export async function renderReelStill({
  spec,
  outputPath,
  frame,
  timeSeconds,
  scale = 1,
}: RenderStillOptions): Promise<void> {
  const serveUrl = await getOrCreateBundle();

  const composition = await selectComposition({
    serveUrl,
    id: "Reel",
    inputProps: spec,
  });

  const fps = composition.fps || 30;
  let targetFrame = frame ?? 0;
  if (timeSeconds !== undefined) {
    targetFrame = Math.round(timeSeconds * fps);
  }

  // Clamp frame to valid range
  targetFrame = Math.max(0, Math.min(composition.durationInFrames - 1, targetFrame));

  await renderStill({
    composition,
    serveUrl,
    output: outputPath,
    inputProps: spec,
    frame: targetFrame,
    scale,
  });
}
