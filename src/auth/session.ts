import { INestApplication } from '@nestjs/common';
import { Request, RequestHandler } from 'express';
import * as session from 'express-session';
import * as passport from 'passport';
import type { UserService } from '../user/user.service';

export type AuthenticatedUser = NonNullable<
  Awaited<ReturnType<UserService['findById']>>
>;
export interface SessionPayload {
  id: number;
  sessionVersion: number;
  loginAt: number;
}

export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const SESSION_COOKIE = 'connect.sid';

export type SessionRequest = Request & {
  session: {
    passport?: { user?: SessionPayload };
    cookie: { expires: Date };
    touch(): unknown;
    destroy(callback: (error?: Error) => void): void;
  };
};

// express-session normally resets maxAge at the end of each request.
export function fixExpiry(req: SessionRequest) {
  const data = req.session.passport?.user;
  if (!data || !Number.isSafeInteger(data.loginAt)) return;
  const current = req.session;
  current.cookie.expires = new Date(data.loginAt + SESSION_TTL_MS);
  current.touch = () => current;
}

export function configureSessions(app: INestApplication) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is required');
  app.use(
    session({
      name: SESSION_COOKIE,
      secret,
      rolling: false,
      resave: false,
      saveUninitialized: false,
      cookie: {
        maxAge: SESSION_TTL_MS,
        httpOnly: true,
        sameSite: 'lax',
        secure: 'auto',
      },
    }),
  );
  const restoreExpiry: RequestHandler = (req, _res, next) => {
    fixExpiry(req as SessionRequest);
    next();
  };
  app.use(restoreExpiry);
  app.use(passport.initialize());
  app.use(passport.session());
}
