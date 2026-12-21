import { Injectable } from '@nestjs/common';
import { PassportSerializer } from '@nestjs/passport';
import { UserService } from '../user/user.service';
import { AuthenticatedUser, SessionPayload, SESSION_TTL_MS } from './session';

@Injectable()
export class SessionSerializer extends PassportSerializer {
  constructor(private readonly usersService: UserService) {
    super();
  }

  serializeUser(
    user: AuthenticatedUser,
    done: (error: null, data: SessionPayload) => void,
  ) {
    const { id, sessionVersion } = user;
    done(null, { id, sessionVersion, loginAt: Date.now() });
  }

  async deserializeUser(
    data: SessionPayload,
    done: (error: unknown, user?: AuthenticatedUser | false) => void,
  ) {
    const now = Date.now();
    if (
      !data ||
      !Number.isSafeInteger(data.id) ||
      !Number.isSafeInteger(data.sessionVersion) ||
      !Number.isSafeInteger(data.loginAt) ||
      data.loginAt > now ||
      now - data.loginAt >= SESSION_TTL_MS
    ) {
      return done(null, false);
    }
    try {
      const user = await this.usersService.findById(data.id);
      done(null, user?.sessionVersion === data.sessionVersion ? user : false);
    } catch (error) {
      done(error);
    }
  }
}
