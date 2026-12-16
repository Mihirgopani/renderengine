import fs from "fs";
import path from "path";
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import { authHook } from "./auth.js";
import { cleanExpiredOutputs } from "./cleanup.js";
import { config } from "./config.js";
import { isBrowserRequest, renderNotFoundHtml } from "./notFoundPage.js";
import { getQueueStats, isRedisAvailable } from "./queue.js";
import { warmUpRenderer } from "./render.js";
import { jobsRoutes } from "./routes/jobs.js";
import { previewRoutes } from "./routes/preview.js";
import { rateLimitHook, securityHeadersHook } from "./security.js";
import { startWorker } from "./worker.js";

export function buildApp(): FastifyInstance {
  const app = Fastify({
    trustProxy: config.trustProxy,
    logger: {
      level: "info",
      redact: ["req.headers['x-api-key']", "req.headers.authorization"],
    },
    bodyLimit: 50 * 1024 * 1024, // 50MB
  });

  // CORS: allowlisted origins if configured; disabled in production unless allowlisted; open in dev
  const corsOrigin =
    config.corsAllowedOrigins.length > 0
      ? config.corsAllowedOrigins
      : config.isProduction
        ? false
        : true;

  app.register(cors, {
    origin: corsOrigin,
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "x-api-key"],
  });

  // Security headers on all responses
  app.addHook("onSend", securityHeadersHook);

  // Rate limiting on all requests
  app.addHook("onRequest", rateLimitHook);

  // Static files server restricted strictly to rendered reels (never exposes temp/ assets)
  const reelsDir = path.resolve(config.storageDir, "reels");
  if (!fs.existsSync(reelsDir)) {
    fs.mkdirSync(reelsDir, { recursive: true });
  }
  app.register(fastifyStatic, {
    root: reelsDir,
    prefix: "/files/reels/",
    index: false,
    list: false,
    dotfiles: "deny",
  });

  // Auth Hook (enforces x-api-key on /v1/* endpoints)
  app.addHook("preHandler", authHook);

  // Health endpoint
  app.get("/v1/health", async () => {
    const stats = getQueueStats();

    return {
      status: "healthy",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      concurrency: {
        workerConcurrency: config.workerConcurrency,
        renderConcurrency: config.renderConcurrency,
        mode: stats.mode,
      },
      queue: {
        queued: stats.queued,
        active: stats.active,
        running: stats.active, // backwards compatibility
        done: stats.done,
        failed: stats.failed,
        total: stats.total,
      },
    };
  });

  // Routes
  app.register(jobsRoutes, { prefix: "/v1" });
  app.register(previewRoutes, { prefix: "/v1" });

  // Custom 404 handler: branded ScalyFied HTML page for browsers, JSON for API clients
  app.setNotFoundHandler((request, reply) => {
    if (isBrowserRequest(request)) {
      return reply
        .status(404)
        .type("text/html; charset=utf-8")
        .send(renderNotFoundHtml(config.brandHomeUrl));
    }

    return reply.status(404).send({
      error: {
        code: "NOT_FOUND",
        message: "The requested endpoint was not found",
      },
    });
  });

  return app;
}

export async function startServer(): Promise<FastifyInstance> {
  const app = buildApp();
  try {
    if (config.isProduction && config.apiKeysHashed.length === 0) {
      console.warn(
        "[Security] WARNING: NODE_ENV=production with empty API_KEYS_HASHED — all authenticated /v1/* endpoints will reject requests."
      );
    }

    await app.listen({ port: config.port, host: config.host });
    console.log(`[Server] Reel Render Engine API listening on http://${config.host}:${config.port}`);

    if (config.nodeEnv !== "test") {
      warmUpRenderer();
    }

    // Run retention cleanup on startup and every 6 hours
    cleanExpiredOutputs();
    const cleanupTimer = setInterval(() => {
      cleanExpiredOutputs();
    }, 6 * 60 * 60 * 1000);
    cleanupTimer.unref();

    isRedisAvailable()
      .then((redisReady) => {
        if (redisReady) {
          console.log(
            `[Server] Redis detected. Initializing BullMQ worker pool (concurrency: ${config.workerConcurrency})...`
          );
          startWorker();
        } else {
          console.log(
            `[Server] Initializing in-memory concurrent worker pool (concurrency: ${config.workerConcurrency})...`
          );
        }
      })
      .catch((err) => {
        console.warn("[Server] Redis availability check failed:", err);
      });
  } catch (err: any) {
    if (err?.code === "EADDRINUSE") {
      console.error(
        `\n❌ Port ${config.port} is already in use by another process.\n👉 Run: kill -9 $(lsof -t -i:${config.port})\n`
      );
    } else {
      app.log.error(err);
    }
    process.exit(1);
  }
  return app;
}

