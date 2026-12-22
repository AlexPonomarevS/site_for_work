import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Render,
  Req,
  NotFoundException,
} from '@nestjs/common';
import { IsEmail, IsString, Length, Matches } from 'class-validator';
import { EmptyDto } from '../common/dto/empty.dto';
import { idPipe } from '../common/pipes/id.pipe';
import { input } from '../common/pipes/input.pipe';
import { Public, RequirePermission } from './access.decorator';
import type { AuthenticatedUser } from './session';
import { AccountAccessService } from './account-access.service';
class EmailDto {
  @IsEmail() email: string;
}
class TokenDto {
  @Matches(/^[A-Za-z0-9_-]{43}$/) token: string;
}
class PasswordDto {
  @Matches(/^[A-Za-z0-9_-]{43}$/) token: string;
  @IsString() @Length(12, 72) password: string;
}
@Controller()
export class AccountAccessController {
  constructor(private access: AccountAccessService) {}
  @Get('account/:action')
  @Public()
  @Render('account')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  page(@Param('action') action: string) {
    if (!['activate', 'reset-password', 'confirm-email'].includes(action))
      throw new NotFoundException();
    return {
      layout: false,
      action,
      password: action !== 'confirm-email',
      title:
        action === 'activate'
          ? 'Активация'
          : action === 'reset-password'
            ? 'Новый пароль'
            : 'Подтверждение Email',
    };
  }
  @Post('api/admin/users/:id/invitation')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_INVITE')
  invite(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(EmptyDto)) dto: EmptyDto,
  ) {
    void dto;
    return this.access.request(req.user, id, 'ACTIVATION');
  }
  @Post('api/auth/activate')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Public()
  inviteComplete(@Body(input(PasswordDto)) dto: PasswordDto) {
    return this.access.consume('ACTIVATION', dto.token, dto.password);
  }
  @Post('api/admin/users/:id/password-reset')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_RESET')
  reset(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(EmptyDto)) dto: EmptyDto,
  ) {
    void dto;
    return this.access.request(req.user, id, 'PASSWORD_RESET');
  }
  @Post('api/auth/reset-password')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Public()
  resetComplete(@Body(input(PasswordDto)) dto: PasswordDto) {
    return this.access.consume('PASSWORD_RESET', dto.token, dto.password);
  }
  @Post('api/admin/users/:id/email-change')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_MANAGE')
  changeEmail(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(EmailDto)) dto: EmailDto,
  ) {
    return this.access.request(req.user, id, 'EMAIL_CHANGE', dto.email);
  }
  @Post('api/auth/confirm-email')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Public()
  changeEmailComplete(@Body(input(TokenDto)) dto: TokenDto) {
    return this.access.consume('EMAIL_CHANGE', dto.token);
  }
}
