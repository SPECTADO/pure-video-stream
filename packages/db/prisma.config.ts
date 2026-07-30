import { defineConfig, env } from "prisma/config";

// Prisma 7: schema.prisma's datasource block no longer carries a `url` —
// the CLI (migrate/studio) reads the connection string from here instead.
// Runtime PrismaClient queries go through a driver adapter (see
// src/client.ts), which is a separate, unrelated code path.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
