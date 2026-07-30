import { RenditionQuality } from "./enums";

export const TRANSCODE_QUEUE_NAME = "transcode";

/** BullMQ job payload the API enqueues; the worker never touches Postgres, so
 * everything it needs to do its job must be in here. */
export interface TranscodeJobData {
  videoId: string;
  tenantId: string;
  uploadGeneration: number;
  sourceObjectKey: string;
}

export interface TranscodeJobProgress {
  percent: number;
  stage: "downloading" | "probing" | "transcoding" | "uploading" | "thumbnail";
  renditionsCompleted: RenditionQuality[];
}

export interface TranscodeRenditionResult {
  quality: RenditionQuality;
  width: number;
  height: number;
  bitrateKbps: number;
  playlistObjectKey: string;
  fileSizeBytes: number;
}

/** Return value of the worker's processor; becomes the BullMQ `completed`
 * event's `returnvalue`, which the API's QueueEvents listener persists. */
export interface TranscodeJobResult {
  videoId: string;
  tenantId: string;
  uploadGeneration: number;
  durationSeconds: number;
  thumbnailObjectKey: string;
  masterPlaylistObjectKey: string;
  renditions: TranscodeRenditionResult[];
}
