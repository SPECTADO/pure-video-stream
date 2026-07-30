import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type {
  AccessTokenPayload,
  AddPlaylistVideoRequest,
  CreatePlaylistRequest,
  ReorderPlaylistRequest,
} from "@spectado/types";
import { PrismaService } from "../common/prisma/prisma.service";

const POSITION_STEP = 1000;

@Injectable()
export class PlaylistsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AccessTokenPayload, dto: CreatePlaylistRequest) {
    return this.prisma.db.playlist.create({
      data: { tenantId: user.tenantId, title: dto.title, description: dto.description, createdById: user.sub },
    });
  }

  async findAll() {
    return this.prisma.db.playlist.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { videos: true } } },
    });
  }

  async findOne(playlistId: string) {
    const playlist = await this.getOwned(playlistId);
    const entries = await this.prisma.db.playlistVideo.findMany({
      where: { playlistId },
      orderBy: { position: "asc" },
      include: { video: { include: { renditions: true } } },
    });
    return { ...playlist, videos: entries.map((e) => ({ position: e.position, video: e.video })) };
  }

  async update(playlistId: string, dto: { title?: string; description?: string | null }) {
    await this.getOwned(playlistId);
    return this.prisma.db.playlist.update({ where: { id: playlistId }, data: dto });
  }

  async remove(playlistId: string): Promise<void> {
    await this.getOwned(playlistId);
    await this.prisma.db.playlist.update({ where: { id: playlistId }, data: { deletedAt: new Date() } });
  }

  async addVideo(playlistId: string, dto: AddPlaylistVideoRequest) {
    const playlist = await this.getOwned(playlistId);

    const video = await this.prisma.db.video.findUnique({ where: { id: dto.videoId, deletedAt: null } });
    if (!video) throw new NotFoundException("Video not found");

    let position = dto.position;
    if (position === undefined) {
      const last = await this.prisma.db.playlistVideo.findFirst({
        where: { playlistId },
        orderBy: { position: "desc" },
      });
      position = (last?.position ?? 0) + POSITION_STEP;
    }

    return this.prisma.db.playlistVideo.upsert({
      where: { playlistId_videoId: { playlistId, videoId: dto.videoId } },
      create: { tenantId: playlist.tenantId, playlistId, videoId: dto.videoId, position },
      update: { position },
    });
  }

  async removeVideo(playlistId: string, videoId: string): Promise<void> {
    await this.getOwned(playlistId);
    await this.prisma.db.playlistVideo.deleteMany({ where: { playlistId, videoId } });
  }

  async reorder(playlistId: string, dto: ReorderPlaylistRequest): Promise<void> {
    await this.getOwned(playlistId);

    const existing = await this.prisma.db.playlistVideo.findMany({ where: { playlistId } });
    const existingIds = new Set(existing.map((e) => e.videoId));
    const missing = dto.orderedVideoIds.filter((id) => !existingIds.has(id));
    if (missing.length > 0) {
      throw new BadRequestException(`Videos not in this playlist: ${missing.join(", ")}`);
    }

    await this.prisma.db.$transaction(
      dto.orderedVideoIds.map((videoId, index) =>
        this.prisma.db.playlistVideo.update({
          where: { playlistId_videoId: { playlistId, videoId } },
          data: { position: (index + 1) * POSITION_STEP },
        }),
      ),
    );
  }

  private async getOwned(playlistId: string) {
    const playlist = await this.prisma.db.playlist.findUnique({ where: { id: playlistId, deletedAt: null } });
    if (!playlist) throw new NotFoundException("Playlist not found");
    return playlist;
  }
}
