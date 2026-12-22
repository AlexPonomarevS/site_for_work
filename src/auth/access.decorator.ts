import { Reflector } from '@nestjs/core';
import type { Permission } from './authorization.service';

type Mode =
  | { kind: 'public' | 'authenticated' }
  | { kind: 'permission'; action: Permission };
export const Access = Reflector.createDecorator<Mode>();
export const Public = () => Access({ kind: 'public' });
export const Authenticated = () => Access({ kind: 'authenticated' });
export const RequirePermission = (action: Permission) =>
  Access({ kind: 'permission', action });
