import IORedis from "ioredis";
import { Worker } from "bullmq";
import { TRANSCODE_QUEUE_NAME } from "@spectado/types";
import { env } from "./env";
import { processTranscodeJob } from "./pipeline/transcode";

const connection = new IORedis(env.redisUrl, { maxRetriesPerRequest: null });

const worker = new Worker(TRANSCODE_QUEUE_NAME, processTranscodeJob, {
  connection,
  concurrency: env.concurrency,
  // Generous — BullMQ auto-renews this while the job is actively being
  // processed, so long transcodes (4K, long-form) don't get treated as
  // stalled mid-run.
  lockDuration: 10 * 60_000,
});

worker.on("completed", (job) => {
  console.log(`[worker] job ${job.id} completed`);
});

worker.on("failed", (job, err) => {
  console.error(`[worker] job ${job?.id} failed:`, err);
});

console.log(`[worker] listening on queue "${TRANSCODE_QUEUE_NAME}" with concurrency ${env.concurrency}`);

async function shutdown() {
  await worker.close();
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
