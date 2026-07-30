# Spectado — Private Multi-Tenant Video Platform

A self-hosted, private "YouTube clone" for organizations that need to host and share video internally or with partners, without putting content on a public platform. Tenants upload video through a management portal; a worker transcodes it into an adaptive-bitrate HLS ladder (360p/720p/1080p/4K, never upscaled past the source's native resolution); playback happens either in the portal itself or via a standalone embeddable player, gated by signed embed tokens since content is private by default.

## Architecture overview

```
                                   ┌─────────┐
                     TLS/HTTP      │  Caddy  │   shared reverse proxy for
              ┌───────────────────┤ (proxy) ├───────────────────┐
              │                   └────┬────┘                   │
              │                        │                         │
     ┌────────▼────────┐      ┌────────▼────────┐      ┌─────────▼────────┐
     │  portal (Next)   │      │   api (NestJS)  │      │  player (Next)   │
     │  management UI   │◄────►│  REST API +     │◄────►│  embeddable HLS  │
     │  upload/edit/del │      │  auth + embed   │      │  single+playlist │
     └──────────────────┘      │  token issuance │      └──────────────────┘
                                └───┬────────┬────┘
                                    │        │
                     enqueue job    │        │  QueueEvents (progress/
                                    │        │  completed/failed) →
                                    ▼        │  writes Postgres state
                             ┌─────────────┐ │
                             │    Redis    │◄┘
                             │  (BullMQ)   │
                             └──────┬──────┘
                                    │ consume
                                    ▼
                            ┌───────────────┐        ┌──────────────┐
                            │ worker (Node) │───────►│    MinIO     │
                            │ ffmpeg HLS    │  R/W   │ uploads: raw │
                            │ transcode     │        │ hls: output  │
                            └───────────────┘        └──────────────┘
                                                             ▲
                                                    ┌────────┴────────┐
                                                    │   Postgres      │
                                                    │ tenants/videos/ │
                                                    │ renditions/...  │
                                                    └─────────────────┘
```

Every service runs as its own Docker container behind a single shared Caddy instance. The worker never talks to Postgres directly — it only needs Redis (to receive jobs) and MinIO (to read source video and write HLS output). The API listens to BullMQ's job events and is the only thing that writes transcode results into Postgres, which keeps the worker's blast radius small and avoids a whole class of tenant-isolation bugs.

### Multi-tenancy

One shared Postgres database. Every tenant-scoped table (`users`, `videos`, `video_renditions`, `transcode_jobs`, `playlists`, `playlist_videos`) carries a `tenantId` column. A NestJS Prisma Client Extension automatically ANDs `tenantId` (read from the authenticated request's JWT, propagated via `nestjs-cls`) into every query against those tables, and refuses to run a tenant-scoped query at all if no tenant context is present — see `apps/api/src/common/prisma/prisma.service.ts`.

### Private video delivery

Playback is gated by a signed **embed token** (separate secret from the user-auth JWT), scoped to a single video or a whole playlist, with an optional allowed-referrer-domain list and expiry. It's split by cost:

- **Playlists** (`master.m3u8` + per-rendition `.m3u8`, small and rare) are served by a Nest route that fetches the object from MinIO and rewrites every referenced URI to carry the token forward.
- **Segments** (`.ts` files, the high-volume path) go straight from Caddy to MinIO, gated by Caddy's `forward_auth` calling the API's `/internal/authorize-hls` — a stateless JWT + single-row DB check, kept cheap since it runs on every segment request.

The `hls` MinIO bucket is anonymous-read at the object-store level (Caddy's proxy to MinIO doesn't sign requests), so the real security boundary is `forward_auth` in front of it plus MinIO never being reachable from outside the Docker network. See `infra/caddy/Caddyfile.dev` and `apps/api/src/embed/`.

### Transcoding pipeline

The worker downloads the source, runs `ffprobe` to get its native resolution (correcting for phone-camera rotation metadata), and generates only the renditions at or below that resolution — a 720p source never gets upscaled to a fake 1080p or 4K rendition. One `ffmpeg` process runs per qualifying rendition (360p/720p/1080p/2160p, each with its own bitrate ladder), producing HLS segments + a variant playlist, and a master playlist referencing only what was actually generated. See `apps/worker/src/pipeline/`.

## Repo layout

```
apps/
  api/        NestJS — REST API, auth, tenant isolation, presigned uploads, embed-token issuance/validation
  worker/     Node/TS — BullMQ consumer, ffmpeg transcode pipeline, MinIO I/O (no DB access)
  portal/     Next.js — tenant management UI (login, upload, list/edit/delete videos, playlists, embed codes)
  player/     Next.js — standalone embeddable HLS player (single-video + playlist modes)
packages/
  db/         Prisma schema + generated client (used by api only)
  types/      Shared zod DTOs/enums/constants (used by api, portal, player)
infra/
  caddy/      Caddyfile.dev (*.localhost, plain HTTP) and Caddyfile.prod (real domains, automatic HTTPS)
  minio/      mc-init.sh — creates the uploads/hls buckets and sets their access policy at startup
docker-compose.yml       prod-oriented base (all services, no dev bind mounts)
docker-compose.dev.yml   dev override: hot reload, bind mounts, exposed debug ports
```

## Running it locally

```
cp .env.example .env         # already done if you're reading this after initial setup
pnpm install

pnpm dev                     # docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

This brings up Postgres, Redis, MinIO, the one-shot bucket-init and migration/seed jobs, the API, the worker, both Next.js apps, and Caddy — all with hot reload (NestJS via its SWC watch builder, the worker via `tsx watch`, both Next.js apps via `next dev`).

Once it's up, the seed script (`packages/db`) has created one tenant and one `OWNER` user from the `SEED_*` variables in `.env`. Everything is reachable through Caddy on `*.localhost` — no `/etc/hosts` editing needed:

| URL | What |
|---|---|
| `http://portal.localhost` | Management portal |
| `http://player.localhost` | Embed player (`/embed/video/:id`, `/embed/playlist/:id`) |
| `http://api.localhost` | REST API |
| `http://cdn.localhost` | HLS segment/playlist delivery (forward_auth-gated) |
| `http://uploads.localhost` | Direct browser → MinIO presigned uploads |
| `http://minio-console.localhost` | MinIO console (dev only) |

To provision an additional tenant beyond the seeded one, `POST /platform/tenants` with an `Authorization: Bearer $PLATFORM_ADMIN_API_KEY` header (see `.env`).

## Notable v1 scope decisions

A few things were deliberately simplified for the first build — see the full rationale in the design plan, but in short:

- Tenant provisioning is a seed script + one static-key-guarded endpoint, not a full second admin app.
- Auth is a single 8h JWT (no refresh-token rotation table).
- "Edit video" covers metadata only — no source-file replace/re-upload yet.
- Uploads use a single presigned PUT (~5GB practical ceiling), not multipart — the first thing to add if source masters routinely exceed that.
- The worker runs one ffmpeg process per rendition rather than a single multi-output pass — simpler to debug, at the cost of one extra decode pass on the largest sources.
- No cron reaper: video deletion cleans up MinIO objects synchronously/best-effort at delete time instead.
