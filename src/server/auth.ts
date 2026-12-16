import crypto from "crypto";
import type { FastifyRequest, FastifyReply } from "fastify";
import { config } from "./config.js";

export function hashApiKey(key: string): string {
  return crypto.createHash("sha256").update(key.trim()).digest("hex");
}

export function verifyApiKey(providedKey: string): boolean {
  if (!providedKey) return false;

  // In production, refuse to fall back to the default dev key
  if (config.isProduction && config.apiKeysHashed.length === 0) {
    return false;
  }

  const hashedInput = hashApiKey(providedKey);
  const inputBuffer = Buffer.from(hashedInput, "hex");

  const validHashes =
    config.apiKeysHashed.length > 0
      ? config.apiKeysHashed
      : [hashApiKey("test-key-123")];

  for (const validHash of validHashes) {
    try {
      const validBuffer = Buffer.from(validHash, "hex");
      if (
        inputBuffer.length === validBuffer.length &&
        crypto.timingSafeEqual(inputBuffer, validBuffer)
      ) {
        return true;
      }
    } catch {
      // continue
    }
  }

  return false;
}

export async function authHook(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const url = request.url.split("?")[0];

  // Public health check and rendered reel assets do not require API key auth
  if (url === "/v1/health" || url.startsWith("/files/reels/")) {
    return;
  }

  // Non-API routes pass through to the custom 404 handler instead of returning 401
  if (!url.startsWith("/v1/")) {
    return;
  }

  const apiKeyHeader = request.headers["x-api-key"];
  const apiKey = Array.isArray(apiKeyHeader) ? apiKeyHeader[0] : apiKeyHeader;

  if (!apiKey || !verifyApiKey(apiKey)) {
    reply.status(401).send({
      error: {
        code: "UNAUTHORIZED",
        message: "Invalid or missing 'x-api-key' header",
      },
    });
  }
}
