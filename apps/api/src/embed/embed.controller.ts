import { Controller, Get, Header, NotFoundException, Param, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import type { EmbedManifestResponse } from "@spectado/types";
import { renditionPlaylistKey } from "@spectado/types";
import type { Video } from "@spectado/db";
import { Public } from "../common/decorators/public.decorator";
import { EnvService } from "../common/config/env.service";
import { PrismaService } from "../common/prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { EmbedAuthService } from "./embed-auth.service";

/** Public, unauthenticated (by user JWT) surface — gated entirely by the
 * embed token. Split by cost, per the plan: playlists (master + variant
 * .m3u8, small/rare) are rewritten here so the token propagates onto every
 * referenced URI; segments (high-volume) go straight through Caddy -> MinIO,
 * gated by forward_auth to /internal/authorize-hls instead (see
 * internal.controller.ts). */
@Controller("embed")
export class EmbedController {
  constructor(
    private readonly embedAuth: EmbedAuthService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly env: EnvService,
  ) {}

  @Public()
  @Get("manifest")
  async manifest(@Query("token") token: string): Promise<EmbedManifestResponse> {
    const row = await this.embedAuth.loadTokenRow(token);
    if (!row) throw new NotFoundException("Invalid or expired embed token");

    if (row.scope === "VIDEO") {
      const video = await this.prisma.raw.video.findUnique({ where: { id: row.videoId! } });
      if (!video || video.deletedAt || video.status !== "READY") {
        throw new NotFoundException("Video not available");
      }
      return {
        scope: "VIDEO",
        masterPlaylistUrl: this.masterUrl(video.id, token),
        items: [this.toItem(video, token)],
      };
    }

    const entries = await this.prisma.raw.playlistVideo.findMany({
      where: { playlistId: row.playlistId! },
      orderBy: { position: "asc" },
      include: { video: true },
    });
    const readyVideos = entries.map((e) => e.video).filter((v) => !v.deletedAt && v.status === "READY");
    if (readyVideos.length === 0) {
      throw new NotFoundException("Playlist has no playable videos");
    }
    return {
      scope: "PLAYLIST",
      masterPlaylistUrl: this.masterUrl(readyVideos[0].id, token),
      items: readyVideos.map((v) => this.toItem(v, token)),
    };
  }

  @Public()
  @Get("hls/:videoId/master.m3u8")
  @Header("Content-Type", "application/vnd.apple.mpegurl")
  async masterPlaylist(
    @Param("videoId") videoId: string,
    @Query("token") token: string,
    @Req() req: Request,
  ): Promise<string> {
    const auth = await this.embedAuth.validateForVideo(token, videoId, req.headers.origin as string | undefined);
    if (!auth) throw new NotFoundException();

    const video = await this.prisma.raw.video.findUnique({ where: { id: videoId } });
    if (!video || !video.masterPlaylistObjectKey) throw new NotFoundException();

    const text = await this.storage.getHlsObjectText(video.masterPlaylistObjectKey);
    return this.rewriteMasterPlaylist(text, videoId, token);
  }

  @Public()
  @Get("hls/:videoId/:rendition/playlist.m3u8")
  @Header("Content-Type", "application/vnd.apple.mpegurl")
  async variantPlaylist(
    @Param("videoId") videoId: string,
    @Param("rendition") rendition: string,
    @Query("token") token: string,
    @Req() req: Request,
  ): Promise<string> {
    const auth = await this.embedAuth.validateForVideo(token, videoId, req.headers.origin as string | undefined);
    if (!auth) throw new NotFoundException();

    const key = renditionPlaylistKey(auth.tenantId, videoId, rendition);
    const text = await this.storage.getHlsObjectText(key);
    return this.rewriteVariantPlaylist(text, auth.tenantId, videoId, rendition, token);
  }

  private masterUrl(videoId: string, token: string): string {
    return `${this.env.publicApiUrl}/embed/hls/${videoId}/master.m3u8?token=${encodeURIComponent(token)}`;
  }

  private toItem(video: Video, token: string) {
    return {
      videoId: video.id,
      title: video.title,
      thumbnailUrl: video.thumbnailObjectKey
        ? `${this.env.publicCdnUrl}/hls/${video.tenantId}/${video.id}/thumbnail.jpg?token=${encodeURIComponent(token)}`
        : null,
      durationSeconds: video.durationSeconds,
      masterPlaylistUrl: this.masterUrl(video.id, token),
    };
  }

  private rewriteMasterPlaylist(text: string, videoId: string, token: string): string {
    return text
      .split("\n")
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) return line;
        const rendition = trimmed.split("/")[0];
        return `${this.env.publicApiUrl}/embed/hls/${videoId}/${rendition}/playlist.m3u8?token=${encodeURIComponent(token)}`;
      })
      .join("\n");
  }

  private rewriteVariantPlaylist(text: string, tenantId: string, videoId: string, rendition: string, token: string): string {
    return text
      .split("\n")
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) return line;
        return `${this.env.publicCdnUrl}/hls/${tenantId}/${videoId}/${rendition}/${trimmed}?token=${encodeURIComponent(token)}`;
      })
      .join("\n");
  }
}
