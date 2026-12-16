import { describe, expect, it } from "vitest";
import { buildApp } from "../src/server/app.js";

describe("HTTP API Routes and Authentication", () => {
  const app = buildApp();
  const validKey = "test-key-123";

  it("should return healthy status on GET /v1/health without auth", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/health",
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.status).toBe("healthy");
    expect(body.queue).toBeDefined();
  });

  it("should reject requests without x-api-key with 401", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/fonts",
    });
    expect(res.statusCode).toBe(401);
  });

  it("should allow requests with valid x-api-key", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/fonts",
      headers: { "x-api-key": validKey },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.fonts.length).toBeGreaterThan(0);
    expect(body.fonts.some((f: any) => f.family === "Noto Sans Gujarati")).toBe(true);
  });

  it("should return component catalogue on GET /v1/components", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/components",
      headers: { "x-api-key": validKey },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.components.length).toBeGreaterThan(10);
  });

  it("should return JSON Schema on GET /v1/schema", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/schema",
      headers: { "x-api-key": validKey },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.title).toBe("ReelSpec");
  });

  it("should validate valid scene JSON on POST /v1/validate", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/validate",
      headers: { "x-api-key": validKey },
      payload: {
        schemaVersion: 1,
        scenes: [{ id: "s1", duration: 2, elements: [] }],
      },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.valid).toBe(true);
    expect(body.errors).toEqual([]);
  });

  it("should reject invalid scene JSON on POST /v1/jobs with 422", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: { "x-api-key": validKey },
      payload: {
        schemaVersion: 1,
        scenes: [], // empty scenes is invalid!
      },
    });
    expect(res.statusCode).toBe(422);
    const body = JSON.parse(res.body);
    expect(body.error.code).toBe("VALIDATION_FAILED");
  });

  it("should accept valid job on POST /v1/jobs with 202 and track status", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: { "x-api-key": validKey },
      payload: {
        schemaVersion: 1,
        canvas: { width: 1080, height: 1920, fps: 30 },
        scenes: [
          {
            id: "s1",
            duration: 1,
            elements: [
              {
                id: "title",
                type: "text",
                text: "API Test",
              },
            ],
          },
        ],
      },
    });
    expect(res.statusCode).toBe(202);
    const body = JSON.parse(res.body);
    expect(body.jobId).toBeDefined();

    // Poll status on GET /v1/jobs/:id
    const statusRes = await app.inject({
      method: "GET",
      url: `/v1/jobs/${body.jobId}`,
      headers: { "x-api-key": validKey },
    });
    expect(statusRes.statusCode).toBe(200);
    const statusBody = JSON.parse(statusRes.body);
    expect(["queued", "downloading", "rendering", "done"]).toContain(statusBody.status);
  });
});
