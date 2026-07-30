import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/client";

/** Prisma 7 requires an explicit driver adapter for runtime queries (there's
 * no more "just reads DATABASE_URL" query-engine-binary mode) — this is the
 * one place that constructs it, so every PrismaClient in the app (and the
 * seed script) is wired the same way. */
export function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}
