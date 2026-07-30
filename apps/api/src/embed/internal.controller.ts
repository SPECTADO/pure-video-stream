import { Controller, Get, Headers, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { Public } from "../common/decorators/public.decorator";
import { InternalAuthGuard } from "../common/guards/internal-auth.guard";
import { EmbedAuthService } from "./embed-auth.service";

/** Caddy's forward_auth target for /hls/* segment requests (see
 * infra/caddy/Caddyfile.dev). Reachable directly from the internet in
 * principle — InternalAuthGuard's shared-secret header check is what makes a
 * direct hit (bypassing Caddy) fail even though the route is technically
 * routable. Kept a stateless JWT + single-row DB check (no Redis cache) since
 * this is the hot path for every segment request; see EmbedAuthService. */
@Controller("internal")
export class InternalController {
  constructor(private readonly embedAuth: EmbedAuthService) {}

  @Public()
  @UseGuards(InternalAuthGuard)
  @Get("authorize-hls")
  async authorizeHls(@Headers("x-forwarded-uri") forwardedUri: string, @Headers("origin") origin: string | undefined, @Res() res: Response) {
    const parsed = forwardedUri ? this.embedAuth.parseHlsPath(forwardedUri) : null;
    if (!parsed) {
      res.status(403).send();
      return;
    }

    const auth = await this.embedAuth.validateForVideo(parsed.token, parsed.videoId, origin);
    if (!auth || auth.tenantId !== parsed.tenantId) {
      res.status(403).send();
      return;
    }

    res.status(200).send();
  }
}
