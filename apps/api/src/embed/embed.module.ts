import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { EmbedAuthService } from "./embed-auth.service";
import { EmbedTokensService } from "./embed-tokens.service";
import { EmbedController } from "./embed.controller";
import { InternalController } from "./internal.controller";

@Module({
  imports: [AuthModule], // reuse its JwtService — embed tokens sign/verify with an explicit secret override per call
  controllers: [EmbedController, InternalController],
  providers: [EmbedAuthService, EmbedTokensService],
  exports: [EmbedTokensService],
})
export class EmbedModule {}
