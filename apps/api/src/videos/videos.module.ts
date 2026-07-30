import { Module } from "@nestjs/common";
import { EmbedModule } from "../embed/embed.module";
import { VideosController } from "./videos.controller";
import { VideosService } from "./videos.service";

@Module({
  imports: [EmbedModule],
  controllers: [VideosController],
  providers: [VideosService],
})
export class VideosModule {}
