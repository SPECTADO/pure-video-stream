// "../generated/client" (not "./generated/client"): the generated client
// lives outside src/, a sibling of both src/ and dist/, so this same
// relative path resolves correctly whether it's used from src/index.ts
// (tsx/ts-node) or from the compiled dist/index.js.
export { PrismaClient, Prisma } from "../generated/client";
export * from "../generated/client";
export { createPrismaClient } from "./client";

/** Prisma model names (as used in extension `query` component keys) that
 * carry a tenantId column and MUST be scoped by every query. Consumed by
 * apps/api's tenant-isolation Prisma Client Extension — see
 * apps/api/src/common/prisma/prisma.service.ts. Keep in sync with schema.prisma.
 *
 * `embedToken` is deliberately EXCLUDED: it's read on the public embed path
 * (authorize-hls, manifest) before any tenant is known — the token's claimed
 * tenantId is verified against the DB row *after* an unscoped lookup by id,
 * not before. Tenant-authenticated embed-token management endpoints
 * (issue/list/revoke) filter by tenantId manually in EmbedTokensService. */
export const TENANT_SCOPED_MODELS = [
  "user",
  "video",
  "videoRendition",
  "transcodeJob",
  "playlist",
  "playlistVideo",
] as const;

export type TenantScopedModel = (typeof TENANT_SCOPED_MODELS)[number];
