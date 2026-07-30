import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC_KEY = "isPublic";

/** Bypasses JwtAuthGuard. Use for login, and for the embed-facing/internal
 * routes that have their own, different auth mechanism (embed token /
 * shared-secret header) instead of a user JWT. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
