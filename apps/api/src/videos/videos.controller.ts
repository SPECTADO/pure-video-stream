import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import {
  CreateEmbedTokenRequestSchema,
  CreateVideoRequestSchema,
  UpdateVideoRequestSchema,
  type CreateEmbedTokenRequest,
  type CreateVideoRequest,
  type UpdateVideoRequest,
  type VideoStatus,
} from "@spectado/types";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { EmbedTokensService } from "../embed/embed-tokens.service";
import type { AccessTokenPayload } from "@spectado/types";
import { VideosService } from "./videos.service";

@Controller("videos")
export class VideosController {
  constructor(
    private readonly videosService: VideosService,
    private readonly embedTokens: EmbedTokensService,
  ) {}

  @Post()
  @Roles("EDITOR")
  create(@CurrentUser() user: AccessTokenPayload, @Body(new ZodValidationPipe(CreateVideoRequestSchema)) body: CreateVideoRequest) {
    return this.videosService.create(user, body);
  }

  @Post(":id/complete-upload")
  @Roles("EDITOR")
  completeUpload(@CurrentUser() user: AccessTokenPayload, @Param("id") id: string) {
    return this.videosService.completeUpload(user, id);
  }

  @Get()
  findAll(
    @CurrentUser() user: AccessTokenPayload,
    @Query("status") status?: VideoStatus,
    @Query("search") search?: string,
    @Query("page") page?: string,
  ) {
    return this.videosService.findAll(user, { status, search, page: page ? Number(page) : undefined });
  }

  @Get(":id")
  findOne(@CurrentUser() user: AccessTokenPayload, @Param("id") id: string) {
    return this.videosService.findOne(user, id);
  }

  @Get(":id/status")
  getStatus(@Param("id") id: string) {
    return this.videosService.getStatusResponse(id);
  }

  @Patch(":id")
  @Roles("EDITOR")
  update(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateVideoRequestSchema)) body: UpdateVideoRequest,
  ) {
    return this.videosService.update(user, id, body);
  }

  @Delete(":id")
  @Roles("ADMIN")
  remove(@Param("id") id: string) {
    return this.videosService.remove(id);
  }

  @Post(":id/retry")
  @Roles("ADMIN")
  retry(@CurrentUser() user: AccessTokenPayload, @Param("id") id: string) {
    return this.videosService.retry(user, id);
  }

  @Post(":id/embed-tokens")
  @Roles("ADMIN")
  createEmbedToken(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(CreateEmbedTokenRequestSchema)) body: CreateEmbedTokenRequest,
  ) {
    return this.embedTokens.issue({ tenantId: user.tenantId, userId: user.sub, scope: "VIDEO", videoId: id, dto: body });
  }

  @Get(":id/embed-tokens")
  @Roles("ADMIN")
  listEmbedTokens(@CurrentUser() user: AccessTokenPayload, @Param("id") id: string) {
    return this.embedTokens.list(user.tenantId, { videoId: id });
  }

  @Delete(":id/embed-tokens/:tokenId")
  @Roles("ADMIN")
  revokeEmbedToken(@CurrentUser() user: AccessTokenPayload, @Param("tokenId") tokenId: string) {
    return this.embedTokens.revoke(user.tenantId, tokenId);
  }
}
