import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";
import { TRANSCODE_QUEUE_NAME, type TranscodeJobData } from "@spectado/types";
import { EnvService } from "../common/config/env.service";
import { createRedisConnection } from "./redis-connection";

@Injectable()
export class QueueProducerService implements OnModuleDestroy {
  private readonly queue: Queue<TranscodeJobData>;

  constructor(env: EnvService) {
    this.queue = new Queue(TRANSCODE_QUEUE_NAME, { connection: createRedisConnection(env) });
  }

  /** jobId = videoId — dedupes double `complete-upload` submissions (adding
   * with an id that's still waiting/active is a no-op returning the existing
   * job) and supports retry: a previously completed/failed job with the same
   * id is removed first so retry actually starts a fresh run rather than
   * silently no-op'ing against the old finished job. */
  async enqueueTranscode(data: TranscodeJobData): Promise<string> {
    const existing = await this.queue.getJob(data.videoId);
    if (existing) {
      const state = await existing.getState();
      if (state === "completed" || state === "failed") {
        await existing.remove();
      }
    }

    const job = await this.queue.add(TRANSCODE_QUEUE_NAME, data, {
      jobId: data.videoId,
      attempts: 3,
      backoff: { type: "exponential", delay: 30_000 },
      removeOnComplete: { age: 60 * 60 * 24 * 7 },
      removeOnFail: { age: 60 * 60 * 24 * 30 },
    });
    return job.id!;
  }

  /** Best-effort: removes the job if it's still waiting/active. Returns
   * false (not an error) if it already finished or doesn't exist. */
  async removeIfPending(videoId: string): Promise<boolean> {
    const job = await this.queue.getJob(videoId);
    if (!job) return false;
    const state = await job.getState();
    if (state === "completed" || state === "failed") return false;
    await job.remove();
    return true;
  }

  async onModuleDestroy() {
    await this.queue.close();
  }
}
