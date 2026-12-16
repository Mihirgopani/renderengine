import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/server/app.js";
import { config } from "../src/server/config.js";
import { clearRateLimitsForTesting } from "../src/server/security.js";

describe("Production Security Restrictions & Custom 404 Page", () => {
  const app = buildApp();
  const validKey = "test-key-123";

  const originalRateMax = config.rateLimitMax;
  const originalMaxQueued = config.maxQueuedJobs;
  const originalIsProd = config.isProduction;
  const originalKeys = [...config.apiKeysHashed];

  beforeEach(() => {
    clearRateLimitsForTesting();
  });

  afterEach(() => {
    config.rateLimitMax = originalRateMax;
    config.maxQueuedJobs = originalMaxQueued;
    config.isProduction = originalIsProd;
    config.apiKeysHashed = [...originalKeys];
    clearRateLimitsForTesting();
  });

  it("should render branded ScalyFied 404 HTML page for browser requests to / or unknown routes", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/",
      headers: {
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });

    expect(res.statusCode).toBe(404);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.body).toContain("ScalyFied");
    expect(res.body).toContain("404");
    expect(res.body).toContain("#041d14");
    expect(res.body).toContain("#9ef01a");
  });

  it("should return JSON 404 for non-browser API requests to unknown routes", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/unknown-api-route",
      headers: {
        accept: "application/json",
      },
    });

    expect(res.statusCode).toBe(404);
    expect(res.headers["content-type"]).toContain("application/json");
    const body = JSON.parse(res.body);
    expect(body.error.code).toBe("NOT_FOUND");
  });

  it("should include security headers on responses", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/health",
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  });

  it("should never expose /files/temp/ directory", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/files/temp/secret.json",
      headers: { accept: "text/html" },
    });

    expect(res.statusCode).toBe(404);
    expect(res.body).toContain("ScalyFied");
  });

  it("should enforce rate limiting on API routes and return 429", async () => {
    config.rateLimitMax = 2;

    const r1 = await app.inject({
      method: "GET",
      url: "/v1/fonts",
      headers: { "x-api-key": validKey },
    });
    const r2 = await app.inject({
      method: "GET",
      url: "/v1/fonts",
      headers: { "x-api-key": validKey },
    });
    const r3 = await app.inject({
      method: "GET",
      url: "/v1/fonts",
      headers: { "x-api-key": validKey },
    });

    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect(r3.statusCode).toBe(429);
    expect(r3.headers["retry-after"]).toBeDefined();
    const body = JSON.parse(r3.body);
    expect(body.error.code).toBe("RATE_LIMITED");
  });

  it("should reject callbackUrl pointing to private/non-HTTPS URLs (SSRF)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: { "x-api-key": validKey },
      payload: {
        schemaVersion: 1,
        callbackUrl: "http://127.0.0.1:8000/webhook",
        scenes: [{ id: "s1", duration: 1, elements: [] }],
      },
    });

    expect(res.statusCode).toBe(422);
    const body = JSON.parse(res.body);
    expect(body.error.code).toBe("VALIDATION_FAILED");
    expect(body.error.details[0].path).toBe("callbackUrl");
  });

  it("should reject default dev API key when NODE_ENV=production and API_KEYS_HASHED is empty", async () => {
    config.isProduction = true;
    config.apiKeysHashed = [];

    const res = await app.inject({
      method: "GET",
      url: "/v1/fonts",
      headers: { "x-api-key": "test-key-123" },
    });

    expect(res.statusCode).toBe(401);
  });
});
