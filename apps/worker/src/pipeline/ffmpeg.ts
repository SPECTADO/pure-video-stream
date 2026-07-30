import { spawn } from "node:child_process";
import type { ResolvedRendition } from "./ladder";

export interface FfmpegRunOptions {
  inputPath: string;
  outDir: string;
  rendition: ResolvedRendition;
  durationSeconds: number;
  onProgress?: (fractionComplete: number) => void;
}

function buildArgs(opts: FfmpegRunOptions): string[] {
  const { rendition, inputPath, outDir } = opts;
  // scale=-2:H (or W:-2 for portrait) never hardcodes both dimensions —
  // ffmpeg rounds the free axis to the nearest even value, which is both
  // what H.264 requires and what correctly handles non-standard aspect
  // ratios without forcing a crop/letterbox.
  const scaleFilter = rendition.isPortrait
    ? `scale=${rendition.targetShortEdge}:-2`
    : `scale=-2:${rendition.targetShortEdge}`;

  return [
    "-y",
    "-i",
    inputPath,
    "-vf",
    scaleFilter,
    "-c:v",
    "libx264",
    "-profile:v",
    rendition.targetShortEdge > 720 ? "high" : "main",
    "-b:v",
    `${rendition.videoBitrateKbps}k`,
    "-maxrate",
    `${rendition.maxrateKbps}k`,
    "-bufsize",
    `${rendition.bufsizeKbps}k`,
    // Forces a keyframe every 4s regardless of scene cuts or variable frame
    // rate — this, not -g/-keyint_min, is what keeps segment boundaries
    // aligned across renditions so ABR switching actually works.
    "-force_key_frames",
    "expr:gte(t,n_forced*4)",
    "-sc_threshold",
    "0",
    "-c:a",
    "aac",
    "-b:a",
    `${rendition.audioBitrateKbps}k`,
    "-ac",
    "2",
    "-f",
    "hls",
    "-hls_time",
    "4",
    "-hls_playlist_type",
    "vod",
    "-hls_flags",
    "independent_segments",
    "-hls_segment_filename",
    `${outDir}/segment_%05d.ts`,
    `${outDir}/playlist.m3u8`,
  ];
}

const TIME_RE = /time=(\d\d):(\d\d):(\d\d\.\d\d)/;

export function runFfmpeg(opts: FfmpegRunOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = buildArgs(opts);
    const proc = spawn("ffmpeg", args);
    let stderrTail = "";

    proc.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderrTail = (stderrTail + text).slice(-4000);
      const match = TIME_RE.exec(text);
      if (match && opts.onProgress && opts.durationSeconds > 0) {
        const [, hh, mm, ss] = match;
        const elapsed = Number(hh) * 3600 + Number(mm) * 60 + Number(ss);
        opts.onProgress(Math.min(1, elapsed / opts.durationSeconds));
      }
    });

    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`ffmpeg exited with code ${code} for rendition ${opts.rendition.quality}: ${stderrTail}`));
        return;
      }
      resolve();
    });
  });
}
