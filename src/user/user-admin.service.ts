import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AdminAction, Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/session';
import { AuditService, revokeLinks } from '../audit/audit.service';
import {
  AccessDto,
  CreateUserDto,
  UpdateUserDto,
  PageDto,
} from './dto/create-user.dto';
import { privileged, UserPolicyService } from './user-policy.service';

const select = {
  id: true,
  fullName: true,
  email: true,
  status: true,
  roles: true,
  organizationId: true,
  createdAt: true,
  updatedAt: true,
} as const;
const visible = (ordinary: boolean): Prisma.UserWhereInput =>
  ordinary ? { NOT: { roles: { hasSome: ['ADMIN', 'SUPER_ADMIN'] } } } : {};
type Change = UpdateUserDto | AccessDto | 'block' | 'unblock';

@Injectable()
export class UserAdminService {
  constructor(
    private audit: AuditService,
    private policy: UserPolicyService,
  ) {}
  list(actor: AuthenticatedUser, page: PageDto) {
    return this.audit.run(actor, 'USER_MANAGE', (tx, ordinary) =>
      tx.user.findMany({
        ...page,
        where: visible(ordinary),
        select,
        orderBy: { id: 'asc' },
      }),
    );
  }
  get(actor: AuthenticatedUser, id: number) {
    return this.audit.run(actor, 'USER_MANAGE', async (tx, ordinary) => {
      const user = await tx.user.findUnique({
        where: { id, AND: visible(ordinary) },
        select,
      });
      if (!user) throw new NotFoundException();
      return user;
    });
  }
  create(actor: AuthenticatedUser, dto: CreateUserDto) {
    return this.audit.run(actor, 'USER_MANAGE', async (tx, ordinary) => {
      const access = await this.policy.assignment(tx, dto, ordinary);
      const user = await tx.user.create({
        data: { fullName: dto.fullName, email: dto.email, ...access },
        select,
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: actor.id,
          targetUserId: user.id,
          action: 'USER_CREATED',
          restricted: privileged(user.roles),
          after: { ...access, status: user.status },
        },
      });
      return user;
    });
  }
  change(actor: AuthenticatedUser, id: number, change: Change) {
    const assignment = typeof change === 'object' && 'roles' in change;
    return this.audit.run(
      actor,
      assignment ? 'USER_ASSIGN_ROLES' : 'USER_MANAGE',
      async (tx, ordinary) => {
        const old = await tx.user.findUnique({
          where: { id, AND: visible(ordinary) },
          select: { ...select, passwordHash: true },
        });
        if (!old) throw new NotFoundException();
        let action: AdminAction;
        let data: Prisma.UserUncheckedUpdateInput;
        let revoke = false;
        let restricted = privileged(old.roles);
        let before: Prisma.InputJsonObject;
        let after: Prisma.InputJsonObject;
        if (typeof change === 'string') {
          const block = change === 'block';
          if ((old.status === 'BLOCKED') === block)
            throw new ConflictException('Недопустимый переход статуса');
          if (block) await this.policy.protect(tx, actor.id, old, []);
          action = block ? 'USER_BLOCKED' : 'USER_UNBLOCKED';
          const status = block
            ? 'BLOCKED'
            : old.passwordHash
              ? 'ACTIVE'
              : 'PENDING';
          data = { status };
          before = { status: old.status };
          after = { status: status };
          revoke = block;
        } else if ('roles' in change) {
          const access = await this.policy.assignment(
            tx,
            change,
            ordinary,
            old.organizationId,
          );
          await this.policy.protect(tx, actor.id, old, access.roles);
          if (
            access.organizationId === old.organizationId &&
            access.roles.join() === old.roles.join()
          )
            return this.safe(old);
          restricted ||= privileged(access.roles);
          data = access;
          action = 'USER_ACCESS_CHANGED';
          revoke = true;
          before = { roles: old.roles, organizationId: old.organizationId };
          after = access;
        } else {
          const email = change.email ?? old.email;
          const fullName = change.fullName ?? old.fullName;
          revoke = email !== old.email;
          if (revoke && old.passwordHash)
            throw new ConflictException('Требуется подтверждение нового Email');
          if (!revoke && fullName === old.fullName) return this.safe(old);
          data = { email, fullName };
          action = 'USER_UPDATED';
          before = { email: old.email, fullName: old.fullName };
          after = { email, fullName };
        }
        if (revoke) data.sessionVersion = { increment: 1 };
        const user = await tx.user.update({ where: { id }, data, select });
        if (revoke) await revokeLinks(tx, { userId: id });
        await tx.adminAuditLog.create({
          data: {
            actorId: actor.id,
            targetUserId: id,
            action,
            restricted,
            before,
            after,
          },
        });
        return user;
      },
    );
  }
  private safe({
    passwordHash,
    ...user
  }: Prisma.UserGetPayload<{
    select: typeof select & { passwordHash: true };
  }>) {
    void passwordHash;
    return user;
  }
}
