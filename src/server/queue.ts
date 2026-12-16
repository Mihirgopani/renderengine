import { Queue, type Job } from "bullmq";
import { Redis } from "ioredis";
import { config } from "./config.js";
import type { PreflightWarning, ReelSpec } from "../schema/reel.js";

export interface RenderJobData {
  jobId: string;
  spec: ReelSpec;
  warnings: PreflightWarning[];
  createdAt: number;
}

export interface RenderJobStatus {
  id: string;
  status: "queued" | "downloading" | "rendering" | "done" | "failed";
  progress: number;
  warnings: PreflightWarning[];
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  result?: {
    videoUrl: string;
    posterUrl: string;
    durationSeconds: number;
    sizeBytes: number;
  };
}

export interface QueueStats {
  mode: "redis" | "memory";
  concurrencyLimit: number;
  queued: number;
  active: number;
  done: number;
  failed: number;
  total: number;
}

export type JobProcessor = (
  jobData: RenderJobData,
  onProgress?: (progress: number) => void
) => Promise<RenderJobStatus["result"]>;

let customJobProcessor: JobProcessor | null = null;
export function setCustomJobProcessor(processor: JobProcessor | null) {
  customJobProcessor = processor;
}

async function getJobProcessor(): Promise<JobProcessor> {
  if (customJobProcessor) {
    return customJobProcessor;
  }
  const { processJob } = await import("./worker.js");
  return processJob;
}

// In-memory job state store for status tracking and non-redis environments
export const memoryJobStore = new Map<string, RenderJobStatus>();

// In-memory FIFO queue and active job tracker
const waitingQueue: RenderJobData[] = [];
const activeJobs = new Map<string, { jobData: RenderJobData; promise: Promise<any> }>();

let redisConnection: Redis | null = null;
let renderQueue: Queue<RenderJobData> | null = null;
let redisAvailable: boolean | null = null;
let redisCheckPromise: Promise<boolean> | null = null;

export async function isRedisAvailable(): Promise<boolean> {
  if (redisAvailable !== null) return redisAvailable;
  if (redisCheckPromise) return redisCheckPromise;

  redisCheckPromise = (async () => {
    try {
      const client = new Redis(config.redisUrl, {
        connectTimeout: 1000,
        maxRetriesPerRequest: 0,
        retryStrategy: () => null,
        lazyConnect: true,
      });
      client.on("error", () => {}); // silence connection error during probe
      await client.connect();
      await client.ping();
      await client.disconnect();
      redisAvailable = true;
      console.log(`[Queue] Connected to Redis at ${config.redisUrl}`);
      return true;
    } catch {
      redisAvailable = false;
      console.log(
        `[Queue] Redis is offline. Running in-memory concurrent worker pool (concurrency: ${config.workerConcurrency}).`
      );
      return false;
    }
  })();

  return redisCheckPromise;
}

export function getRedisConnection(): Redis {
  if (!redisConnection) {
    redisConnection = new Redis(config.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 2) return null; // stop retry if redis not available
        return 1000;
      },
    });
    redisConnection.on("error", (err) => {
      // Suppress noisy crash logs if redis is not running in local test mode
      console.warn(`[Redis] Connection warning: ${err.message}`);
    });
  }
  return redisConnection;
}

export function getRenderQueue(): Queue<RenderJobData> {
  if (!renderQueue) {
    const connection = getRedisConnection();
    renderQueue = new Queue<RenderJobData>("reel-renders", {
      connection,
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    });
  }
  return renderQueue;
}

/**
 * Dispatches queued jobs in in-memory mode up to config.workerConcurrency
 */
export function dispatchNext(): void {
  while (activeJobs.size < config.workerConcurrency && waitingQueue.length > 0) {
    const jobData = waitingQueue.shift()!;
    const { jobId } = jobData;

    // Verify job was not cancelled while waiting
    const current = memoryJobStore.get(jobId);
    if (current?.status === "failed") {
      continue;
    }

    if (current) {
      current.status = "rendering";
      current.startedAt = Date.now();
    }

    const jobPromise = (async () => {
      try {
        const processor = await getJobProcessor();
        console.log(
          `[Queue] Starting job ${jobId} (active: ${activeJobs.size}/${config.workerConcurrency}, waiting: ${waitingQueue.length})`
        );
        const result = await processor(jobData, (prog) => {
          const state = memoryJobStore.get(jobId);
          if (state && state.status !== "failed") {
            state.progress = prog;
          }
        });
        const state = memoryJobStore.get(jobId);
        if (state && state.status !== "failed") {
          state.status = "done";
          state.progress = 1.0;
          if (result) {
            state.result = result;
          }
          state.completedAt = Date.now();
        }
        console.log(`[Queue] Completed job ${jobId}`);
      } catch (err) {
        console.error(`[Queue] Job ${jobId} failed with error:`, (err as Error).message);
      } finally {
        activeJobs.delete(jobId);
        // Automatically dispatch next job in queue as soon as a slot frees up
        dispatchNext();
      }
    })();

    activeJobs.set(jobId, { jobData, promise: jobPromise });
  }
}

