import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ClsModule } from "nestjs-cls";
import { EnvModule } from "./common/config/env.module";
import { PrismaModule } from "./common/prisma/prisma.module";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { StorageModule } from "./storage/storage.module";
import { QueueModule } from "./queue/queue.module";
import { AuthModule } from "./auth/auth.module";
import { VideosModule } from "./videos/videos.module";
import { PlaylistsModule } from "./playlists/playlists.module";
import { EmbedModule } from "./embed/embed.module";
import { PlatformModule } from "./platform/platform.module";

@Module({
  imports: [
    ClsModule.forRoot({ global: true, middleware: { mount: true } }),
    EnvModule,
    PrismaModule,
    StorageModule,
    QueueModule,
    AuthModule,
    VideosModule,
    PlaylistsModule,
    EmbedModule,
    PlatformModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
