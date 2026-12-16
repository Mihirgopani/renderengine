import dotenv from "dotenv";
dotenv.config();

const nodeEnv = process.env.NODE_ENV || "development";

export const config = {
  nodeEnv,
  isProduction: nodeEnv === "production",
  port: parseInt(process.env.PORT || "8080", 10),
  host: process.env.HOST || "0.0.0.0",
  trustProxy: process.env.TRUST_PROXY === "true",
  apiKeysHashed: (process.env.API_KEYS_HASHED || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean),
  corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || "60", 10),
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "60000", 10),
  publicRateLimitMax: parseInt(process.env.PUBLIC_RATE_LIMIT_MAX || "120", 10),
  maxQueuedJobs: parseInt(process.env.MAX_QUEUED_JOBS || "50", 10),
  brandHomeUrl: process.env.BRAND_HOME_URL || "https://scalyfied.com",
  redisUrl: process.env.REDIS_URL || "redis://127.0.0.1:6379",
  workerConcurrency: parseInt(
    process.env.WORKER_CONCURRENCY || (nodeEnv === "production" ? "1" : "2"),
    10
  ),
  renderConcurrency: parseInt(
    process.env.RENDER_CONCURRENCY || (nodeEnv === "production" ? "1" : "2"),
    10
  ),
  storageDriver: process.env.STORAGE_DRIVER || "local",
  storageDir: process.env.STORAGE_DIR || "./data",
  publicBaseUrl: process.env.PUBLIC_BASE_URL || "http://localhost:8080",
  allowedHosts: (process.env.ASSET_ALLOWED_HOSTS || "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean),
  maxJobSeconds: parseInt(process.env.MAX_JOB_SECONDS || "300", 10),
  retentionDays: parseInt(process.env.RETENTION_DAYS || "7", 10),
  webhookSecret: process.env.WEBHOOK_SECRET || "default-secret",
};
