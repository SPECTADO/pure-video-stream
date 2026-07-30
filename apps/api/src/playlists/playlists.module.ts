import { Module } from "@nestjs/common";
import { EmbedModule } from "../embed/embed.module";
import { PlaylistsController } from "./playlists.controller";
import { PlaylistsService } from "./playlists.service";

@Module({
  imports: [EmbedModule],
  controllers: [PlaylistsController],
  providers: [PlaylistsService],
})
export class PlaylistsModule {}
