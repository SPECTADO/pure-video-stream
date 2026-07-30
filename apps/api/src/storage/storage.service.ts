import { Injectable } from "@nestjs/common";
import { Client } from "minio";
import { EnvService } from "../common/config/env.service";

function parseEndpoint(url: string): { endPoint: string; port: number; useSSL: boolean } {
  const parsed = new URL(url);
  return {
    endPoint: parsed.hostname,
    port: Number(parsed.port || (parsed.protocol === "https:" ? 443 : 80)),
    useSSL: parsed.protocol === "https:",
  };
}

const PRESIGNED_UPLOAD_EXPIRY_SECONDS = 60 * 30; // 30 minutes

@Injectable()
export class StorageService {
  /** Internal client, talks directly to minio:9000 over the docker network —
   * used for every server-side operation (stat/get/remove). */
  readonly client: Client;
  /** A presigned PUT's SigV4 signature covers the Host header, so URLs must
   * be signed for the host the BROWSER will actually send the request to
   * (uploads.localhost / uploads.<domain> via Caddy) — not the internal
   * minio:9000 hostname, which the browser can't even resolve. This second
   * client exists solely to get that host right at signing time. */
  private readonly presignClient: Client;

  constructor(private readonly env: EnvService) {
    const internal = parseEndpoint(env.s3Endpoint);
    this.client = new Client({
      ...internal,
      accessKey: env.s3AccessKey,
      secretKey: env.s3SecretKey,
      // Without an explicit region, the SDK calls getBucketRegion() (a real
      // HTTP request to the configured endpoint) before it can sign
      // anything. That's fine for the internal client (minio:9000 resolves
      // fine in-container) but fatal for presignClient below, whose
      // endpoint (uploads.localhost) only resolves via the host OS/browser's
      // loopback handling, not from inside the container. MinIO's default
      // region is us-east-1 unless configured otherwise.
      region: "us-east-1",
    });

    const external = parseEndpoint(env.publicUploadsUrl);
    this.presignClient = new Client({
      ...external,
      accessKey: env.s3AccessKey,
      secretKey: env.s3SecretKey,
      region: "us-east-1",
    });
  }

  async presignUploadUrl(objectKey: string): Promise<{ url: string; expiresAt: Date }> {
    const url = await this.presignClient.presignedPutObject(
      this.env.s3UploadsBucket,
      objectKey,
      PRESIGNED_UPLOAD_EXPIRY_SECONDS,
    );
    return { url, expiresAt: new Date(Date.now() + PRESIGNED_UPLOAD_EXPIRY_SECONDS * 1000) };
  }

  async statUpload(objectKey: string) {
    return this.client.statObject(this.env.s3UploadsBucket, objectKey);
  }

  async getHlsObjectText(objectKey: string): Promise<string> {
    const stream = await this.client.getObject(this.env.s3HlsBucket, objectKey);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks).toString("utf-8");
  }

  async removeUploadPrefix(prefix: string): Promise<void> {
    await this.removePrefix(this.env.s3UploadsBucket, prefix);
  }

  async removeHlsPrefix(prefix: string): Promise<void> {
    await this.removePrefix(this.env.s3HlsBucket, prefix);
  }

  private async removePrefix(bucket: string, prefix: string): Promise<void> {
    const names: string[] = [];
    const stream = this.client.listObjectsV2(bucket, prefix, true);
    await new Promise<void>((resolve, reject) => {
      stream.on("data", (obj) => {
        if (obj.name) names.push(obj.name);
      });
      stream.on("end", () => resolve());
      stream.on("error", reject);
    });
    if (names.length > 0) {
      await this.client.removeObjects(bucket, names);
    }
  }
}
