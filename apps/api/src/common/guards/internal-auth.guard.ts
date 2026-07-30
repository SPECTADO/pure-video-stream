import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { EnvService } from "../config/env.service";

/** Guards /internal/* (Caddy's forward_auth target). These routes are
 * technically reachable directly from the public internet since Nest has no
 * concept of "Caddy subrequest only" — this shared-secret header (injected
 * by Caddy's forward_auth via header_up) is what makes a direct hit fail. */
@Injectable()
export class InternalAuthGuard implements CanActivate {
  constructor(private readonly env: EnvService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header = req.headers["x-internal-auth"];
    if (header !== this.env.internalForwardAuthSecret) {
      throw new UnauthorizedException("Invalid internal auth secret");
    }
    return true;
  }
}
