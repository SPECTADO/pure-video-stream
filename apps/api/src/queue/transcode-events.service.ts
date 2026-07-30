import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Queue, QueueEvents } from "bullmq";
import { TRANSCODE_QUEUE_NAME, type TranscodeJobProgress, type TranscodeJobResult } from "@spectado/types";
import { EnvService } from "../common/config/env.service";
import { PrismaService } from "../common/prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { createRedisConnection } from "./redis-connection";

function parseMaybeJson<T>(value: unknown): T | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return undefined;
    }
  }
  return value as T;
}

/** The worker never touches Postgres (see plan) — this listener is the ONLY
 * place BullMQ job state becomes DB state. It runs outside any HTTP request,
 * so there's no CLS tenant context; it uses the unscoped `prisma.raw` client
 * and derives/verifies tenantId from the Video row itself, the same trusted-
 * exception pattern used for login and embed-token lookups. */
@Injectable()
export class TranscodeEventsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TranscodeEventsService.name);
  private readonly events: QueueEvents;
  private readonly queue: Queue;

  constructor(
    env: EnvService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {
    this.events = new QueueEvents(TRANSCODE_QUEUE_NAME, { connection: createRedisConnection(env) });
    this.queue = new Queue(TRANSCODE_QUEUE_NAME, { connection: createRedisConnection(env) });
  }

  onModuleInit() {
    this.events.on("progress", ({ jobId, data }) => {
      const progress = parseMaybeJson<TranscodeJobProgress>(data);
      if (!progress) return;
      this.handleProgress(jobId, progress).catch((err) =>
        this.logger.error(`progress handler failed for job ${jobId}: ${err}`),
      );
    });
    this.events.on("completed", ({ jobId }) => {
      this.handleCompleted(jobId).catch((err) => this.logger.error(`completed handler failed for job ${jobId}: ${err}`));
    });
    this.events.on("failed", ({ jobId, failedReason }) => {
      this.handleFailed(jobId, failedReason).catch((err) =>
        this.logger.error(`failed handler failed for job ${jobId}: ${err}`),
      );
    });
  }

  private async handleProgress(videoId: string, progress: TranscodeJobProgress) {
    await this.prisma.raw.transcodeJob.updateMany({
      where: { videoId, status: { in: ["QUEUED", "ACTIVE"] } },
      data: { status: "ACTIVE", progressPercent: progress.percent ?? 0, startedAt: new Date() },
    });
    await this.prisma.raw.video.updateMany({
      where: { id: videoId, status: "QUEUED" },
      data: { status: "PROCESSING" },
    });
  }

  private async handleCompleted(videoId: string) {
    const job = await this.queue.getJob(videoId);
    const result = job?.returnvalue as TranscodeJobResult | undefined;
    if (!result) {
      this.logger.warn(`completed event for video ${videoId} had no return value`);
      return;
    }

    const video = await this.prisma.raw.video.findUnique({ where: { id: videoId } });
    if (!video) return;

    if (video.deletedAt) {
      // Deleted mid-transcode: don't persist renditions nobody will see.
      await this.storage.removeHlsPrefix(`${video.tenantId}/${videoId}/`);
      return;
    }

    await this.prisma.raw.$transaction([
      ...result.renditions.map((r) =>
        this.prisma.raw.videoRendition.upsert({
          where: {
            videoId_uploadGeneration_quality: {
              videoId,
              uploadGeneration: result.uploadGeneration,
              quality: r.quality,
            },
          },
          create: {
            tenantId: video.tenantId,
            videoId,
            uploadGeneration: result.uploadGeneration,
            quality: r.quality,
            width: r.width,
            height: r.height,
            bitrateKbps: r.bitrateKbps,
            playlistObjectKey: r.playlistObjectKey,
            fileSizeBytes: BigInt(r.fileSizeBytes),
            status: "READY",
          },
          update: {
            width: r.width,
            height: r.height,
            bitrateKbps: r.bitrateKbps,
            playlistObjectKey: r.playlistObjectKey,
            fileSizeBytes: BigInt(r.fileSizeBytes),
            status: "READY",
            errorMessage: null,
          },
        }),
      ),
      this.prisma.raw.video.update({
        where: { id: videoId },
        data: {
          status: "READY",
          durationSeconds: result.durationSeconds,
          thumbnailObjectKey: result.thumbnailObjectKey,
          masterPlaylistObjectKey: result.masterPlaylistObjectKey,
          readyAt: new Date(),
          failureReason: null,
        },
      }),
      this.prisma.raw.transcodeJob.updateMany({
        where: { videoId },
        data: { status: "COMPLETED", progressPercent: 100, finishedAt: new Date() },
      }),
    ]);
  }

  private async handleFailed(videoId: string, failedReason: string) {
    const video = await this.prisma.raw.video.findUnique({ where: { id: videoId } });
    if (!video) return;

    if (video.deletedAt) {
      await this.storage.removeHlsPrefix(`${video.tenantId}/${videoId}/`);
      return;
    }

    await this.prisma.raw.$transaction([
      this.prisma.raw.video.update({
        where: { id: videoId },
        data: { status: "FAILED", failureReason: failedReason },
      }),
      this.prisma.raw.transcodeJob.updateMany({
        where: { videoId },
        data: { status: "FAILED", errorMessage: failedReason, finishedAt: new Date() },
      }),
    ]);
  }

  async onModuleDestroy() {
    await this.events.close();
    await this.queue.close();
  }
}
