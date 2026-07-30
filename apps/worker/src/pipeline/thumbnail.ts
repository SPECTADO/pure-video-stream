import { spawn } from "node:child_process";

export function generateThumbnail(inputPath: string, outPath: string, atSeconds: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = ["-y", "-ss", String(Math.max(0, atSeconds)), "-i", inputPath, "-frames:v", "1", "-vf", "scale=-2:360", outPath];
    const proc = spawn("ffmpeg", args);
    let stderr = "";
    proc.stderr.on("data", (d) => (stderr += d));
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code !== 0) reject(new Error(`thumbnail ffmpeg exited with code ${code}: ${stderr}`));
      else resolve();
    });
  });
}
