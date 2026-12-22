import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  AuthorizationService,
  Permission,
} from '../auth/authorization.service';
import type { AuthenticatedUser } from '../auth/session';
import { PrismaService } from '../prisma/prisma.service';
import { PageDto } from '../user/dto/create-user.dto';

type Tx = Prisma.TransactionClient;
export async function serial<T>(
  db: PrismaClient,
  work: (tx: Tx) => Promise<T>,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(work, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException(
            String(error.meta?.target).includes('email')
              ? 'Email уже занят'
              : 'Конфликт уникальности. Повторите запрос',
          );
        if (error.code === 'P2034') {
          if (attempt < 3) continue;
          throw new ConflictException(
            'Конкурентное изменение. Повторите запрос',
          );
        }
      }
      throw error;
    }
  }
}
export async function revokeLinks(tx: Tx, where: Prisma.UserTokenWhereInput) {
  await tx.userToken.updateMany({
    where: { ...where, usedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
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
