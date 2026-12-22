import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Authenticated, Public, RequirePermission } from '../access.decorator';
import { AuthorizationService } from '../authorization.service';
import { AuthenticationGuard } from './authenticated.guard';
import { PermissionsGuard } from './permissions.guard';

class Routes {
  @Public() open() {}
  @Authenticated() profile() {}
  @RequirePermission('APPLICATION_CREATE') create() {}
  unmarked() {}
}
const reflector = new Reflector();
const authentication = new AuthenticationGuard(reflector);
const permissions = new PermissionsGuard(reflector, new AuthorizationService());
function access(route: keyof Routes, role?: string) {
  const req = {
    isAuthenticated: () => !!role,
    user: role && { roles: [role], id: 15, organizationId: 7 },
  };
  const ctx = new ExecutionContextHost([req], Routes, Routes.prototype[route]);
  return authentication.canActivate(ctx) && permissions.canActivate(ctx);
}
it('allows public routes with or without a session', () => {
  expect(access('open')).toBe(true);
  expect(access('open', 'ADMIN')).toBe(true);
});
it('requires a session before checking permissions', () => {
  expect(() => access('profile')).toThrow(UnauthorizedException);
  expect(() => access('create')).toThrow(UnauthorizedException);
  expect(access('profile', 'ADMIN')).toBe(true);
});
it('checks the requested operation and denies missing metadata', () => {
  expect(access('create', 'CLIENT')).toBe(true);
  expect(access('create', 'MANAGER')).toBe(false);
  expect(access('unmarked', 'SUPER_ADMIN')).toBe(false);
});
