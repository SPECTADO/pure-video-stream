import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { CreateTenantRequestSchema, type CreateTenantRequest } from "@spectado/types";
import { Public } from "../common/decorators/public.decorator";
import { PlatformAdminGuard } from "../common/guards/platform-admin.guard";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { PlatformService } from "./platform.service";

/** Not part of the JwtAuthGuard/tenant-user auth system at all — gated by a
 * single static bearer key (PLATFORM_ADMIN_API_KEY). See plan's scope cuts:
 * tenant provisioning is a rare ops action for v1, not a full second
 * authenticated app. */
@Controller("platform")
@Public()
@UseGuards(PlatformAdminGuard)
export class PlatformController {
  constructor(private readonly platformService: PlatformService) {}

  @Post("tenants")
  createTenant(@Body(new ZodValidationPipe(CreateTenantRequestSchema)) body: CreateTenantRequest) {
    return this.platformService.createTenant(body);
  }

  @Get("tenants")
  listTenants() {
    return this.platformService.listTenants();
  }
}
