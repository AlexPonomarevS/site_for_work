import { Controller, Get, Query, Req, Header } from '@nestjs/common';
import { RequirePermission } from '../auth/access.decorator';
import type { AuthenticatedUser } from '../auth/session';
import { AuditService } from './audit.service';
import { input } from '../common/pipes/input.pipe';
import { PageDto } from '../common/dto/page.dto';

@Controller('api/admin/audit')
export class AuditController {
  constructor(private service: AuditService) {}
  @Get('')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('AUDIT_READ')
  list(
    @Req() req: { user: AuthenticatedUser },
    @Query(input(PageDto)) dto: PageDto,
  ) {
    return this.service.list(req.user, dto);
  }
}
