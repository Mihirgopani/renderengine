import crypto from "crypto";
import type { FastifyPluginAsync } from "fastify";
import { config } from "../config.js";
import { validateAndPreflight } from "../preflight.js";
import {
  cancelJobById,
  enqueueRenderJob,
  getJobsList,
  getJobState,
  getQueueStats,
  type RenderJobStatus,
} from "../queue.js";
import { validateSafeUrl } from "../ssrf.js";

export const jobsRoutes: FastifyPluginAsync = async (fastify) => {
  // POST /v1/jobs - Submit a scene specification to be rendered
  fastify.post("/jobs", async (request, reply) => {
    const rawData = request.body;

    // Validate and preflight
    const validation = validateAndPreflight(rawData);
    if (!validation.valid || !validation.data) {
      return reply.status(422).send({
        error: {
          code: "VALIDATION_FAILED",
          message: "Scene specification validation failed",
          details: validation.errors,
        },
      });
    }

    const spec = validation.data;
    const warnings = validation.warnings;

    // SSRF protection on callbackUrl if provided
    if (spec.callbackUrl) {
      try {
        await validateSafeUrl(spec.callbackUrl);
      } catch (err) {
        return reply.status(422).send({
          error: {
            code: "VALIDATION_FAILED",
            message: "Scene specification validation failed",
            details: [
              {
                path: "callbackUrl",
                message: (err as Error).message,
              },
            ],
          },
        });
      }
    }

    // Protect queue from unbounded flooding
    const stats = getQueueStats();
    if (stats.queued + stats.active >= config.maxQueuedJobs) {
      return reply.status(503).send({
        error: {
          code: "QUEUE_FULL",
          message: `Render queue is at capacity (${config.maxQueuedJobs} jobs). Please retry later.`,
        },
      });
    }

    const jobId = `job_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

    // Enqueue job to concurrent queue manager
    await enqueueRenderJob(jobId, spec, warnings);

    return reply.status(202).send({
      jobId,
      status: "queued",
      warnings,
    });
  });

  // GET /v1/jobs - List active and recent jobs with queue statistics
  fastify.get<{
    Querystring: {
      status?: RenderJobStatus["status"];
      limit?: string;
      offset?: string;
    };
  }>("/jobs", async (request, reply) => {
    const { status, limit, offset } = request.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit || "50", 10), 1), 100);
    const parsedOffset = Math.max(parseInt(offset || "0", 10), 0);

    const jobs = getJobsList({
      status,
      limit: parsedLimit,
      offset: parsedOffset,
    });
    const stats = getQueueStats();

    return reply.send({
      stats,
      jobs,
    });
  });

  // GET /v1/jobs/:id - Get status and results for a specific job
  fastify.get<{ Params: { id: string } }>("/jobs/:id", async (request, reply) => {
    const { id } = request.params;
    const jobState = await getJobState(id);

    if (!jobState) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: `Job '${id}' not found`,
        },
      });
    }

    return reply.send(jobState);
  });

  // DELETE /v1/jobs/:id - Cancel a queued or active job
  fastify.delete<{ Params: { id: string } }>("/jobs/:id", async (request, reply) => {
    const { id } = request.params;
    const cancelled = await cancelJobById(id);

    if (!cancelled) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: `Job '${id}' not found or cannot be cancelled`,
        },
      });
    }

    return reply.send({
      message: `Job '${id}' cancelled`,
      success: true,
    });
  });
};
