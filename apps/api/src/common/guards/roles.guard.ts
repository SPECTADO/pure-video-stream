import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { roleAtLeast, type UserRole } from "@spectado/types";
import { ROLES_KEY } from "../decorators/roles.decorator";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) {
      return true;
    }
    const req = context.switchToHttp().getRequest();
    const user = req.user as { role: UserRole } | undefined;
    if (!user || !roleAtLeast(user.role, required)) {
      throw new ForbiddenException(`Requires role ${required} or higher`);
    }
    return true;
  }
}
