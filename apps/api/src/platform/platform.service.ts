import { ConflictException, Injectable } from "@nestjs/common";
import bcrypt from "bcryptjs";
import type { CreateTenantRequest } from "@spectado/types";
import { PrismaService } from "../common/prisma/prisma.service";

@Injectable()
export class PlatformService {
  constructor(private readonly prisma: PrismaService) {}

  async createTenant(dto: CreateTenantRequest) {
    const existing = await this.prisma.raw.tenant.findUnique({ where: { slug: dto.slug } });
    if (existing) {
      throw new ConflictException("Tenant slug already exists");
    }

    const tenant = await this.prisma.raw.tenant.create({ data: { slug: dto.slug, name: dto.name } });
    const passwordHash = await bcrypt.hash(dto.ownerPassword, 12);
    const owner = await this.prisma.raw.user.create({
      data: { tenantId: tenant.id, email: dto.ownerEmail, passwordHash, role: "OWNER" },
    });

    return { tenant, owner: { id: owner.id, email: owner.email } };
  }

  async listTenants() {
    return this.prisma.raw.tenant.findMany({ orderBy: { createdAt: "desc" } });
  }
}
