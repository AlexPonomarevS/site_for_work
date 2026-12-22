import {
  Controller,
  Get,
  Query,
  Req,
  Header,
  Body,
  Param,
  Patch,
  Post,
  HttpCode,
} from '@nestjs/common';
import { RequirePermission } from '../auth/access.decorator';
import type { AuthenticatedUser } from '../auth/session';
import { UserAdminService } from './user-admin.service';
import {
  input,
  PageDto,
  CreateUserDto,
  UpdateUserDto,
  AccessDto,
  EmptyDto,
  idPipe,
} from '../user/dto/create-user.dto';

@Controller('api/admin/users')
export class UserController {
  constructor(private service: UserAdminService) {}
  @Get('')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_MANAGE')
  list(
    @Req() req: { user: AuthenticatedUser },
    @Query(input(PageDto)) dto: PageDto,
  ) {
    return this.service.list(req.user, dto);
  }
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_MANAGE')
  get(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
  ) {
    return this.service.get(req.user, id);
  }
  @Post('')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_MANAGE')
  create(
    @Req() req: { user: AuthenticatedUser },
    @Body(input(CreateUserDto)) dto: CreateUserDto,
  ) {
    return this.service.create(req.user, dto);
  }
  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_MANAGE')
  update(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(UpdateUserDto)) dto: UpdateUserDto,
  ) {
    return this.service.change(req.user, id, dto);
  }
  @Patch(':id/access')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_ASSIGN_ROLES')
  access(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(AccessDto)) dto: AccessDto,
  ) {
    return this.service.change(req.user, id, dto);
  }
  @Post(':id/block')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_MANAGE')
  @HttpCode(200)
  block(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(EmptyDto)) _body: EmptyDto,
  ) {
    void _body;
    return this.service.change(req.user, id, 'block');
  }
  @Post(':id/unblock')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('USER_MANAGE')
  @HttpCode(200)
  unblock(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(EmptyDto)) _body: EmptyDto,
  ) {
    void _body;
    return this.service.change(req.user, id, 'unblock');
  }
}
