import fs from "fs";
import path from "path";
import { config } from "./config.js";

export function cleanExpiredOutputs(
  storageDir = config.storageDir,
  retentionDays = config.retentionDays
): { deletedCount: number } {
  const reelsDir = path.resolve(storageDir, "reels");
  if (!fs.existsSync(reelsDir)) {
    return { deletedCount: 0 };
  }

  const now = Date.now();
  const maxAgeMs = retentionDays * 24 * 60 * 60 * 1000;
  let deletedCount = 0;

  try {
    const entries = fs.readdirSync(reelsDir);
    for (const entry of entries) {
      const entryPath = path.join(reelsDir, entry);
      const stat = fs.statSync(entryPath);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.rmSync(entryPath, { recursive: true, force: true });
        deletedCount++;
      }
    }
  } catch (err) {
    console.warn("[Cleanup] Error during retention cleanup:", err);
  }

  return { deletedCount };
}
