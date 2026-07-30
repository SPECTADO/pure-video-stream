#!/bin/sh
set -e

mc alias set local http://minio:9000 "${MINIO_ROOT_USER}" "${MINIO_ROOT_PASSWORD}"

until mc ready local; do
  echo "waiting for minio..."
  sleep 2
done

mc mb --ignore-existing "local/${MINIO_UPLOADS_BUCKET}"
mc mb --ignore-existing "local/${MINIO_HLS_BUCKET}"

# uploads: fully private. Presigned PUT URLs are signed with the account's
# own credentials, so browser uploads work regardless of anonymous policy —
# never make this bucket public.
mc anonymous set none "local/${MINIO_UPLOADS_BUCKET}"

# hls: anonymous READ. Caddy's reverse_proxy to MinIO is an unsigned
# passthrough (no SigV4 signing), so MinIO must allow anonymous GET here.
# The real access control is forward_auth in front of Caddy's /hls/* route
# plus minio:9000 never being published to the host — see Caddyfile.
mc anonymous set download "local/${MINIO_HLS_BUCKET}"

echo "minio init complete"
