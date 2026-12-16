import { describe, expect, it } from "vitest";
import { isPrivateIPv4, isPrivateIPv6, validateSafeUrl } from "../src/server/ssrf.js";
import { verifyMagicBytes } from "../src/server/assets.js";

describe("SSRF and Asset Security Checks", () => {
  it("should detect private and metadata IPv4 addresses", () => {
    expect(isPrivateIPv4("127.0.0.1")).toBe(true);
    expect(isPrivateIPv4("10.0.0.1")).toBe(true);
    expect(isPrivateIPv4("192.168.1.100")).toBe(true);
    expect(isPrivateIPv4("172.20.0.1")).toBe(true);
    expect(isPrivateIPv4("169.254.169.254")).toBe(true); // AWS/cloud metadata
    expect(isPrivateIPv4("0.0.0.0")).toBe(true);
    expect(isPrivateIPv4("8.8.8.8")).toBe(false); // Google Public DNS
    expect(isPrivateIPv4("1.1.1.1")).toBe(false); // Cloudflare DNS
  });

  it("should detect private and loopback IPv6 addresses", () => {
    expect(isPrivateIPv6("::1")).toBe(true);
    expect(isPrivateIPv6("fc00::1")).toBe(true);
    expect(isPrivateIPv6("fe80::1")).toBe(true);
    expect(isPrivateIPv6("2607:f8b0:4005:805::200e")).toBe(false); // Google IPv6
  });

  it("should reject non-HTTPS URLs", async () => {
    await expect(validateSafeUrl("http://example.com")).rejects.toThrow("Only HTTPS");
    await expect(validateSafeUrl("ftp://example.com")).rejects.toThrow("Only HTTPS");
    await expect(validateSafeUrl("file:///etc/passwd")).rejects.toThrow("Only HTTPS");
  });

  it("should reject loopback and metadata hostnames", async () => {
    await expect(validateSafeUrl("https://localhost")).rejects.toThrow();
    await expect(validateSafeUrl("https://metadata.google.internal")).rejects.toThrow();
  });

  it("should verify magic bytes correctly", () => {
    // Valid PNG signature: 89 50 4E 47 0D 0A 1A 0A
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(verifyMagicBytes(pngHeader, "image")).toBe("image/png");

    // Valid JPEG signature: FF D8 FF
    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 0]);
    expect(verifyMagicBytes(jpegHeader, "image")).toBe("image/jpeg");

    // Disallowed / mismatched type
    expect(() => verifyMagicBytes(pngHeader, "audio")).toThrow();
  });
});
