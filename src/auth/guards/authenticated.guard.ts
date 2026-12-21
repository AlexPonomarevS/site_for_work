import {
  ArgumentsHost,
  CanActivate,
  Catch,
  ExceptionFilter,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Injectable()
export class AuthenticatedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.isAuthenticated()) throw new UnauthorizedException();
    return true;
  }
}

@Catch(UnauthorizedException)
export class LoginRedirectFilter implements ExceptionFilter {
  catch(_error: UnauthorizedException, host: ArgumentsHost) {
    host.switchToHttp().getResponse<Response>().redirect('/authorization');
  }
}
