# syntax=docker/dockerfile:1.7
FROM node:20-bookworm-slim AS base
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
RUN pnpm --filter @spectado/player build

FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /workspace/apps/player/.next/standalone ./
COPY --from=build /workspace/apps/player/.next/static ./apps/player/.next/static
COPY --from=build /workspace/apps/player/public ./apps/player/public
USER node
EXPOSE 3000
CMD ["node", "apps/player/server.js"]
