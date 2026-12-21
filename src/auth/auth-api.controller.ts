import {
  Controller,
  Get,
  Header,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import type { AuthenticatedUser } from './session';

type CurrentUserResponse = Pick<
  AuthenticatedUser,
  'id' | 'fullName' | 'email' | 'roles' | 'organizationId'
>;

@Controller('api/auth')
export class AuthApiController {
  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@Req() req: Request & { user?: AuthenticatedUser }): CurrentUserResponse {
    if (!req.user) throw new UnauthorizedException();
    const { id, fullName, email, roles, organizationId } = req.user;
    return { id, fullName, email, roles, organizationId };
  }
}
