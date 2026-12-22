import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  AdminAction,
  Prisma,
  PrismaClient,
  Role,
  UserTokenPurpose,
} from '@prisma/client';
import { randomBytes, createHash } from 'node:crypto';

import { EmailService } from '../email/email.service';
import { privileged } from '../user/user-policy.service';

type Tx = Prisma.TransactionClient;
type Target = { id: number; email: string; roles: Role[] };
export type Letter = {
  to: string;
  purpose: UserTokenPurpose | 'EMAIL_CHANGED';
  token?: string;
  targetUserId: number;
  restricted: boolean;
};
export function event(user: Target, action: AdminAction, actorId?: number) {
  return {
    actorId,
    targetUserId: user.id,
    restricted: privileged(user.roles),
    action,
  };
}
export async function deliver(
  db: PrismaClient,
  mailer: EmailService,
  letter: Letter,
) {
  try {
    await mailer.sendAccess(letter);
    return 'SENT';
  } catch {
    const { targetUserId, restricted, purpose } = letter;
    try {
      await db.adminAuditLog.create({
        data: {
          targetUserId,
          restricted,
          action: 'EMAIL_DELIVERY_FAILED',
          after: { purpose },
        },
      });
    } catch {
      console.error('Не удалось записать ошибку доставки в журнал');
    }
    return 'FAILED';
  }
}
export const digest = (token: string) =>
  createHash('sha256').update(token).digest('hex');
export const invalid = () =>
  new BadRequestException('Ссылка недействительна или устарела');
export function available(user: {
  status: string;
  organization: { isActive: boolean } | null;
}) {
  if (user.status === 'BLOCKED' || user.organization?.isActive === false)
    throw new ConflictException('Доступ отключён');
}
export async function issue(
  tx: Tx,
  user: Target,
  purpose: UserTokenPurpose,
  action: AdminAction,
  actorId?: number,
  pendingEmail?: string,
  recovery = false,
): Promise<Letter> {
  await revokeLinks(tx, { userId: user.id, purpose });
  const token = randomBytes(32).toString('base64url');
  const createdAt = new Date();
  const expiresAt = new Date(
    createdAt.getTime() + (purpose === 'PASSWORD_RESET' ? 30 : 1440) * 60000,
  );
  await tx.userToken.create({
    data: {
      userId: user.id,
      purpose,
      createdAt,
      expiresAt,
      tokenHash: digest(token),
      pendingEmail,
      recovery,
    },
  });
  const data = event(user, action, actorId);
  await tx.adminAuditLog.create({ data });
  return {
    to: pendingEmail ?? user.email,
    purpose,
    token,
    targetUserId: user.id,
    restricted: data.restricted,
  };
}

export async function revokeLinks(tx: Tx, where: Prisma.UserTokenWhereInput) {
  await tx.userToken.updateMany({
    where: { ...where, usedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
