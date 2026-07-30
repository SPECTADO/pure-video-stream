// Mirrors packages/db/prisma/schema.prisma enums. Keep in sync manually —
// Prisma's generated enums aren't importable from a non-DB package.

export const TenantStatus = ["ACTIVE", "SUSPENDED"] as const;
export type TenantStatus = (typeof TenantStatus)[number];

export const UserRole = ["OWNER", "ADMIN", "EDITOR", "VIEWER"] as const;
export type UserRole = (typeof UserRole)[number];

const ROLE_RANK: Record<UserRole, number> = {
  VIEWER: 0,
  EDITOR: 1,
  ADMIN: 2,
  OWNER: 3,
};

export function roleAtLeast(role: UserRole, required: UserRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[required];
}

export const VideoStatus = [
  "UPLOADING",
  "QUEUED",
  "PROCESSING",
  "READY",
  "FAILED",
] as const;
export type VideoStatus = (typeof VideoStatus)[number];

export const RenditionQuality = ["P360", "P720", "P1080", "P2160"] as const;
export type RenditionQuality = (typeof RenditionQuality)[number];

export const RENDITION_LADDER: Record<
  RenditionQuality,
  { height: number; videoBitrateKbps: number; maxrateKbps: number; bufsizeKbps: number; audioBitrateKbps: number }
> = {
  P360: { height: 360, videoBitrateKbps: 800, maxrateKbps: 856, bufsizeKbps: 1600, audioBitrateKbps: 96 },
  P720: { height: 720, videoBitrateKbps: 2800, maxrateKbps: 2996, bufsizeKbps: 5600, audioBitrateKbps: 128 },
  P1080: { height: 1080, videoBitrateKbps: 5000, maxrateKbps: 5350, bufsizeKbps: 10000, audioBitrateKbps: 128 },
  P2160: { height: 2160, videoBitrateKbps: 16000, maxrateKbps: 17120, bufsizeKbps: 32000, audioBitrateKbps: 192 },
};

/** MinIO/URL path segment for each rendition (e.g. `hls/{tenant}/{video}/360p/playlist.m3u8`)
 * — distinct from the Prisma enum value (P360) used in the DB. Every place
 * that builds or parses an object key/URL for a rendition must go through
 * this map (or its inverse) rather than hand-rolling the string, so the two
 * naming schemes never drift apart. */
export const RENDITION_FOLDER_NAME: Record<RenditionQuality, string> = {
  P360: "360p",
  P720: "720p",
  P1080: "1080p",
  P2160: "2160p",
};

const FOLDER_NAME_TO_QUALITY: Record<string, RenditionQuality> = Object.fromEntries(
  Object.entries(RENDITION_FOLDER_NAME).map(([quality, folder]) => [folder, quality as RenditionQuality]),
);

export function renditionFolderToQuality(folder: string): RenditionQuality | undefined {
  return FOLDER_NAME_TO_QUALITY[folder];
}

export const RenditionStatus = ["PENDING", "PROCESSING", "READY", "FAILED"] as const;
export type RenditionStatus = (typeof RenditionStatus)[number];

export const TranscodeJobStatus = ["QUEUED", "ACTIVE", "COMPLETED", "FAILED"] as const;
export type TranscodeJobStatus = (typeof TranscodeJobStatus)[number];

export const EmbedScope = ["VIDEO", "PLAYLIST"] as const;
export type EmbedScope = (typeof EmbedScope)[number];
