import { z } from "zod";
import { EmbedScope, RenditionQuality, RenditionStatus, UserRole, VideoStatus } from "./enums";

export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const LoginResponseSchema = z.object({
  accessToken: z.string(),
  user: z.object({
    id: z.string(),
    email: z.string(),
    role: z.enum(UserRole),
    tenantId: z.string(),
  }),
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const CreateVideoRequestSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).optional(),
  fileName: z.string().min(1),
  fileSizeBytes: z.number().int().positive(),
  contentType: z.string().min(1),
});
export type CreateVideoRequest = z.infer<typeof CreateVideoRequestSchema>;

export const CreateVideoResponseSchema = z.object({
  videoId: z.string(),
  upload: z.object({
    method: z.literal("PUT"),
    url: z.string(),
    expiresAt: z.string(),
  }),
});
export type CreateVideoResponse = z.infer<typeof CreateVideoResponseSchema>;

export const UpdateVideoRequestSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(5000).nullable().optional(),
});
export type UpdateVideoRequest = z.infer<typeof UpdateVideoRequestSchema>;

export const VideoRenditionDtoSchema = z.object({
  quality: z.enum(RenditionQuality),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  bitrateKbps: z.number().int().nullable(),
  status: z.enum(RenditionStatus),
});
export type VideoRenditionDto = z.infer<typeof VideoRenditionDtoSchema>;

export const VideoStatusResponseSchema = z.object({
  id: z.string(),
  status: z.enum(VideoStatus),
  progressPercent: z.number().int().min(0).max(100),
  failureReason: z.string().nullable(),
  renditions: z.array(VideoRenditionDtoSchema),
});
export type VideoStatusResponse = z.infer<typeof VideoStatusResponseSchema>;

export const VideoDetailResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  status: z.enum(VideoStatus),
  failureReason: z.string().nullable(),
  durationSeconds: z.number().nullable(),
  thumbnailUrl: z.string().nullable(),
  masterPlaylistUrl: z.string().nullable(),
  renditions: z.array(VideoRenditionDtoSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type VideoDetailResponse = z.infer<typeof VideoDetailResponseSchema>;

export const CreatePlaylistRequestSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).optional(),
});
export type CreatePlaylistRequest = z.infer<typeof CreatePlaylistRequestSchema>;

export const AddPlaylistVideoRequestSchema = z.object({
  videoId: z.string(),
  position: z.number().int().optional(),
});
export type AddPlaylistVideoRequest = z.infer<typeof AddPlaylistVideoRequestSchema>;

export const ReorderPlaylistRequestSchema = z.object({
  orderedVideoIds: z.array(z.string()).min(1),
});
export type ReorderPlaylistRequest = z.infer<typeof ReorderPlaylistRequestSchema>;

export const CreateEmbedTokenRequestSchema = z.object({
  expiresInSeconds: z.number().int().positive().max(60 * 60 * 24 * 365).default(60 * 60 * 24 * 30),
  allowedDomains: z.array(z.string()).default([]),
  label: z.string().max(200).optional(),
});
export type CreateEmbedTokenRequest = z.infer<typeof CreateEmbedTokenRequestSchema>;

export const CreateEmbedTokenResponseSchema = z.object({
  id: z.string(),
  token: z.string(),
  embedUrl: z.string(),
  expiresAt: z.string(),
});
export type CreateEmbedTokenResponse = z.infer<typeof CreateEmbedTokenResponseSchema>;

export const EmbedManifestResponseSchema = z.object({
  scope: z.enum(EmbedScope),
  masterPlaylistUrl: z.string(),
  items: z.array(
    z.object({
      videoId: z.string(),
      title: z.string(),
      thumbnailUrl: z.string().nullable(),
      durationSeconds: z.number().nullable(),
      masterPlaylistUrl: z.string(),
    }),
  ),
});
export type EmbedManifestResponse = z.infer<typeof EmbedManifestResponseSchema>;

export const CreateTenantRequestSchema = z.object({
  slug: z
    .string()
    .min(2)
    .max(63)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "lowercase alphanumeric with hyphens"),
  name: z.string().min(1).max(300),
  ownerEmail: z.string().email(),
  ownerPassword: z.string().min(8),
});
export type CreateTenantRequest = z.infer<typeof CreateTenantRequestSchema>;
