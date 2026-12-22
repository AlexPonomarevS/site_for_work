import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  ForbiddenException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch(UnauthorizedException, ForbiddenException, NotFoundException)
export class HtmlAccessFilter implements ExceptionFilter {
  catch(error: HttpException, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    if (error.getStatus() === 401) return res.redirect('/authorization');
    res
      .status(error.getStatus())
      .render(String(error.getStatus()), {
        user: http.getRequest<Request>().user,
        title: String(error.getStatus()),
      });
  }
}
