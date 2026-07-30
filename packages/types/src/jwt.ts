import { EmbedScope, UserRole } from "./enums";

export interface AccessTokenPayload {
  sub: string; // userId
  tenantId: string;
  role: UserRole;
}

export interface EmbedTokenPayload {
  jti: string; // == EmbedToken.id
  tenantId: string;
  scope: EmbedScope;
  resourceId: string; // videoId or playlistId depending on scope
  allowedDomains: string[];
}
