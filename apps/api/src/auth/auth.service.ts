import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import bcrypt from "bcryptjs";
import type { AccessTokenPayload, LoginRequest, LoginResponse } from "@spectado/types";
import { PrismaService } from "../common/prisma/prisma.service";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login({ email, password }: LoginRequest): Promise<LoginResponse> {
    // Unscoped lookup by design: at login time no tenant is known yet — the
    // matched user row is what tells us the tenant, not the other way round.
    const user = await this.prisma.raw.user.findUnique({ where: { email } });
    if (!user) {
      throw new UnauthorizedException("Invalid credentials");
    }

    const passwordOk = await bcrypt.compare(password, user.passwordHash);
    if (!passwordOk) {
      throw new UnauthorizedException("Invalid credentials");
    }

    const tenant = await this.prisma.raw.tenant.findUnique({ where: { id: user.tenantId } });
    if (!tenant || tenant.status !== "ACTIVE") {
      throw new UnauthorizedException("Tenant is suspended");
    }

    const payload: AccessTokenPayload = { sub: user.id, tenantId: user.tenantId, role: user.role };
    const accessToken = this.jwt.sign(payload, { expiresIn: "8h" });

    return {
      accessToken,
      user: { id: user.id, email: user.email, role: user.role, tenantId: user.tenantId },
    };
  }
}
