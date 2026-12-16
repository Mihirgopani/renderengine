import fs from "fs";
import path from "path";
import sharp from "sharp";
import type { ReelElement, ReelSpec } from "../schema/reel.js";
import { SsrfError, validateSafeUrl } from "./ssrf.js";

// Limit libvips/glib worker threads to avoid EAGAIN on thread-constrained hosts (e.g., Hostinger)
sharp.concurrency(1);
sharp.cache(false);

export const LIMITS = {
  IMAGE_MAX_BYTES: 15 * 1024 * 1024, // 15MB
  AUDIO_MAX_BYTES: 25 * 1024 * 1024, // 25MB
  FONT_MAX_BYTES: 5 * 1024 * 1024,   // 5MB
  DOWNLOAD_TIMEOUT_MS: 20000,        // 20s
  MAX_IMAGE_DIMENSION: 8192,
  MAX_IMAGE_PIXELS: 16777216,        // 4096 * 4096
};

export class AssetValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssetValidationError";
  }
}

/**
 * Checks magic bytes of downloaded buffers to verify real file type
 */
export function verifyMagicBytes(buffer: Buffer, expectedType: "image" | "audio" | "font"): string {
  if (buffer.length < 12) {
    throw new AssetValidationError("File is too small to be a valid asset");
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    if (expectedType !== "image") throw new AssetValidationError("Expected audio/font but received PNG image");
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    if (expectedType !== "image") throw new AssetValidationError("Expected audio/font but received JPEG image");
    return "image/jpeg";
  }

  // WebP / RIFF: 52 49 46 46 ... 57 45 42 50
  if (
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    if (expectedType !== "image") throw new AssetValidationError("Expected audio/font but received WebP image");
    return "image/webp";
  }

  // WAV: 52 49 46 46 ... 57 41 56 45
  if (
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WAVE"
  ) {
    if (expectedType !== "audio") throw new AssetValidationError("Expected image/font but received WAV audio");
    return "audio/wav";
  }

  // MP3: ID3 or FF FB
  if (
    buffer.toString("ascii", 0, 3) === "ID3" ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
  ) {
    if (expectedType !== "audio") throw new AssetValidationError("Expected image/font but received MP3 audio");
    return "audio/mpeg";
  }

  // OGG: OggS
  if (buffer.toString("ascii", 0, 4) === "OggS") {
    if (expectedType !== "audio") throw new AssetValidationError("Expected image/font but received OGG audio");
    return "audio/ogg";
  }

  // TTF / OTF / WOFF / WOFF2
  if (
    (buffer[0] === 0x00 && buffer[1] === 0x01 && buffer[2] === 0x00 && buffer[3] === 0x00) ||
    buffer.toString("ascii", 0, 4) === "true" ||
    buffer.toString("ascii", 0, 4) === "OTTO" ||
    buffer.toString("ascii", 0, 4) === "wOFF" ||
    buffer.toString("ascii", 0, 4) === "wOF2"
  ) {
    if (expectedType !== "font") throw new AssetValidationError("Expected image/audio but received Font");
    return "font/ttf";
  }

  if (expectedType === "image") {
    throw new AssetValidationError("File does not match any allowed image signature (PNG, JPEG, WebP)");
  }
  if (expectedType === "audio") {
    throw new AssetValidationError("File does not match any allowed audio signature (WAV, MP3, OGG)");
  }
  if (expectedType === "font") {
    throw new AssetValidationError("File does not match any allowed font signature (TTF, OTF, WOFF)");
  }

  return "application/octet-stream";
}

/**
 * Downloads a file with SSRF checks, redirect safety, size limits, and timeouts
 */
export async function downloadAssetWithSafety(
  rawUrl: string,
  assetType: "image" | "audio" | "font",
  allowedHosts?: string[],
  maxRedirects = 3
): Promise<{ buffer: Buffer; mimeType: string }> {
  let currentUrl = rawUrl;
  let redirectsRemaining = maxRedirects;

  const maxBytes =
    assetType === "image"
      ? LIMITS.IMAGE_MAX_BYTES
      : assetType === "audio"
      ? LIMITS.AUDIO_MAX_BYTES
      : LIMITS.FONT_MAX_BYTES;

  while (redirectsRemaining >= 0) {
    // 1. SSRF check
    await validateSafeUrl(currentUrl, allowedHosts);

    // 2. Fetch with abort timeout
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), LIMITS.DOWNLOAD_TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(currentUrl, {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          "User-Agent": "ReelEngine-AssetDownloader/1.0",
        },
      });
    } catch (err) {
      clearTimeout(timeout);
      if ((err as Error).name === "AbortError") {
        throw new AssetValidationError(`Download timed out after 20s for ${currentUrl}`);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }

    // 3. Handle redirects manually to re-verify SSRF
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get("location");
      if (!location) {
        throw new AssetValidationError(`Redirect response from ${currentUrl} missing Location header`);
      }
      currentUrl = new URL(location, currentUrl).toString();
      redirectsRemaining--;
      if (redirectsRemaining < 0) {
        throw new AssetValidationError(`Exceeded maximum allowed redirects (3) for ${rawUrl}`);
      }
      continue;
    }

    if (!res.ok) {
      throw new AssetValidationError(`HTTP ${res.status} ${res.statusText} when downloading ${currentUrl}`);
    }

    // 4. Content length check
    const contentLength = res.headers.get("content-length");
    if (contentLength && parseInt(contentLength, 10) > maxBytes) {
      throw new AssetValidationError(
        `File size ${contentLength} bytes exceeds limit of ${maxBytes} bytes for ${assetType}`
      );
    }

    // 5. Read body with chunk size limit
    const reader = res.body?.getReader();
    if (!reader) {
      throw new AssetValidationError("Response body is not readable");
    }

    const chunks: Uint8Array[] = [];
    let receivedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        receivedBytes += value.length;
        if (receivedBytes > maxBytes) {
          throw new AssetValidationError(
            `Download stream exceeded maximum allowed size of ${maxBytes} bytes for ${assetType}`
          );
        }
        chunks.push(value);
      }
    }

    const fullBuffer = Buffer.concat(chunks);

    // 6. Magic bytes check
    const mimeType = verifyMagicBytes(fullBuffer, assetType);

    // 7. If image, decode with sharp and sanitize (prevent decompression bombs)
    if (assetType === "image") {
      const image = sharp(fullBuffer, {
        limitInputPixels: LIMITS.MAX_IMAGE_PIXELS,
      });
      const meta = await image.metadata();
      if (!meta.width || !meta.height) {
        throw new AssetValidationError("Invalid image dimensions");
      }
      if (
        meta.width > LIMITS.MAX_IMAGE_DIMENSION ||
        meta.height > LIMITS.MAX_IMAGE_DIMENSION
      ) {
        throw new AssetValidationError(
          `Image dimensions (${meta.width}x${meta.height}) exceed maximum allowed ${LIMITS.MAX_IMAGE_DIMENSION}px`
        );
      }
      // Re-encode to clean PNG/WebP without metadata
      const cleanBuffer = await image.png().toBuffer();
      return { buffer: cleanBuffer, mimeType: "image/png" };
    }

    return { buffer: fullBuffer, mimeType };
  }

  throw new AssetValidationError(`Too many redirects for ${rawUrl}`);
}

