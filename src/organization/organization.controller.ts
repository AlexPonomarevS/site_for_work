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
import { OrganizationService } from './organization.service';
import { input } from '../common/pipes/input.pipe';
import { PageDto } from '../common/dto/page.dto';
import { OrganizationDto } from '../organization/organization.dto';
import { EmptyDto } from '../common/dto/empty.dto';
import { idPipe } from '../common/pipes/id.pipe';

@Controller('api/admin/organizations')
export class OrganizationController {
  constructor(private service: OrganizationService) {}
  @Get('')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('ORGANIZATION_MANAGE')
  list(
    @Req() req: { user: AuthenticatedUser },
    @Query(input(PageDto)) dto: PageDto,
  ) {
    return this.service.list(req.user, dto);
  }
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('ORGANIZATION_MANAGE')
  get(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
  ) {
    return this.service.get(req.user, id);
  }
  @Post('')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('ORGANIZATION_MANAGE')
  create(
    @Req() req: { user: AuthenticatedUser },
    @Body(input(OrganizationDto)) dto: OrganizationDto,
  ) {
    return this.service.create(req.user, dto);
  }
  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('ORGANIZATION_MANAGE')
  update(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(OrganizationDto)) dto: OrganizationDto,
  ) {
    return this.service.change(req.user, id, dto);
  }
  @Post(':id/activate')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('ORGANIZATION_MANAGE')
  @HttpCode(200)
  activate(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(EmptyDto)) _body: EmptyDto,
  ) {
    void _body;
    return this.service.change(req.user, id, true);
  }
  @Post(':id/deactivate')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('ORGANIZATION_MANAGE')
  @HttpCode(200)
  deactivate(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', idPipe) id: number,
    @Body(input(EmptyDto)) _body: EmptyDto,
  ) {
    void _body;
    return this.service.change(req.user, id, false);
  }
}
