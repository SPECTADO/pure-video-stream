import { Injectable } from "@nestjs/common";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

@Injectable()
export class EnvService {
  readonly databaseUrl = required("DATABASE_URL");
  readonly redisUrl = required("REDIS_URL");

  readonly s3Endpoint = process.env.S3_ENDPOINT ?? "http://minio:9000";
  readonly s3AccessKey = required("S3_ACCESS_KEY");
  readonly s3SecretKey = required("S3_SECRET_KEY");
  readonly s3UploadsBucket = process.env.S3_UPLOADS_BUCKET ?? "uploads";
  readonly s3HlsBucket = process.env.S3_HLS_BUCKET ?? "hls";

  readonly jwtSecret = required("JWT_SECRET");
  readonly embedTokenSecret = required("EMBED_TOKEN_SECRET");
  readonly internalForwardAuthSecret = required("INTERNAL_FORWARD_AUTH_SECRET");
  readonly platformAdminApiKey = required("PLATFORM_ADMIN_API_KEY");

  readonly publicApiUrl = process.env.PUBLIC_API_URL ?? "http://api.localhost";
  readonly publicCdnUrl = process.env.PUBLIC_CDN_URL ?? "http://cdn.localhost";
  readonly publicUploadsUrl = process.env.PUBLIC_UPLOADS_URL ?? "http://uploads.localhost";
  readonly publicPlayerUrl = process.env.PUBLIC_PLAYER_URL ?? "http://player.localhost";

  readonly port = Number(process.env.PORT ?? 3000);
}
