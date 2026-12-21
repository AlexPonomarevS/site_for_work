import { Controller, Post, UseGuards, Res, Req } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Response } from 'express';
import {
  AuthenticatedUser,
  fixExpiry,
  SESSION_COOKIE,
  SessionRequest,
} from './session';

@Controller('auth')
export class AuthController {
  @UseGuards(AuthGuard('local'))
  @Post('login')
  async login(
    @Req() req: SessionRequest & { user: AuthenticatedUser },
    @Res() res: Response,
  ) {
    await new Promise<void>((resolve, reject) => {
      req.logIn(req.user, (error) => (error ? reject(error) : resolve()));
    });
    // Passport regenerates the session on login.
    fixExpiry(req);
    res.redirect('/application');
  }

  @Post('logout')
  async logout(@Req() req: SessionRequest, @Res() res: Response) {
    await new Promise<void>((resolve, reject) => {
      req.logout((error) => (error ? reject(error) : resolve()));
    });
    await new Promise<void>((resolve, reject) => {
      req.session.destroy((error) => (error ? reject(error) : resolve()));
    });
    res.clearCookie(SESSION_COOKIE, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure,
    });
    res.redirect('/authorization');
  }
}
