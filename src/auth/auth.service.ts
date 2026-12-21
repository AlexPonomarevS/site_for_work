import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserService } from '../user/user.service';

@Injectable()
export class AuthService {
  constructor(private readonly usersService: UserService) {}

  async validateUser(email: string, password: string) {
    if (typeof email !== 'string' || typeof password !== 'string') return null;
    const user = await this.usersService.findForLogin(email);
    if (!user?.passwordHash) return null;

    const { passwordHash, ...profile } = user;
    return (await bcrypt.compare(password, passwordHash)) ? profile : null;
  }
}
