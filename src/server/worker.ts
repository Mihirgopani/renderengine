import crypto from "crypto";
import fs from "fs";
import path from "path";
import { makeCancelSignal } from "@remotion/renderer";
import { Worker, type Job } from "bullmq";
import { prepareJobAssets } from "./assets.js";
import { resolveSceneTimingsFromAudio } from "./audio.js";
import { config } from "./config.js";
import { runPreflightChecks } from "./preflight.js";
import {
  getRedisConnection,
  memoryJobStore,
  type RenderJobData,
  type RenderJobStatus,
} from "./queue.js";
import { renderReelStill, renderReelToVideo } from "./render.js";
import { createStorageDriver } from "./storage.js";

const storage = createStorageDriver();

export async function sendWebhook(
  url: string,
  payload: any,
  secret: string
): Promise<void> {
  const body = JSON.stringify(payload);
  const signature = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest("hex");

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-signature": `sha256=${signature}`,
        },
        body,
        signal: AbortSignal.timeout(10000), // 10s timeout
      });
      if (res.ok) {
        return;
      }
    } catch (err) {
      if (attempt === 3) {
        console.warn(`[Webhook] Failed delivering to ${url} after 3 attempts:`, (err as Error).message);
      } else {
        await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt)));
      }
    }
  }
}

/**
 * Complete pipeline for processing a render job
 */
export async function processJob(
  jobData: RenderJobData,
  onProgress?: (progress: number) => void
): Promise<RenderJobStatus["result"]> {
  const { jobId } = jobData;
  const tempDir = path.resolve(`data/temp/${jobId}`);
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  // Update status: downloading
  const jobState = memoryJobStore.get(jobId) || {
    id: jobId,
    status: "queued" as const,
    progress: 0,
    warnings: jobData.warnings || [],
    createdAt: jobData.createdAt || Date.now(),
  };
  jobState.startedAt = Date.now();
  jobState.status = "downloading";
  memoryJobStore.set(jobId, jobState);

  const { cancelSignal, cancel } = makeCancelSignal();
  let timeoutId: NodeJS.Timeout | null = null;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        cancel();
        reject(new Error(`Render job exceeded maxJobSeconds (${config.maxJobSeconds}s)`));
      }, config.maxJobSeconds * 1000);
      timeoutId.unref();
    });

    // 1. Download & prepare assets (SSRF, size, magic bytes, sanitize)
    let spec = await prepareJobAssets(jobData.spec, tempDir, config.allowedHosts);

    // 2. Resolve timing from audio
    const primaryAudio = spec.audio?.[0]?.src;
    if (primaryAudio) {
      spec = await resolveSceneTimingsFromAudio(spec, primaryAudio);
    }

    // 3. Preflight warnings
    const preflightWarnings = runPreflightChecks(spec);
    jobState.warnings = [...jobData.warnings, ...preflightWarnings];

    // 4. Update status: rendering
    jobState.status = "rendering";
    jobState.progress = 0.05;
    onProgress?.(0.05);

    const videoOutPath = path.join(tempDir, "output.mp4");
    const posterOutPath = path.join(tempDir, "poster.png");

    // 5. Render video (bounded by maxJobSeconds)
    const { durationInFrames, durationSeconds } = await Promise.race([
      renderReelToVideo({
        spec,
        outputPath: videoOutPath,
        concurrency: config.renderConcurrency,
        cancelSignal,
        onProgress: (p: { progress: number; renderedFrames: number }) => {
          const prog = 0.05 + p.progress * 0.85; // 5% to 90%
          jobState.progress = parseFloat(prog.toFixed(2));
          onProgress?.(jobState.progress);
        },
      }),
      timeoutPromise,
    ]);

    // 6. Extract poster image (first second or mid-point)
    jobState.progress = 0.92;
    onProgress?.(0.92);
    await renderReelStill({
      spec,
      outputPath: posterOutPath,
      frame: Math.min(15, durationInFrames - 1),
    });

    // 7. Verify outputs and store
    if (!fs.existsSync(videoOutPath) || fs.statSync(videoOutPath).size === 0) {
      throw new Error("Render completed but output video file was not generated");
    }

    const videoBuffer = fs.readFileSync(videoOutPath);
    const posterBuffer = fs.existsSync(posterOutPath) ? fs.readFileSync(posterOutPath) : Buffer.from("");

    const videoRelativePath = `reels/${jobId}/video.mp4`;
    const posterRelativePath = `reels/${jobId}/poster.png`;

    const videoUrl = await storage.saveFile(videoBuffer, videoRelativePath, "video/mp4");
    const posterUrl = await storage.saveFile(posterBuffer, posterRelativePath, "image/png");

    const sizeBytes = videoBuffer.length;
    const result = {
      videoUrl,
      posterUrl,
      durationSeconds: parseFloat(durationSeconds.toFixed(2)),
      sizeBytes,
    };

    // 8. Update state: done
    jobState.status = "done";
    jobState.progress = 1.0;
    jobState.result = result;
    jobState.completedAt = Date.now();
    onProgress?.(1.0);

    // 9. Send webhook if callbackUrl provided
    if (spec.callbackUrl) {
      sendWebhook(
        spec.callbackUrl,
        {
          jobId,
          status: "done",
          result,
          warnings: jobState.warnings,
        },
        config.webhookSecret
      ).catch((err) => console.warn(`[Webhook] Error:`, err));
    }

    return result;
  } catch (err) {
    jobState.status = "failed";
    jobState.completedAt = Date.now();
    jobState.error = {
      code: "RENDER_FAILED",
      message: (err as Error).message || "Render failed",
    };

    if (jobData.spec?.callbackUrl) {
      sendWebhook(
        jobData.spec.callbackUrl,
        {
          jobId,
          status: "failed",
          error: jobState.error,
        },
        config.webhookSecret
      ).catch(() => {});
    }

    throw err;
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    // 10. Clean up temp folder
    try {
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    } catch (cleanErr) {
      console.warn(`[Cleanup] Could not remove temp dir ${tempDir}:`, cleanErr);
    }
  }
}

export function startWorker(): Worker<RenderJobData> {
  const connection = getRedisConnection();
  console.log(`[Worker] Starting BullMQ worker (concurrency: ${config.workerConcurrency})...`);

  const worker = new Worker<RenderJobData>(
    "reel-renders",
    async (job: Job<RenderJobData>) => {
      console.log(`[Worker] Picking up job ${job.data.jobId}...`);
      return await processJob(job.data, (progress) => {
        job.updateProgress(progress).catch(() => {});
      });
    },
    {
      connection,
      concurrency: config.workerConcurrency,
      lockDuration: config.maxJobSeconds * 1000,
    }
  );

  worker.on("completed", (job) => {
    console.log(`[Worker] Job ${job.data.jobId} completed successfully!`);
  });

  worker.on("failed", (job, err) => {
    console.error(`[Worker] Job ${job?.data.jobId} failed:`, err);
  });

  return worker;
}

// Start if executed directly via CLI
if (process.argv[1] && process.argv[1].endsWith("worker.ts")) {
  startWorker();
}
