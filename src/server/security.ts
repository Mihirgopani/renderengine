import crypto from "crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "./config.js";

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

// Periodically prune expired rate-limit buckets so memory stays bounded
const pruneTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets.entries()) {
    if (now >= bucket.resetAt) {
      buckets.delete(key);
    }
  }
}, 60_000);
pruneTimer.unref();

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  let bucket = buckets.get(key);

  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }

  bucket.count += 1;
  const remaining = Math.max(0, limit - bucket.count);
  return {
    allowed: bucket.count <= limit,
    remaining,
    resetAt: bucket.resetAt,
  };
}

export async function rateLimitHook(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const url = request.url;
  const isApiRoute = url.startsWith("/v1/") && !url.startsWith("/v1/health");

  const limit = isApiRoute ? config.rateLimitMax : config.publicRateLimitMax;
  if (limit <= 0) return;

  const apiKeyHeader = request.headers["x-api-key"];
  const rawKey = Array.isArray(apiKeyHeader) ? apiKeyHeader[0] : apiKeyHeader;
  const identity =
    isApiRoute && rawKey
      ? `key:${crypto.createHash("sha256").update(rawKey).digest("hex").slice(0, 16)}`
      : `ip:${request.ip || "unknown"}`;

  const bucketKey = `${isApiRoute ? "api" : "pub"}:${identity}`;
  const result = checkRateLimit(bucketKey, limit, config.rateLimitWindowMs);

  reply.header("X-RateLimit-Limit", String(limit));
  reply.header("X-RateLimit-Remaining", String(result.remaining));
  reply.header("X-RateLimit-Reset", String(Math.ceil(result.resetAt / 1000)));

  if (!result.allowed) {
    const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
    reply.header("Retry-After", String(retryAfter));
    reply.status(429).send({
      error: {
        code: "RATE_LIMITED",
        message: `Rate limit exceeded. Try again in ${retryAfter} seconds.`,
      },
    });
  }
}

export async function securityHeadersHook(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header("X-Frame-Options", "DENY");
  reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
  reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  reply.header("X-DNS-Prefetch-Control", "off");

  if (request.url.startsWith("/files/")) {
    reply.header("Cross-Origin-Resource-Policy", "cross-origin");
  }
}

export function clearRateLimitsForTesting(): void {
  buckets.clear();
}
