import { beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/server/app.js";
import { config } from "../src/server/config.js";
import { ReelSpecSchema } from "../src/schema/reel.js";
import {
  cancelJobById,
  clearQueueForTesting,
  enqueueRenderJob,
  getJobsList,
  getJobState,
  getQueueStats,
  setCustomJobProcessor,
  type RenderJobData,
} from "../src/server/queue.js";

describe("Concurrent Job Processing & Queue Architecture", () => {
  const app = buildApp();
  const validKey = "test-key-123";

  beforeEach(() => {
    clearQueueForTesting();
  });

  const sampleSpec = ReelSpecSchema.parse({
    schemaVersion: 1,
    canvas: { width: 720, height: 1280, fps: 30 },
    scenes: [
      {
        id: "s1",
        duration: 1,
        elements: [
          {
            id: "t1",
            type: "text" as const,
            text: "Concurrency Test",
            style: { fontSize: 40, color: "#ffffff" },
          },
        ],
      },
    ],
  });

  it("should enforce workerConcurrency limit and queue excess tasks", async () => {
    const originalConcurrency = config.workerConcurrency;
    config.workerConcurrency = 2;

    const startedJobs: string[] = [];
    const finishedJobs: string[] = [];

    // Mock processor with controlled delay
    setCustomJobProcessor(async (jobData: RenderJobData) => {
      startedJobs.push(jobData.jobId);
      // Simulate rendering work
      await new Promise((r) => setTimeout(r, 150));
      finishedJobs.push(jobData.jobId);
      return {
        videoUrl: `http://localhost/files/${jobData.jobId}.mp4`,
        posterUrl: `http://localhost/files/${jobData.jobId}.png`,
        durationSeconds: 1,
        sizeBytes: 1024,
      };
    });

    // Enqueue 4 jobs simultaneously
    await enqueueRenderJob("job_c1", sampleSpec, []);
    await enqueueRenderJob("job_c2", sampleSpec, []);
    await enqueueRenderJob("job_c3", sampleSpec, []);
    await enqueueRenderJob("job_c4", sampleSpec, []);

    // Immediately check queue stats: exactly 2 active, 2 queued
    const statsInitial = getQueueStats();
    expect(statsInitial.concurrencyLimit).toBe(2);
    expect(statsInitial.active).toBe(2);
    expect(statsInitial.queued).toBe(2);
    expect(statsInitial.total).toBe(4);

    expect(startedJobs).toEqual(["job_c1", "job_c2"]);

    // Verify individual states
    const s1 = await getJobState("job_c1");
    const s2 = await getJobState("job_c2");
    const s3 = await getJobState("job_c3");
    const s4 = await getJobState("job_c4");

    expect(["downloading", "rendering"]).toContain(s1?.status);
    expect(["downloading", "rendering"]).toContain(s2?.status);
    expect(s3?.status).toBe("queued");
    expect(s4?.status).toBe("queued");

    // Wait for first batch to complete (150ms + margin)
    await new Promise((r) => setTimeout(r, 200));

    expect(finishedJobs).toContain("job_c1");
    expect(finishedJobs).toContain("job_c2");
    expect(startedJobs).toContain("job_c3");
    expect(startedJobs).toContain("job_c4");

    // Wait for second batch to complete
    await new Promise((r) => setTimeout(r, 200));

    expect(finishedJobs).toHaveLength(4);
    const statsFinal = getQueueStats();
    expect(statsFinal.queued).toBe(0);
    expect(statsFinal.active).toBe(0);
    expect(statsFinal.done).toBe(4);

    // Restore
    config.workerConcurrency = originalConcurrency;
    setCustomJobProcessor(null);
  });

  it("should cancel a job waiting in queue before it starts executing", async () => {
    config.workerConcurrency = 1;

    let job2Started = false;

    setCustomJobProcessor(async (jobData: RenderJobData) => {
      if (jobData.jobId === "job_cancel_2") {
        job2Started = true;
      }
      await new Promise((r) => setTimeout(r, 100));
      return {
        videoUrl: `http://localhost/files/${jobData.jobId}.mp4`,
        posterUrl: `http://localhost/files/${jobData.jobId}.png`,
        durationSeconds: 1,
        sizeBytes: 1024,
      };
    });

    await enqueueRenderJob("job_cancel_1", sampleSpec, []);
    await enqueueRenderJob("job_cancel_2", sampleSpec, []);

    // Job 2 is currently queued
    const s2Before = await getJobState("job_cancel_2");
    expect(s2Before?.status).toBe("queued");

    // Cancel job 2
    const cancelled = await cancelJobById("job_cancel_2");
    expect(cancelled).toBe(true);

    const s2After = await getJobState("job_cancel_2");
    expect(s2After?.status).toBe("failed");
    expect(s2After?.error?.code).toBe("CANCELLED");

    // Wait for job 1 to finish
    await new Promise((r) => setTimeout(r, 150));

    // Job 2 must never have started
    expect(job2Started).toBe(false);

    setCustomJobProcessor(null);
  });

  it("should support GET /v1/jobs with pagination and status filters", async () => {
    // Populate some jobs
    await enqueueRenderJob("job_list_1", sampleSpec, []);
    await enqueueRenderJob("job_list_2", sampleSpec, []);

    const res = await app.inject({
      method: "GET",
      url: "/v1/jobs?limit=10",
      headers: { "x-api-key": validKey },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.stats).toBeDefined();
    expect(body.jobs.length).toBeGreaterThanOrEqual(2);
    expect(body.stats.concurrencyLimit).toBeGreaterThanOrEqual(1);
  });

  it("should report queue and concurrency info on GET /v1/health", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/health",
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.status).toBe("healthy");
    expect(body.concurrency).toBeDefined();
    expect(body.concurrency.workerConcurrency).toBe(config.workerConcurrency);
    expect(body.queue.queued).toBeDefined();
    expect(body.queue.active).toBeDefined();
  });

  it("should process two real video render jobs in parallel without collision", async () => {
    // Submit 2 real small render jobs simultaneously
    const res1 = await app.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: { "x-api-key": validKey },
      payload: {
        schemaVersion: 1,
        canvas: { width: 540, height: 960, fps: 30 },
        scenes: [
          {
            id: "s1",
            duration: 1,
            elements: [
              {
                id: "t1",
                type: "text",
                text: "Parallel Reel A",
                style: { fontSize: 40, color: "#ffffff" },
              },
            ],
          },
        ],
      },
    });

    const res2 = await app.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: { "x-api-key": validKey },
      payload: {
        schemaVersion: 1,
        canvas: { width: 540, height: 960, fps: 30 },
        scenes: [
          {
            id: "s1",
            duration: 1,
            elements: [
              {
                id: "t2",
                type: "text",
                text: "Parallel Reel B",
                style: { fontSize: 40, color: "#ffaa00" },
              },
            ],
          },
        ],
      },
    });

    expect(res1.statusCode).toBe(202);
    expect(res2.statusCode).toBe(202);

    const job1Id = JSON.parse(res1.body).jobId;
    const job2Id = JSON.parse(res2.body).jobId;

    expect(job1Id).not.toBe(job2Id);

    // Poll both jobs until done (timeout 30s)
    const startTime = Date.now();
    let job1Done = false;
    let job2Done = false;
    let job1Result: any = null;
    let job2Result: any = null;

    while (Date.now() - startTime < 30000 && (!job1Done || !job2Done)) {
      if (!job1Done) {
        const s1 = await app.inject({
          method: "GET",
          url: `/v1/jobs/${job1Id}`,
          headers: { "x-api-key": validKey },
        });
        const b1 = JSON.parse(s1.body);
        if (b1.status === "done") {
          job1Done = true;
          job1Result = b1.result;
        } else if (b1.status === "failed") {
          throw new Error(`Job 1 failed: ${JSON.stringify(b1.error)}`);
        }
      }

      if (!job2Done) {
        const s2 = await app.inject({
          method: "GET",
          url: `/v1/jobs/${job2Id}`,
          headers: { "x-api-key": validKey },
        });
        const b2 = JSON.parse(s2.body);
        if (b2.status === "done") {
          job2Done = true;
          job2Result = b2.result;
        } else if (b2.status === "failed") {
          throw new Error(`Job 2 failed: ${JSON.stringify(b2.error)}`);
        }
      }

      if (!job1Done || !job2Done) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }

    expect(job1Done).toBe(true);
    expect(job2Done).toBe(true);
    expect(job1Result.sizeBytes).toBeGreaterThan(1000);
    expect(job2Result.sizeBytes).toBeGreaterThan(1000);
    expect(job1Result.videoUrl).toContain(job1Id);
    expect(job2Result.videoUrl).toContain(job2Id);
  }, 35000);
});
