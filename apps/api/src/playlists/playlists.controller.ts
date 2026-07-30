import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import {
  AddPlaylistVideoRequestSchema,
  CreateEmbedTokenRequestSchema,
  CreatePlaylistRequestSchema,
  ReorderPlaylistRequestSchema,
  type AccessTokenPayload,
  type AddPlaylistVideoRequest,
  type CreateEmbedTokenRequest,
  type CreatePlaylistRequest,
  type ReorderPlaylistRequest,
} from "@spectado/types";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { EmbedTokensService } from "../embed/embed-tokens.service";
import { PlaylistsService } from "./playlists.service";

@Controller("playlists")
export class PlaylistsController {
  constructor(
    private readonly playlistsService: PlaylistsService,
    private readonly embedTokens: EmbedTokensService,
  ) {}

  @Post()
  @Roles("EDITOR")
  create(@CurrentUser() user: AccessTokenPayload, @Body(new ZodValidationPipe(CreatePlaylistRequestSchema)) body: CreatePlaylistRequest) {
    return this.playlistsService.create(user, body);
  }

  @Get()
  findAll() {
    return this.playlistsService.findAll();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.playlistsService.findOne(id);
  }

  @Patch(":id")
  @Roles("EDITOR")
  update(@Param("id") id: string, @Body() body: { title?: string; description?: string | null }) {
    return this.playlistsService.update(id, body);
  }

  @Delete(":id")
  @Roles("ADMIN")
  remove(@Param("id") id: string) {
    return this.playlistsService.remove(id);
  }

  @Post(":id/videos")
  @Roles("EDITOR")
  addVideo(@Param("id") id: string, @Body(new ZodValidationPipe(AddPlaylistVideoRequestSchema)) body: AddPlaylistVideoRequest) {
    return this.playlistsService.addVideo(id, body);
  }

  @Patch(":id/videos/reorder")
  @Roles("EDITOR")
  reorder(@Param("id") id: string, @Body(new ZodValidationPipe(ReorderPlaylistRequestSchema)) body: ReorderPlaylistRequest) {
    return this.playlistsService.reorder(id, body);
  }

  @Delete(":id/videos/:videoId")
  @Roles("EDITOR")
  removeVideo(@Param("id") id: string, @Param("videoId") videoId: string) {
    return this.playlistsService.removeVideo(id, videoId);
  }

  @Post(":id/embed-tokens")
  @Roles("ADMIN")
  createEmbedToken(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(CreateEmbedTokenRequestSchema)) body: CreateEmbedTokenRequest,
  ) {
    return this.embedTokens.issue({ tenantId: user.tenantId, userId: user.sub, scope: "PLAYLIST", playlistId: id, dto: body });
  }

  @Get(":id/embed-tokens")
  @Roles("ADMIN")
  listEmbedTokens(@CurrentUser() user: AccessTokenPayload, @Param("id") id: string) {
    return this.embedTokens.list(user.tenantId, { playlistId: id });
  }

  @Delete(":id/embed-tokens/:tokenId")
  @Roles("ADMIN")
  revokeEmbedToken(@CurrentUser() user: AccessTokenPayload, @Param("tokenId") tokenId: string) {
    return this.embedTokens.revoke(user.tenantId, tokenId);
  }
}
