import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AccessDto } from './dto/create-user.dto';

export const privileged = (roles: Role[]) =>
  roles.includes('ADMIN') || roles.includes('SUPER_ADMIN');
export function normalizeAccess(dto: AccessDto) {
  const roles = Object.values(Role).filter((role) => dto.roles.includes(role));
  const organizationId = dto.organizationId ?? null;
  if (
    !roles.length ||
    roles.length !== dto.roles.length ||
    ((privileged(roles) || roles.includes('CLIENT')) && roles.length !== 1) ||
    roles.includes('CLIENT') !== (organizationId !== null)
  )
    throw new BadRequestException('Недопустимые роли или организация');
  return { roles, organizationId };
}
@Injectable()
export class UserPolicyService {
  async assignment(
    tx: Prisma.TransactionClient,
    dto: AccessDto,
    ordinary: boolean,
    previous?: number | null,
  ) {
    const access = normalizeAccess(dto);
    if (ordinary && privileged(access.roles)) throw new ForbiddenException();
    if (access.organizationId !== null && access.organizationId !== previous) {
      const org = await tx.organization.findUnique({
        where: { id: access.organizationId },
      });
      if (!org) throw new NotFoundException();
      if (!org.isActive) throw new ConflictException('Организация отключена');
    }
    return access;
  }
  async protect(
    tx: Prisma.TransactionClient,
    actorId: number,
    target: { id: number; roles: Role[]; status: string },
    next: Role[],
  ) {
    if (!privileged(target.roles) || next.includes(target.roles[0])) return;
    if (actorId === target.id)
      throw new ForbiddenException(
        'Нельзя отключить свой административный доступ',
      );
    if (
      target.status === 'ACTIVE' &&
      !(await tx.user.findFirst({
        where: {
          id: { not: target.id },
          status: 'ACTIVE',
          roles: { has: target.roles[0] },
        },
        select: { id: true },
      }))
    )
      throw new ConflictException('Последний активный администратор этой роли');
  }
}
