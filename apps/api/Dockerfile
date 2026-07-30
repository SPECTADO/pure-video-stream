# syntax=docker/dockerfile:1.7
FROM node:20-bookworm-slim AS base
# Prisma's engine-selection auto-detect shells out to `openssl version` to
# pick the right prebuilt engine binary; node:*-bookworm-slim has libssl3 but
# not the openssl CLI itself, so without it detection silently falls back to
# a wrong guess (openssl-1.1.x) and the engine fails to start at runtime.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@9 --activate
WORKDIR /workspace

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY apps/portal/package.json apps/portal/package.json
COPY apps/player/package.json apps/player/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/types/package.json packages/types/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm --filter @spectado/types build
# `prisma generate` validates that env("DATABASE_URL") resolves to SOMETHING
# at generate time, even though it never connects — this placeholder is
# overridden by the real DATABASE_URL docker-compose injects at container
# runtime, and only needs to exist for this build step to succeed.
RUN DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder" pnpm --filter @spectado/db build
RUN pnpm --filter @spectado/api build
RUN pnpm deploy --filter=@spectado/api --prod /prod/api

FROM node:20-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /prod/api ./
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
