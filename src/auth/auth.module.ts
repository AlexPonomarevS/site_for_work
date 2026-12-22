import { APP_GUARD } from '@nestjs/core';
import { AuthorizationService } from './authorization.service';
import { AuthenticationGuard } from './guards/authenticated.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { AuthApiController } from './auth-api.controller';
import { forwardRef, Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { LocalStrategy } from './local.strategy';
import { SessionSerializer } from './session.serializer';
import { AuthController } from './auth.controller';
import { UserModule } from '../user/user.module';

@Module({
  // Здесь включаем поддержку сессий через Passport
  imports: [
    forwardRef(() => UserModule),
    PassportModule.register({ session: true }),
  ],
  providers: [
    AuthService,
    LocalStrategy,
    SessionSerializer,
    AuthorizationService,
    { provide: APP_GUARD, useClass: AuthenticationGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
  controllers: [AuthController, AuthApiController],
  exports: [AuthService, AuthorizationService],
})
export class AuthModule {}
