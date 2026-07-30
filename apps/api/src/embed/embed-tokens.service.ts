import { Injectable, NotFoundException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { randomUUID } from "node:crypto";
import type { CreateEmbedTokenRequest, CreateEmbedTokenResponse, EmbedScope, EmbedTokenPayload } from "@spectado/types";
import { EnvService } from "../common/config/env.service";
import { PrismaService } from "../common/prisma/prisma.service";

/** Reserved label for the auto-issued token backing the portal's own inline
 * preview player — kept out of the user-facing "your embed links" list. */
const PREVIEW_TOKEN_LABEL = "__preview__";
const PREVIEW_TOKEN_TTL_SECONDS = 60 * 60 * 6;

/** EmbedToken isn't in TENANT_SCOPED_MODELS (see packages/db) because it's
 * read unscoped on the public embed path before any tenant is known. Here —
 * issuance/list/revoke, called from an authenticated tenant request — every
 * query manually includes tenantId instead of relying on the Prisma
 * extension, since prisma.raw doesn't auto-filter this model. */
@Injectable()
export class EmbedTokensService {
  constructor(
    private readonly jwt: JwtService,
    private readonly env: EnvService,
    private readonly prisma: PrismaService,
  ) {}

  async issue(params: {
    tenantId: string;
    userId: string;
    scope: EmbedScope;
    videoId?: string;
    playlistId?: string;
    dto: CreateEmbedTokenRequest;
    label?: string;
  }): Promise<CreateEmbedTokenResponse> {
    const id = randomUUID();
    const expiresAt = new Date(Date.now() + params.dto.expiresInSeconds * 1000);

    await this.prisma.raw.embedToken.create({
      data: {
        id,
        tenantId: params.tenantId,
        scope: params.scope,
        videoId: params.videoId,
        playlistId: params.playlistId,
        label: params.label ?? params.dto.label,
        allowedDomains: params.dto.allowedDomains,
        createdById: params.userId,
        expiresAt,
      },
    });

    const token = this.sign(
      { jti: id, tenantId: params.tenantId, scope: params.scope, videoId: params.videoId, playlistId: params.playlistId },
      params.dto.expiresInSeconds,
    );

    const embedUrl =
      params.scope === "VIDEO"
        ? `${this.env.publicPlayerUrl}/embed/video/${params.videoId}?token=${token}`
        : `${this.env.publicPlayerUrl}/embed/playlist/${params.playlistId}?token=${token}`;

    return { id, token, embedUrl, expiresAt: expiresAt.toISOString() };
  }

  async list(tenantId: string, filter: { videoId?: string; playlistId?: string }) {
    return this.prisma.raw.embedToken.findMany({
      where: { tenantId, label: { not: PREVIEW_TOKEN_LABEL }, ...filter },
      orderBy: { createdAt: "desc" },
    });
  }

  async revoke(tenantId: string, tokenId: string): Promise<void> {
    const row = await this.prisma.raw.embedToken.findUnique({ where: { id: tokenId } });
    if (!row || row.tenantId !== tenantId) {
      throw new NotFoundException("Embed token not found");
    }
    await this.prisma.raw.embedToken.update({ where: { id: tokenId }, data: { revokedAt: new Date() } });
  }

  /** Backs the portal's own inline preview player: an authenticated tenant
   * user viewing their own video shouldn't have to mint a public embed link
   * first. Reuses one long-lived, hidden token per video instead of minting
   * a fresh row on every detail-page view. */
  async getOrCreatePreviewToken(tenantId: string, userId: string, videoId: string): Promise<string> {
    const reusable = await this.prisma.raw.embedToken.findFirst({
      where: {
        tenantId,
        videoId,
        label: PREVIEW_TOKEN_LABEL,
        revokedAt: null,
        expiresAt: { gt: new Date(Date.now() + 5 * 60_000) },
      },
      orderBy: { createdAt: "desc" },
    });

    if (reusable) {
      const remainingSeconds = Math.max(300, Math.floor((reusable.expiresAt.getTime() - Date.now()) / 1000));
      return this.sign(
        { jti: reusable.id, tenantId, scope: "VIDEO", videoId },
        remainingSeconds,
      );
    }

    const created = await this.issue({
      tenantId,
      userId,
      scope: "VIDEO",
      videoId,
      dto: { expiresInSeconds: PREVIEW_TOKEN_TTL_SECONDS, allowedDomains: [] },
      label: PREVIEW_TOKEN_LABEL,
    });
    return created.token;
  }

  private sign(
    fields: { jti: string; tenantId: string; scope: EmbedScope; videoId?: string; playlistId?: string },
    expiresInSeconds: number,
  ): string {
    const payload: EmbedTokenPayload = {
      jti: fields.jti,
      tenantId: fields.tenantId,
      scope: fields.scope,
      resourceId: fields.scope === "VIDEO" ? fields.videoId! : fields.playlistId!,
      allowedDomains: [],
    };
    return this.jwt.sign(payload, { secret: this.env.embedTokenSecret, expiresIn: expiresInSeconds });
  }
}
