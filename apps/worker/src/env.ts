function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  redisUrl: required("REDIS_URL"),
  s3Endpoint: process.env.S3_ENDPOINT ?? "http://minio:9000",
  s3AccessKey: required("S3_ACCESS_KEY"),
  s3SecretKey: required("S3_SECRET_KEY"),
  s3UploadsBucket: process.env.S3_UPLOADS_BUCKET ?? "uploads",
  s3HlsBucket: process.env.S3_HLS_BUCKET ?? "hls",
  // libx264 already threads internally across available cores, so running
  // several concurrent 4K encodes on one container mostly causes contention/
  // OOM risk with no throughput gain — scale by adding worker replicas
  // instead of raising this.
  concurrency: Number(process.env.WORKER_CONCURRENCY ?? 1),
};
