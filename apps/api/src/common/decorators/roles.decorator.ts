import { SetMetadata } from "@nestjs/common";
import type { UserRole } from "@spectado/types";

export const ROLES_KEY = "roles";

/** Minimum role required, honoring the OWNER > ADMIN > EDITOR > VIEWER
 * hierarchy (see roleAtLeast in @spectado/types) — RolesGuard checks
 * `roleAtLeast(user.role, required)`, so @Roles("ADMIN") also admits OWNER. */
export const Roles = (role: UserRole) => SetMetadata(ROLES_KEY, role);
