import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { revokeLinks } from '../auth/user-token.service';
import type { AuthenticatedUser } from '../auth/session';
import { OrganizationDto } from '../organization/organization.dto';
import { PageDto } from '../common/dto/page.dto';

@Injectable()
export class OrganizationService {
  constructor(private audit: AuditService) {}
  list(actor: AuthenticatedUser, page: PageDto) {
    return this.audit.run(actor, 'ORGANIZATION_MANAGE', (tx) =>
      tx.organization.findMany({ ...page, orderBy: { id: 'asc' } }),
    );
  }
  get(actor: AuthenticatedUser, id: number) {
    return this.audit.run(actor, 'ORGANIZATION_MANAGE', async (tx) => {
      const org = await tx.organization.findUnique({ where: { id } });
      if (!org) throw new NotFoundException();
      return org;
    });
  }
  create(actor: AuthenticatedUser, dto: OrganizationDto) {
    return this.audit.run(actor, 'ORGANIZATION_MANAGE', async (tx) => {
      const org = await tx.organization.create({ data: { name: dto.name } });
      await tx.adminAuditLog.create({
        data: {
          actorId: actor.id,
          targetOrganizationId: org.id,
          action: 'ORGANIZATION_CREATED',
          restricted: false,
          after: { name: org.name },
        },
      });
      return org;
    });
  }
  change(
    actor: AuthenticatedUser,
    id: number,
    change: OrganizationDto | boolean,
  ) {
    return this.audit.run(actor, 'ORGANIZATION_MANAGE', async (tx) => {
      const old = await tx.organization.findUnique({ where: { id } });
      if (!old) throw new NotFoundException();
      if (typeof change === 'boolean' && old.isActive === change)
        throw new ConflictException('Организация уже в этом состоянии');
      if (typeof change === 'object' && old.name === change.name) return old;
      const data =
        typeof change === 'boolean'
          ? { isActive: change }
          : { name: change.name };
      const org = await tx.organization.update({ where: { id }, data });
      if (change === false) {
        await tx.user.updateMany({
          where: { organizationId: id },
          data: { sessionVersion: { increment: 1 } },
        });
        await revokeLinks(tx, { user: { organizationId: id } });
      }
      await tx.adminAuditLog.create({
        data: {
          actorId: actor.id,
          targetOrganizationId: id,
          restricted: false,
          action:
            typeof change === 'object'
              ? 'ORGANIZATION_UPDATED'
              : change
                ? 'ORGANIZATION_ACTIVATED'
                : 'ORGANIZATION_DEACTIVATED',
          before: { name: old.name, isActive: old.isActive },
          after: { name: org.name, isActive: org.isActive },
        },
      });
      return org;
    });
  }
}
