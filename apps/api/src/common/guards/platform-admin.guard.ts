import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { EnvService } from "../config/env.service";

/** Guards /platform/* — provisioning tenants is a rare, ops-only action for
 * v1, so it's gated by a single static bearer key rather than a full second
 * auth system (see plan's scope cuts). Not tied to CLS/tenant context at all. */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly env: EnvService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header = req.headers["authorization"];
    const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
    if (!token || token !== this.env.platformAdminApiKey) {
      throw new UnauthorizedException("Invalid platform admin key");
    }
    return true;
  }
}
