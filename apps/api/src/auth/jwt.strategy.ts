import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { ClsService } from "nestjs-cls";
import type { AccessTokenPayload } from "@spectado/types";
import { EnvService } from "../common/config/env.service";
import { CLS_KEY_ROLE, CLS_KEY_TENANT_ID, CLS_KEY_USER_ID } from "../common/request-context";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    env: EnvService,
    private readonly cls: ClsService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: env.jwtSecret,
    });
  }

  // Runs inside the CLS context already established by ClsMiddleware, so
  // values set here are visible to PrismaService's tenant-isolation
  // extension for the rest of the request.
  async validate(payload: AccessTokenPayload): Promise<AccessTokenPayload> {
    this.cls.set(CLS_KEY_TENANT_ID, payload.tenantId);
    this.cls.set(CLS_KEY_USER_ID, payload.sub);
    this.cls.set(CLS_KEY_ROLE, payload.role);
    return payload;
  }
}