/**
 * Converts a buffer to a data URI for clean offline rendering
 */
export function bufferToDataUri(buffer: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

/**
 * Downloads all remote assets into a local folder or converts to data URIs.
 * Also resolves local relative paths.
 */
export async function prepareJobAssets(
  spec: ReelSpec,
  jobDir: string,
  allowedHosts?: string[]
): Promise<ReelSpec> {
  const cloned: ReelSpec = JSON.parse(JSON.stringify(spec));
  if (!fs.existsSync(jobDir)) {
    fs.mkdirSync(jobDir, { recursive: true });
  }

  const assetMap = new Map<string, string>(); // original src -> local dataUri or filePath

  // Helper to resolve an asset source
  async function resolveSource(
    src: string,
    assetType: "image" | "audio" | "font"
  ): Promise<string> {
    if (!src) return src;

    // Check if it references a named asset from spec.assets
    if (cloned.assets) {
      const namedAsset = (cloned.assets as Record<string, { src: string }>)[src];
      if (namedAsset) {
        src = namedAsset.src;
      }
    }

    // Already cached in this job
    if (assetMap.has(src)) {
      return assetMap.get(src)!;
    }

    // Data URI already
    if (src.startsWith("data:")) {
      return src;
    }

    // Remote HTTPS URL
    if (src.startsWith("https://")) {
      const { buffer, mimeType } = await downloadAssetWithSafety(
        src,
        assetType,
        allowedHosts
      );
      const dataUri = bufferToDataUri(buffer, mimeType);
      assetMap.set(src, dataUri);
      return dataUri;
    }

    // Local file path
    const localPath = path.isAbsolute(src) ? src : path.resolve(process.cwd(), src);
    if (fs.existsSync(localPath)) {
      const buffer = fs.readFileSync(localPath);
      const ext = path.extname(localPath).toLowerCase();
      let mimeType = "application/octet-stream";
      if (ext === ".png") mimeType = "image/png";
      else if (ext === ".jpg" || ext === ".jpeg") mimeType = "image/jpeg";
      else if (ext === ".webp") mimeType = "image/webp";
      else if (ext === ".wav") mimeType = "audio/wav";
      else if (ext === ".mp3") mimeType = "audio/mpeg";
      else if (ext === ".ttf") mimeType = "font/ttf";

      const dataUri = bufferToDataUri(buffer, mimeType);
      assetMap.set(src, dataUri);
      return dataUri;
    }

    // Fallback
    return src;
  }

  // 1. Resolve Audio tracks
  if (cloned.audio) {
    for (const track of cloned.audio) {
      if (track.src) {
        track.src = await resolveSource(track.src, "audio");
      }
    }
  }

  // 2. Resolve assets dictionary
  if (cloned.assets) {
    const assetsRecord = cloned.assets as Record<string, { type: "image" | "audio" | "video" | "font"; src: string }>;
    for (const key of Object.keys(assetsRecord)) {
      const item = assetsRecord[key];
      if (item && item.src) {
        const itemType = item.type === "video" ? "image" : item.type;
        item.src = await resolveSource(item.src, itemType as any);
      }
    }
  }

  // Helper to walk and resolve elements
  async function resolveElement(el: ReelElement): Promise<void> {
    if (el.type === "image" || el.type === "cutoutPhoto") {
      const srcKey = el.src || (el as any).assetId;
      if (srcKey) {
        el.src = await resolveSource(srcKey, "image");
      }
    } else if (el.type === "audio") {
      if (el.src) {
        el.src = await resolveSource(el.src, "audio");
      }
    } else if (el.type === "card" && el.elements) {
      for (const child of el.elements) {
        await resolveElement(child);
      }
    } else if (el.type === "group" && el.elements) {
      for (const child of el.elements) {
        await resolveElement(child);
      }
    }
  }

  // 3. Resolve layers
  if (cloned.layers) {
    for (const layer of cloned.layers) {
      await resolveElement(layer);
    }
  }

  // 4. Resolve scenes
  if (cloned.scenes) {
    for (const scene of cloned.scenes) {
      for (const elem of scene.elements) {
        await resolveElement(elem);
      }
    }
  }

  return cloned;
}
