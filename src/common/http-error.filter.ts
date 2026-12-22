import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  HttpException,
  InternalServerErrorException,
  Logger,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request, Response, NextFunction } from 'express';

// Express must see all four arguments to register error middleware.
export function jsonError(
  error: unknown,
  _req: Request,
  _res: Response,
  next: NextFunction,
) {
  if (error instanceof SyntaxError)
    return next(new BadRequestException('Invalid JSON'));
  if (error && typeof error === 'object' && 'status' in error) {
    if (error.status === 413)
      return next(new PayloadTooLargeException('request entity too large'));
    if (error.status === 415) return next(new UnsupportedMediaTypeException());
  }
  next(error);
}
@Catch()
export class HttpErrorFilter extends BaseExceptionFilter {
  private readonly log = new Logger(HttpErrorFilter.name);
  catch(error: unknown, host: ArgumentsHost) {
    if (error instanceof HttpException && error.getStatus() < 500)
      return super.catch(error, host);
    const req = host.switchToHttp().getRequest<Request>();
    const match: unknown = req.route;
    const route =
      match && typeof match === 'object' && 'path' in match
        ? match.path
        : undefined;
    const status = error instanceof HttpException ? error.getStatus() : 500;
    this.log.error({
      method: req.method,
      route: typeof route === 'string' ? route : undefined,
      status,
    });
    super.catch(
      status === 500
        ? new InternalServerErrorException()
        : new HttpException('Internal server error', status),
      host,
    );
  }
}
