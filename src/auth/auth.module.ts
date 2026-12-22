import { APP_GUARD } from '@nestjs/core';
import { AuthorizationModule } from './authorization.module';
import { AuthenticationGuard } from './guards/authenticated.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { AuthApiController } from './auth-api.controller';
import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { LocalStrategy } from './local.strategy';
import { SessionSerializer } from './session.serializer';
import { AuthController } from './auth.controller';
import { UserModule } from '../user/user.module';

@Module({
  // Здесь включаем поддержку сессий через Passport
  imports: [
    UserModule,
    AuthorizationModule,
    PassportModule.register({ session: true }),
  ],
  providers: [
    AuthService,
    LocalStrategy,
    SessionSerializer,
    { provide: APP_GUARD, useClass: AuthenticationGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
  controllers: [AuthController, AuthApiController],
  exports: [AuthService, AuthorizationModule],
})
export class AuthModule {}
