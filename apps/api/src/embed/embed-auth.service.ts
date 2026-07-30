import { Injectable, Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { EmbedTokenPayload } from "@spectado/types";
import { EnvService } from "../common/config/env.service";
import { PrismaService } from "../common/prisma/prisma.service";

export interface EmbedAuthResult {
  tenantId: string;
  scope: "VIDEO" | "PLAYLIST";
}

function domainMatches(origin: string | undefined, allowed: string[]): boolean {
  if (allowed.length === 0) return true; // "unlisted": possession of the token is the gate
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).hostname;
  } catch {
    return false;
  }
  return allowed.some((pattern) => {
    if (pattern.startsWith("*.")) {
      const suffix = pattern.slice(1); // ".example.com"
      return host.endsWith(suffix) || host === pattern.slice(2);
    }
    return host === pattern;
  });
}

/** Shared validation used by both the public manifest/hls-rewrite routes and
 * Caddy's forward_auth target. The JWT is a fast lookup key (jti ==
 * EmbedToken.id) — the DB row is the source of truth for revocation and the
 * allowed-domain list, so every check re-reads it rather than trusting only
 * the signed claims. No Redis caching in v1 (documented perf optimization
 * for later if per-segment DB load becomes a bottleneck). */
@Injectable()
export class EmbedAuthService {
  private readonly logger = new Logger(EmbedAuthService.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly env: EnvService,
    private readonly prisma: PrismaService,
  ) {}

  /** Validates a token against a concrete videoId being accessed (for
   * PLAYLIST-scoped tokens this checks playlist membership, not just the
   * token's own resourceId). Throws nothing — returns null on any failure so
   * callers can respond 403 uniformly without leaking why. */
  async validateForVideo(token: string | undefined, videoId: string, origin?: string): Promise<EmbedAuthResult | null> {
    if (!token) return null;
    let payload: EmbedTokenPayload;
    try {
      payload = this.jwt.verify(token, { secret: this.env.embedTokenSecret });
    } catch {
      return null;
    }

    const row = await this.prisma.raw.embedToken.findUnique({ where: { id: payload.jti } });
    if (!row || row.revokedAt || row.expiresAt.getTime() < Date.now()) {
      return null;
    }

    const tenant = await this.prisma.raw.tenant.findUnique({ where: { id: row.tenantId } });
    if (!tenant || tenant.status !== "ACTIVE") {
      return null;
    }

    if (row.scope === "VIDEO") {
      if (row.videoId !== videoId) return null;
    } else {
      if (!row.playlistId) return null;
      const membership = await this.prisma.raw.playlistVideo.findUnique({
        where: { playlistId_videoId: { playlistId: row.playlistId, videoId } },
      });
      if (!membership) return null;
    }

    if (!domainMatches(origin, row.allowedDomains)) {
      return null;
    }

    return { tenantId: row.tenantId, scope: row.scope };
  }

  /** For /embed/manifest, which needs the resource (video or playlist) the
   * token was actually issued for, before we know which concrete videoId(s)
   * are involved. */
  async loadTokenRow(token: string | undefined) {
    if (!token) return null;
    let payload: EmbedTokenPayload;
    try {
      payload = this.jwt.verify(token, { secret: this.env.embedTokenSecret });
    } catch {
      return null;
    }
    const row = await this.prisma.raw.embedToken.findUnique({ where: { id: payload.jti } });
    if (!row || row.revokedAt || row.expiresAt.getTime() < Date.now()) {
      return null;
    }
    const tenant = await this.prisma.raw.tenant.findUnique({ where: { id: row.tenantId } });
    if (!tenant || tenant.status !== "ACTIVE") {
      return null;
    }
    return row;
  }

  /** Parses `/hls/{tenantId}/{videoId}/...?token=...` out of the full
   * request URI (path + query) Caddy forwards via X-Forwarded-Uri for the
   * authorize-hls check. Caddy's forward_auth guarantees this header carries
   * the ORIGINAL request's path and query string, unlike the subrequest's
   * own query string (which forward_auth does not populate by default) — so
   * this is the one reliable place to read the embed token from. */
  parseHlsPath(uri: string): { tenantId: string; videoId: string; token: string | undefined } | null {
    const [pathPart, queryPart] = uri.split("?");
    const match = /^\/hls\/([^/]+)\/([^/]+)\//.exec(pathPart);
    if (!match) return null;
    const token = queryPart ? new URLSearchParams(queryPart).get("token") ?? undefined : undefined;
    return { tenantId: match[1], videoId: match[2], token };
  }
}
