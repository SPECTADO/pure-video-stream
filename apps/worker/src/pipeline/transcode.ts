import { statfsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Job } from "bullmq";
import { UnrecoverableError } from "bullmq";
import {
  RENDITION_FOLDER_NAME,
  hlsPrefix,
  masterPlaylistKey,
  renditionDir,
  thumbnailKey,
  type RenditionQuality,
  type TranscodeJobData,
  type TranscodeJobProgress,
  type TranscodeJobResult,
  type TranscodeRenditionResult,
} from "@spectado/types";
import { env } from "../env";
import { downloadObject, getDirectorySizeBytes, minioClient, removePrefix, statObjectSize, uploadDirectory } from "../storage";
import { probeSource, UnprobeableSourceError } from "./ffprobe";
import { resolveRenditions } from "./ladder";
import { runFfmpeg } from "./ffmpeg";
import { generateThumbnail } from "./thumbnail";
import { buildMasterPlaylist } from "./master-playlist";

const MIN_FREE_SPACE_MULTIPLIER = 3;

function checkDiskSpace(dir: string, requiredBytes: number): void {
  const stats = statfsSync(dir);
  const freeBytes = stats.bsize * stats.bfree;
  if (freeBytes < requiredBytes) {
    throw new Error(`Insufficient scratch disk space in ${dir}: need ~${requiredBytes} bytes, have ${freeBytes}`);
  }
}

export async function processTranscodeJob(job: Job<TranscodeJobData>): Promise<TranscodeJobResult> {
  const { videoId, tenantId, uploadGeneration, sourceObjectKey } = job.data;
  const scratchRoot = await mkdtemp(join(tmpdir(), `transcode-${videoId}-`));
  const inputPath = join(scratchRoot, "input");
  const outputRoot = join(scratchRoot, "hls");

  const completedQualities: RenditionQuality[] = [];
  const report = async (percent: number, stage: TranscodeJobProgress["stage"]) => {
    const progress: TranscodeJobProgress = { percent, stage, renditionsCompleted: [...completedQualities] };
    try {
      await job.updateProgress(progress);
    } catch (err) {
      // A flaky progress push shouldn't fail an otherwise-successful run.
      console.error(`progress update failed for job ${job.id}:`, err);
    }
  };

  try {
    // Idempotent cleanup: wipe anything a previous crashed attempt for this
    // exact video left behind before starting fresh.
    await removePrefix(env.s3HlsBucket, hlsPrefix(tenantId, videoId));

    await report(0, "downloading");
    const sourceSize = await statObjectSize(env.s3UploadsBucket, sourceObjectKey);
    checkDiskSpace(tmpdir(), sourceSize * MIN_FREE_SPACE_MULTIPLIER);
    await downloadObject(env.s3UploadsBucket, sourceObjectKey, inputPath);

    await report(10, "probing");
    let probe;
    try {
      probe = await probeSource(inputPath);
    } catch (err) {
      if (err instanceof UnprobeableSourceError) {
        throw new UnrecoverableError(`Unprobeable source: ${err.message}`);
      }
      throw err;
    }

    const renditions = resolveRenditions(probe.width, probe.height);
    await mkdir(outputRoot, { recursive: true });

    const results: TranscodeRenditionResult[] = [];
    for (let i = 0; i < renditions.length; i++) {
      const rendition = renditions[i];
      const folderName = RENDITION_FOLDER_NAME[rendition.quality];
      const renditionOutDir = join(outputRoot, folderName);
      await mkdir(renditionOutDir, { recursive: true });

      await runFfmpeg({
        inputPath,
        outDir: renditionOutDir,
        rendition,
        durationSeconds: probe.durationSeconds,
        onProgress: (fraction) => {
          const overallFraction = (i + fraction) / renditions.length;
          void report(10 + Math.round(overallFraction * 75), "transcoding");
        },
      });

      // Post-encode output validation: a truncated playlist can still exit
      // 0, so check for a real segment reference rather than trusting the
      // exit code alone.
      const playlistText = await readFile(join(renditionOutDir, "playlist.m3u8"), "utf-8");
      if (!playlistText.includes(".ts")) {
        throw new Error(`Rendition ${rendition.quality} produced an empty playlist`);
      }

      const fileSizeBytes = await getDirectorySizeBytes(renditionOutDir);
      completedQualities.push(rendition.quality);
      results.push({
        quality: rendition.quality,
        width: rendition.approxWidth,
        height: rendition.approxHeight,
        bitrateKbps: rendition.videoBitrateKbps,
        playlistObjectKey: `${renditionDir(tenantId, videoId, folderName)}playlist.m3u8`,
        fileSizeBytes,
      });
    }

    await report(85, "thumbnail");
    const thumbnailPath = join(scratchRoot, "thumbnail.jpg");
    await generateThumbnail(inputPath, thumbnailPath, Math.min(3, probe.durationSeconds / 2));

    const masterPlaylistContent = buildMasterPlaylist(renditions);
    await writeFile(join(outputRoot, "master.m3u8"), masterPlaylistContent, "utf-8");

    await report(90, "uploading");
    await uploadDirectory(env.s3HlsBucket, outputRoot, hlsPrefix(tenantId, videoId));
    await minioClient.fPutObject(env.s3HlsBucket, thumbnailKey(tenantId, videoId), thumbnailPath);

    await report(100, "uploading");

    return {
      videoId,
      tenantId,
      uploadGeneration,
      durationSeconds: probe.durationSeconds,
      thumbnailObjectKey: thumbnailKey(tenantId, videoId),
      masterPlaylistObjectKey: masterPlaylistKey(tenantId, videoId),
      renditions: results,
    };
  } catch (err) {
    // Don't leave a half-uploaded generation behind for the next attempt to
    // trip over — the idempotent cleanup at the top of the next attempt
    // would also catch this, but doing it here means a permanently failed
    // video doesn't leave orphaned objects until someone retries it.
    await removePrefix(env.s3HlsBucket, hlsPrefix(tenantId, videoId)).catch(() => undefined);
    throw err;
  } finally {
    await rm(scratchRoot, { recursive: true, force: true });
  }
}
