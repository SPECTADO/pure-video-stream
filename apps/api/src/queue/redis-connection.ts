import IORedis from "ioredis";
import { EnvService } from "../common/config/env.service";

/** BullMQ requires `maxRetriesPerRequest: null` on any connection used for
 * its blocking commands (Queue, QueueEvents, Worker) — without it BullMQ
 * throws at startup. */
export function createRedisConnection(env: EnvService): IORedis {
  return new IORedis(env.redisUrl, { maxRetriesPerRequest: null });
}
