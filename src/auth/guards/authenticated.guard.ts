import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Access } from '../access.decorator';

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext) {
    if (this.reflector.get(Access, context.getHandler())?.kind === 'public')
      return true;
    const req = context.switchToHttp().getRequest<Request>();
    if (!req.isAuthenticated() || !req.user) throw new UnauthorizedException();
    return true;
  }
}
