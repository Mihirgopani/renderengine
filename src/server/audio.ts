import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import ffmpegPath from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";
import type { ReelSpec } from "../schema/reel.js";

const ffprobePath = ffprobeStatic.path;

export interface AudioPause {
  start: number;
  end: number;
  midpoint: number;
}

function withLocalAudioFile<T>(filePath: string, fn: (resolvedPath: string) => Promise<T>): Promise<T> {
  if (filePath.startsWith("data:")) {
    const commaIdx = filePath.indexOf(",");
    const base64Data = commaIdx !== -1 ? filePath.slice(commaIdx + 1) : filePath;
    const buf = Buffer.from(base64Data, "base64");
    const tmpPath = path.join(os.tmpdir(), `audio_probe_${Date.now()}_${Math.random().toString(36).slice(2)}.wav`);
    fs.writeFileSync(tmpPath, buf);
    return fn(tmpPath).finally(() => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {}
    });
  }
  return fn(filePath);
}

export async function getAudioDuration(filePath: string): Promise<number> {
  return withLocalAudioFile(filePath, (actualPath) => {
    return new Promise((resolve, reject) => {
      if (!ffprobePath) {
        return reject(new Error("ffprobe executable not available"));
      }

      const proc = spawn(ffprobePath, [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        actualPath,
      ]);

      let output = "";
      proc.stdout.on("data", (data) => {
        output += data.toString();
      });

      proc.on("close", (code) => {
        if (code !== 0) {
          return reject(new Error(`ffprobe failed with code ${code}`));
        }
        const dur = parseFloat(output.trim());
        resolve(isNaN(dur) ? 0 : dur);
      });

      proc.on("error", (err) => reject(err));
    });
  });
}

export async function detectAudioPauses(
  filePath: string,
  noiseThreshold = "-30dB",
  minDuration = 0.10
): Promise<AudioPause[]> {
  return withLocalAudioFile(filePath, (actualPath) => {
    return new Promise((resolve, reject) => {
      if (!ffmpegPath) {
        return reject(new Error("ffmpeg executable not available"));
      }

      const filter = `silencedetect=noise=${noiseThreshold}:d=${minDuration}`;
      const proc = spawn(String(ffmpegPath), ["-i", actualPath, "-af", filter, "-f", "null", "-"]);

      let stderrOutput = "";
      proc.stderr?.on("data", (data: Buffer) => {
        stderrOutput += data.toString();
      });

      proc.on("close", (code: number | null) => {
        if (code !== 0) {
          return reject(new Error(`ffmpeg silencedetect failed with code ${code}`));
        }

        const pauses: AudioPause[] = [];
        const lines = stderrOutput.split("\n");
        let currentStart: number | null = null;

        for (const line of lines) {
          if (line.includes("silence_start:")) {
            const match = line.match(/silence_start:\s*([0-9.]+)/);
            if (match) {
              currentStart = parseFloat(match[1]);
            }
          } else if (line.includes("silence_end:")) {
            const match = line.match(/silence_end:\s*([0-9.]+)/);
            if (match && currentStart !== null) {
              const end = parseFloat(match[1]);
              pauses.push({
                start: currentStart,
                end,
                midpoint: (currentStart + end) / 2,
              });
              currentStart = null;
            }
          }
        }

        resolve(pauses);
      });

      proc.on("error", (err: Error) => reject(err));
    });
  });
}

/**
 * Resolves scene timing from audio pauses or durationSeconds: "auto"
 */
export async function resolveSceneTimingsFromAudio(
  spec: ReelSpec,
  primaryAudioLocalPath?: string
): Promise<ReelSpec> {
  const cloned: ReelSpec = JSON.parse(JSON.stringify(spec));
  let pauses: AudioPause[] = [];
  let totalAudioDuration = 0;

  // Check if caller supplied pauses in audio[0]
  if (cloned.audio?.[0]?.pauses && cloned.audio[0].pauses.length > 0) {
    pauses = cloned.audio[0].pauses.map((p) => ({
      start: p.start,
      end: p.end,
      midpoint: (p.start + p.end) / 2,
    }));
  } else if (primaryAudioLocalPath) {
    try {
      totalAudioDuration = await getAudioDuration(primaryAudioLocalPath);
      pauses = await detectAudioPauses(primaryAudioLocalPath);
    } catch (e) {
      console.warn("Could not probe audio file:", e);
    }
  }

  let lastSceneEnd = 0;

  for (let i = 0; i < cloned.scenes.length; i++) {
    const scene = cloned.scenes[i];
    const pauseIndex = scene.startFromAudioPause ?? scene.startFromAudioPauses;

    if (pauseIndex !== undefined && pauses[pauseIndex]) {
      scene.start = pauses[pauseIndex].midpoint;
    } else if (scene.start === undefined) {
      scene.start = lastSceneEnd;
    }

    if (scene.durationSeconds === "auto") {
      // If there is a next pause, duration goes to next pause; otherwise audio end or default
      const nextPauseIndex = (pauseIndex ?? 0) + 1;
      if (pauses[nextPauseIndex]) {
        scene.duration = Math.max(0.5, pauses[nextPauseIndex].midpoint - scene.start);
      } else if (totalAudioDuration > scene.start) {
        scene.duration = Math.max(0.5, totalAudioDuration - scene.start);
      } else {
        scene.duration = 3.0;
      }
    } else if (scene.duration !== undefined) {
      // explicit duration kept
    } else if (scene.end !== undefined) {
      scene.duration = Math.max(0.1, scene.end - scene.start);
    } else {
      scene.duration = 3.0;
    }

    lastSceneEnd = scene.start + (scene.duration ?? 3.0);
    scene.end = lastSceneEnd;
  }

  return cloned;
}
