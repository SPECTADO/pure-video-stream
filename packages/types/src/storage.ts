/** MinIO object-key layout. Bucket name IS the Caddy path prefix for the hls
 * bucket (`/hls/*` maps 1:1 onto the bucket, no rewrite needed) — see
 * infra/caddy/Caddyfile.dev. Keep these helpers as the single source of truth
 * for key shapes; api and worker both import them. */

export function sourceObjectKey(tenantId: string, videoId: string, ext: string): string {
  return `${tenantId}/${videoId}/source.${ext}`;
}

export function hlsPrefix(tenantId: string, videoId: string): string {
  return `${tenantId}/${videoId}/`;
}

export function masterPlaylistKey(tenantId: string, videoId: string): string {
  return `${tenantId}/${videoId}/master.m3u8`;
}

export function renditionDir(tenantId: string, videoId: string, rendition: string): string {
  return `${tenantId}/${videoId}/${rendition}/`;
}

export function renditionPlaylistKey(tenantId: string, videoId: string, rendition: string): string {
  return `${tenantId}/${videoId}/${rendition}/playlist.m3u8`;
}

export function thumbnailKey(tenantId: string, videoId: string): string {
  return `${tenantId}/${videoId}/thumbnail.jpg`;
}
