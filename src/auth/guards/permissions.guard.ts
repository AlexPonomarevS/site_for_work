import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Access } from '../access.decorator';
import { AuthorizationService } from '../authorization.service';
import type { AuthenticatedUser } from '../session';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authorization: AuthorizationService,
  ) {}
  canActivate(context: ExecutionContext) {
    const mode = this.reflector.get(Access, context.getHandler());
    if (mode?.kind === 'public' || mode?.kind === 'authenticated') return true;
    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    return (
      mode?.kind === 'permission' &&
      !!user &&
      this.authorization.hasPermission(user, mode.action)
    );
  }
}