export async function enqueueRenderJob(
  jobId: string,
  spec: ReelSpec,
  warnings: PreflightWarning[]
): Promise<string> {
  const createdAt = Date.now();
  const jobData: RenderJobData = {
    jobId,
    spec,
    warnings,
    createdAt,
  };

  // Register initial queued state in store
  memoryJobStore.set(jobId, {
    id: jobId,
    status: "queued",
    progress: 0,
    warnings,
    createdAt,
  });

  const redisReady = await isRedisAvailable();
  if (redisReady) {
    try {
      const queue = getRenderQueue();
      await queue.add("render", jobData, { jobId });
      return jobId;
    } catch (err) {
      console.warn(
        `[Queue] Could not enqueue to Redis (${(err as Error).message}). Falling back to in-memory queue.`
      );
    }
  }

  // In-memory queue mode
  waitingQueue.push(jobData);
  dispatchNext();

  return jobId;
}

export async function getJobState(jobId: string): Promise<RenderJobStatus | null> {
  // Check memory store first
  const mem = memoryJobStore.get(jobId);
  if (mem) {
    return mem;
  }

  try {
    const queue = getRenderQueue();
    const job = await queue.getJob(jobId);
    if (!job) return null;

    const state = await job.getState();
    const progress = (job.progress as number) || 0;

    let status: RenderJobStatus["status"] = "queued";
    if (state === "active") status = "rendering";
    else if (state === "completed") status = "done";
    else if (state === "failed") status = "failed";

    return {
      id: jobId,
      status,
      progress,
      warnings: job.data.warnings || [],
      createdAt: job.data.createdAt || Date.now(),
      result: job.returnvalue,
      error: job.failedReason ? { code: "RENDER_ERROR", message: job.failedReason } : undefined,
    };
  } catch {
    return null;
  }
}

export interface GetJobsOptions {
  status?: RenderJobStatus["status"];
  limit?: number;
  offset?: number;
}

export function getJobsList(options: GetJobsOptions = {}): RenderJobStatus[] {
  const { status, limit = 50, offset = 0 } = options;
  let allJobs = Array.from(memoryJobStore.values());

  // Filter by status if provided
  if (status) {
    allJobs = allJobs.filter((j) => j.status === status);
  }

  // Sort descending by creation timestamp
  allJobs.sort((a, b) => b.createdAt - a.createdAt);

  return allJobs.slice(offset, offset + limit);
}

export function getQueueStats(): QueueStats {
  let done = 0;
  let failed = 0;

  for (const job of memoryJobStore.values()) {
    if (job.status === "done") done++;
    else if (job.status === "failed") failed++;
  }

  return {
    mode: redisAvailable ? "redis" : "memory",
    concurrencyLimit: config.workerConcurrency,
    queued: waitingQueue.length,
    active: activeJobs.size,
    done,
    failed,
    total: memoryJobStore.size,
  };
}

export async function cancelJobById(jobId: string): Promise<boolean> {
  let found = false;

  // 1. If job is waiting in in-memory queue, remove it immediately
  const waitIdx = waitingQueue.findIndex((item) => item.jobId === jobId);
  if (waitIdx !== -1) {
    waitingQueue.splice(waitIdx, 1);
    found = true;
  }

  // 2. Mark memory store as cancelled
  const existing = memoryJobStore.get(jobId);
  if (existing) {
    existing.status = "failed";
    existing.completedAt = Date.now();
    existing.error = { code: "CANCELLED", message: "Job cancelled by user" };
    found = true;
  }

  // 3. Remove from BullMQ if present and Redis is active
  try {
    const redisReady = await isRedisAvailable();
    if (redisReady) {
      const queue = getRenderQueue();
      const job = await queue.getJob(jobId);
      if (job) {
        await job.remove();
        found = true;
      }
    }
  } catch {
    // Ignore Redis errors during cancellation
  }

  return found;
}

/**
 * Resets in-memory queues and stores for testing purposes
 */
export function clearQueueForTesting(): void {
  waitingQueue.length = 0;
  activeJobs.clear();
  memoryJobStore.clear();
  customJobProcessor = null;
}
