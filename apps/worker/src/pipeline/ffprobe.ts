import { spawn } from "node:child_process";

export interface ProbeResult {
  /** Display-orientation width/height — already corrected for rotation
   * metadata (ffmpeg's default autorotate bakes the same correction into the
   * actual encode, so these must agree with what the encoder will produce). */
  width: number;
  height: number;
  durationSeconds: number;
  hasAudio: boolean;
  frameRate: number;
}

export class UnprobeableSourceError extends Error {}

function runFfprobe(inputPath: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const args = ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", inputPath];
    const proc = spawn("ffprobe", args);
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (d) => (stdout += d));
    proc.stderr.on("data", (d) => (stderr += d));
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`ffprobe exited with code ${code}: ${stderr}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        reject(new Error(`ffprobe produced invalid JSON: ${err}`));
      }
    });
  });
}

function parseFrameRate(rate: string | undefined): number {
  if (!rate) return 30;
  const [num, den] = rate.split("/").map(Number);
  if (!den) return num || 30;
  return num / den;
}

function extractRotationDegrees(stream: any): number {
  const sideData = stream.side_data_list?.find((d: any) => typeof d.rotation === "number");
  if (sideData) return sideData.rotation;
  if (stream.tags?.rotate) return Number(stream.tags.rotate);
  return 0;
}

export async function probeSource(inputPath: string): Promise<ProbeResult> {
  let data: any;
  try {
    data = await runFfprobe(inputPath);
  } catch (err) {
    throw new UnprobeableSourceError(String(err));
  }

  const videoStream = data.streams?.find((s: any) => s.codec_type === "video");
  if (!videoStream) {
    throw new UnprobeableSourceError("No video stream found in source file");
  }
  const audioStream = data.streams?.find((s: any) => s.codec_type === "audio");

  const rotation = Math.abs(extractRotationDegrees(videoStream)) % 180;
  const isSwapped = rotation === 90;

  const rawWidth = Number(videoStream.width);
  const rawHeight = Number(videoStream.height);

  return {
    width: isSwapped ? rawHeight : rawWidth,
    height: isSwapped ? rawWidth : rawHeight,
    durationSeconds: Number(data.format?.duration ?? videoStream.duration ?? 0),
    hasAudio: Boolean(audioStream),
    frameRate: parseFrameRate(videoStream.avg_frame_rate || videoStream.r_frame_rate),
  };
}
