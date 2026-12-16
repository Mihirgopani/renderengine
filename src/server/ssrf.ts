import dns from "dns/promises";
import net from "net";

export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

/**
 * Checks if an IPv4 address is private, loopback, link-local, or cloud metadata.
 */
export function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => parseInt(n, 10));
  if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
    return true; // invalid IP treated as unsafe
  }

  const [a, b] = parts;

  // 0.0.0.0/8
  if (a === 0) return true;
  // 10.0.0.0/8 (Private)
  if (a === 10) return true;
  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (Link-local & AWS/GCP/Azure Cloud Metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (Private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16 (Private)
  if (a === 192 && b === 168) return true;
  // 224.0.0.0/4 (Multicast)
  if (a >= 224) return true;

  return false;
}

/**
 * Checks if an IPv6 address is private, loopback, or link-local.
 */
export function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  // Loopback ::1
  if (normalized === "::1" || normalized === "0000:0000:0000:0000:0000:0000:0000:0001") return true;
  // Unspecified ::
  if (normalized === "::" || normalized === "0000:0000:0000:0000:0000:0000:0000:0000") return true;
  // Unique Local Address (ULA) fc00::/7 (fc.. or fd..)
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  // Link-local unicast fe80::/10
  if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true;
  // IPv4-mapped IPv6 ::ffff:127.0.0.1
  if (normalized.startsWith("::ffff:")) {
    const ipv4 = normalized.substring(7);
    return isPrivateIPv4(ipv4);
  }

  return false;
}

/**
 * Validates a URL for SSRF safety.
 * Returns the resolved IP address if valid.
 */
export async function validateSafeUrl(
  rawUrl: string,
  allowedHosts?: string[]
): Promise<{ url: URL; resolvedIps: string[] }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch (err) {
    throw new SsrfError(`Invalid URL format: ${rawUrl}`);
  }

  // 1. Only HTTPS allowed
  if (parsed.protocol !== "https:") {
    throw new SsrfError(`Only HTTPS URLs are allowed. Received: ${parsed.protocol}`);
  }

  const hostname = parsed.hostname.toLowerCase();

  // 2. Reject metadata hostname strings
  if (
    hostname === "metadata.google.internal" ||
    hostname === "instance-data" ||
    hostname === "localhost"
  ) {
    throw new SsrfError(`Access to host '${hostname}' is prohibited`);
  }

  // 3. Domain allow-list check if configured
  if (allowedHosts && allowedHosts.length > 0) {
    const isAllowed = allowedHosts.some((h) => {
      const lower = h.trim().toLowerCase();
      return hostname === lower || hostname.endsWith(`.${lower}`);
    });
    if (!isAllowed) {
      throw new SsrfError(`Host '${hostname}' is not in the allowed hosts list`);
    }
  }

  // 4. Resolve DNS and check all IPs
  let addresses: Array<{ address: string; family: number }> = [];

  // Check if hostname is already a direct IP literal
  if (net.isIPv4(hostname)) {
    addresses = [{ address: hostname, family: 4 }];
  } else if (net.isIPv6(hostname)) {
    addresses = [{ address: hostname, family: 6 }];
  } else {
    try {
      addresses = await dns.lookup(hostname, { all: true });
    } catch (dnsErr) {
      throw new SsrfError(`Could not resolve hostname '${hostname}': ${(dnsErr as Error).message}`);
    }
  }

  if (addresses.length === 0) {
    throw new SsrfError(`DNS resolution returned no addresses for '${hostname}'`);
  }

  const resolvedIps: string[] = [];

  for (const addr of addresses) {
    resolvedIps.push(addr.address);
    if (addr.family === 4) {
      if (isPrivateIPv4(addr.address)) {
        throw new SsrfError(
          `SSRF blocked: '${hostname}' resolved to private/restricted IPv4 ${addr.address}`
        );
      }
    } else if (addr.family === 6) {
      if (isPrivateIPv6(addr.address)) {
        throw new SsrfError(
          `SSRF blocked: '${hostname}' resolved to private/restricted IPv6 ${addr.address}`
        );
      }
    }
  }

  return { url: parsed, resolvedIps };
}
