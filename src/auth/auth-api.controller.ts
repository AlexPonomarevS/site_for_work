import { Authenticated } from './access.decorator';
import { Controller, Get, Header, Req } from '@nestjs/common';
import { Request } from 'express';
import type { AuthenticatedUser } from './session';

type CurrentUserResponse = Pick<
  AuthenticatedUser,
  'id' | 'fullName' | 'email' | 'roles' | 'organizationId'
>;

@Controller('api/auth')
export class AuthApiController {
  @Authenticated()
  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@Req() req: Request & { user: AuthenticatedUser }): CurrentUserResponse {
    const { id, fullName, email, roles, organizationId } = req.user;
    return { id, fullName, email, roles, organizationId };
  }
}
