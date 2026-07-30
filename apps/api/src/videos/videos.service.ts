import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import type {
  AccessTokenPayload,
  CreateVideoRequest,
  CreateVideoResponse,
  UpdateVideoRequest,
  VideoDetailResponse,
  VideoStatus,
  VideoStatusResponse,
} from "@spectado/types";
import { sourceObjectKey } from "@spectado/types";
import type { Video, VideoRendition } from "@spectado/db";
import { PrismaService } from "../common/prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { QueueProducerService } from "../queue/queue-producer.service";
import { EnvService } from "../common/config/env.service";
import { EmbedTokensService } from "../embed/embed-tokens.service";

type VideoWithRenditions = Video & { renditions: VideoRendition[] };

@Injectable()
export class VideosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly queue: QueueProducerService,
    private readonly env: EnvService,
    private readonly embedTokens: EmbedTokensService,
  ) {}

  async create(user: AccessTokenPayload, dto: CreateVideoRequest): Promise<CreateVideoResponse> {
    const videoId = randomUUID();
    const ext = extname(dto.fileName).replace(".", "") || "bin";
    const objectKey = sourceObjectKey(user.tenantId, videoId, ext);

    await this.prisma.db.video.create({
      data: {
        id: videoId,
        tenantId: user.tenantId,
        uploaderId: user.sub,
        title: dto.title,
        description: dto.description,
        status: "UPLOADING",
        sourceObjectKey: objectKey,
        sourceContentType: dto.contentType,
        sourceSizeBytes: BigInt(dto.fileSizeBytes),
      },
    });

    const { url, expiresAt } = await this.storage.presignUploadUrl(objectKey);

    return {
      videoId,
      upload: { method: "PUT", url, expiresAt: expiresAt.toISOString() },
    };
  }

  async completeUpload(user: AccessTokenPayload, videoId: string): Promise<VideoStatusResponse> {
    const video = await this.getOwned(videoId);

    if (video.status !== "UPLOADING") {
      // Idempotent: a repeat call after the first succeeded just returns
      // current state instead of erroring or double-enqueuing.
      return this.toStatusResponse(videoId);
    }

    let stat: { size: number };
    try {
      stat = await this.storage.statUpload(video.sourceObjectKey);
    } catch {
      throw new BadRequestException("Uploaded object not found — did the browser PUT finish?");
    }

    await this.prisma.db.video.update({
      where: { id: videoId },
      data: { status: "QUEUED", sourceSizeBytes: BigInt(stat.size) },
    });

    await this.upsertTranscodeJob(user.tenantId, videoId, video.uploadGeneration);

    await this.queue.enqueueTranscode({
      videoId,
      tenantId: user.tenantId,
      uploadGeneration: video.uploadGeneration,
      sourceObjectKey: video.sourceObjectKey,
    });

    return this.toStatusResponse(videoId);
  }

  async findAll(
    user: AccessTokenPayload,
    query: { status?: VideoStatus; search?: string; page?: number },
  ): Promise<VideoDetailResponse[]> {
    const page = query.page && query.page > 0 ? query.page : 1;
    const pageSize = 25;
    const videos = await this.prisma.db.video.findMany({
      where: {
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.search ? { title: { contains: query.search, mode: "insensitive" as const } } : {}),
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { renditions: true },
    });
    return Promise.all(videos.map((v) => this.toDetailResponse(user, v)));
  }

  async findOne(user: AccessTokenPayload, videoId: string): Promise<VideoDetailResponse> {
    const video = await this.getOwned(videoId, true);
    return this.toDetailResponse(user, video);
  }

  async getStatusResponse(videoId: string): Promise<VideoStatusResponse> {
    return this.toStatusResponse(videoId);
  }

  async update(user: AccessTokenPayload, videoId: string, dto: UpdateVideoRequest): Promise<VideoDetailResponse> {
    await this.getOwned(videoId);
    const updated = await this.prisma.db.video.update({
      where: { id: videoId },
      data: { title: dto.title, description: dto.description },
      include: { renditions: true },
    });
    return this.toDetailResponse(user, updated);
  }

  async remove(videoId: string): Promise<void> {
    const video = await this.getOwned(videoId);

    await this.prisma.db.video.update({ where: { id: videoId }, data: { deletedAt: new Date() } });
    await this.queue.removeIfPending(videoId);

    // Best-effort, async — if a transcode was mid-flight and finishes
    // anyway, TranscodeEventsService checks deletedAt before persisting and
    // cleans up the objects that run just produced instead.
    void this.storage.removeUploadPrefix(`${video.tenantId}/${videoId}/`);
    void this.storage.removeHlsPrefix(`${video.tenantId}/${videoId}/`);
  }

  async retry(user: AccessTokenPayload, videoId: string): Promise<VideoStatusResponse> {
    const video = await this.getOwned(videoId);
    if (video.status !== "FAILED") {
      throw new BadRequestException("Only FAILED videos can be retried");
    }

    await this.prisma.db.video.update({ where: { id: videoId }, data: { status: "QUEUED", failureReason: null } });
    await this.upsertTranscodeJob(user.tenantId, videoId, video.uploadGeneration);
    await this.queue.enqueueTranscode({
      videoId,
      tenantId: user.tenantId,
      uploadGeneration: video.uploadGeneration,
      sourceObjectKey: video.sourceObjectKey,
    });

    return this.toStatusResponse(videoId);
  }

  private async upsertTranscodeJob(tenantId: string, videoId: string, uploadGeneration: number) {
    await this.prisma.db.transcodeJob.upsert({
      where: { bullJobId: videoId },
      create: { tenantId, videoId, uploadGeneration, bullJobId: videoId, status: "QUEUED", progressPercent: 0 },
      update: { uploadGeneration, status: "QUEUED", progressPercent: 0, errorMessage: null, finishedAt: null },
    });
  }

  private async getOwned(videoId: string, withRenditions = false): Promise<VideoWithRenditions> {
    const video = await this.prisma.db.video.findUnique({
      where: { id: videoId, deletedAt: null },
      include: { renditions: withRenditions },
    });
    if (!video) throw new NotFoundException("Video not found");
    return video as VideoWithRenditions;
  }

  private async toStatusResponse(videoId: string): Promise<VideoStatusResponse> {
    const video = await this.getOwned(videoId, true);
    const job = await this.prisma.db.transcodeJob.findUnique({ where: { bullJobId: videoId } });
    return {
      id: video.id,
      status: video.status,
      progressPercent: job?.progressPercent ?? (video.status === "READY" ? 100 : 0),
      failureReason: video.failureReason,
      renditions: video.renditions.map((r) => ({
        quality: r.quality,
        width: r.width,
        height: r.height,
        bitrateKbps: r.bitrateKbps,
        status: r.status,
      })),
    };
  }

  private async toDetailResponse(user: AccessTokenPayload, video: VideoWithRenditions): Promise<VideoDetailResponse> {
    // The portal's own preview player goes through the same embed-gated
    // routes as any other embed — it just auto-mints (and reuses) a hidden
    // token instead of making the user create one manually. See
    // EmbedTokensService.getOrCreatePreviewToken.
    let token: string | null = null;
    if (video.status === "READY") {
      token = await this.embedTokens.getOrCreatePreviewToken(user.tenantId, user.sub, video.id);
    }

    return {
      id: video.id,
      title: video.title,
      description: video.description,
      status: video.status,
      failureReason: video.failureReason,
      durationSeconds: video.durationSeconds,
      thumbnailUrl:
        video.thumbnailObjectKey && token
          ? `${this.env.publicCdnUrl}/hls/${video.tenantId}/${video.id}/thumbnail.jpg?token=${encodeURIComponent(token)}`
          : null,
      masterPlaylistUrl:
        video.masterPlaylistObjectKey && token
          ? `${this.env.publicApiUrl}/embed/hls/${video.id}/master.m3u8?token=${encodeURIComponent(token)}`
          : null,
      renditions: video.renditions.map((r) => ({
        quality: r.quality,
        width: r.width,
        height: r.height,
        bitrateKbps: r.bitrateKbps,
        status: r.status,
      })),
      createdAt: video.createdAt.toISOString(),
      updatedAt: video.updatedAt.toISOString(),
    };
  }
}
