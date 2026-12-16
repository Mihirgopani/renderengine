import path from "path";
import { bundle } from "@remotion/bundler";
import {
  renderMedia,
  renderStill,
  selectComposition,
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

export async function getOrCreateBundle(): Promise<string> {
  if (cachedBundleUrl) {
    return cachedBundleUrl;
  }

  if (bundlingPromise) {
    return bundlingPromise;
  }

  bundlingPromise = (async () => {
    try {
      const entryPoint = path.resolve(process.cwd(), "src/remotion/index.ts");
      const serveUrl = await bundle({
        entryPoint,
        // Ensure webpack handles .ttf files as assets
        webpackOverride: (currentConfig) => {
          return {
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
          };
        },
      });
      cachedBundleUrl = serveUrl;
      return serveUrl;
    } catch (err) {
      bundlingPromise = null;
      throw err;
    }
  })();

  return bundlingPromise;
}

export interface RenderMediaOptions {
  spec: ReelSpec;
  outputPath: string;
  concurrency?: number;
  onProgress?: RenderMediaOnProgress;
  scale?: number;
}

export async function renderReelToVideo({
  spec,
  outputPath,
  concurrency = 2,
  onProgress,
  scale = 1,
}: RenderMediaOptions): Promise<{ durationInFrames: number; durationSeconds: number }> {
  const serveUrl = await getOrCreateBundle();

  const composition = await selectComposition({
    serveUrl,
    id: "Reel",
    inputProps: spec,
  });

  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: outputPath,
    inputProps: spec,
    concurrency,
    scale,
    onProgress,
  });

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
