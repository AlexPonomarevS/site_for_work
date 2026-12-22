import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  AuthorizationService,
  Permission,
} from '../auth/authorization.service';
import type { AuthenticatedUser } from '../auth/session';
import { PrismaService } from '../prisma/prisma.service';
import { PageDto } from '../common/dto/page.dto';

import { serial } from '../prisma/serial';
type Tx = Prisma.TransactionClient;
@Injectable()
export class AuditService {
  constructor(
    private prisma: PrismaService,
    private authorization: AuthorizationService,
  ) {}
  run<T>(
    actor: AuthenticatedUser,
    permission: Permission,
    work: (tx: Tx, ordinary: boolean) => Promise<T>,
  ) {
    return serial(this.prisma.getPrismaClient(), async (tx) => {
      const current = await tx.user.findUnique({
        where: {
          id: actor.id,
          status: 'ACTIVE',
          sessionVersion: actor.sessionVersion,
        },
        select: { id: true, roles: true, organizationId: true },
      });
      if (!current) throw new UnauthorizedException();
      const scope = this.authorization.getAccessScope(current, permission).kind;
      if (scope !== 'ALL' && scope !== 'ORDINARY')
        throw new ForbiddenException();
      return work(tx, scope === 'ORDINARY');
    });
  }
  list(actor: AuthenticatedUser, page: PageDto) {
    return this.run(actor, 'AUDIT_READ', (tx, ordinary) =>
      tx.adminAuditLog.findMany({
        ...page,
        where: ordinary ? { restricted: false } : {},
        orderBy: { id: 'desc' },
        select: {
          id: true,
          action: true,
          actorId: !ordinary,
          targetUserId: true,
          targetOrganizationId: true,
          before: true,
          after: true,
          createdAt: true,
        },
      }),
    );
  }
}
