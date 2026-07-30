import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { EnvService } from "./common/config/env.service";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const env = app.get(EnvService);

  // Auth is Bearer-token based (no cookies), so reflecting the request
  // origin carries no CSRF risk and keeps every *.localhost dev subdomain
  // (and the embed-facing routes, which must accept arbitrary third-party
  // origins by design) working without a maintained allowlist.
  app.enableCors({ origin: true });

  await app.listen(env.port, "0.0.0.0");
  // eslint-disable-next-line no-console
  console.log(`api listening on :${env.port}`);
}

bootstrap();
