import { parseId } from '../common/pipes/id.pipe';
import { PrismaClient } from '@prisma/client';
import { createInterface } from 'node:readline/promises';
import { isEmail } from 'class-validator';
import { serial } from '../prisma/serial';
import {
  revokeLinks,
  available,
  issue,
  deliver,
  event,
} from '../auth/user-token.service';
import { checkEmail } from '../auth/account-access.service';
import { EmailService } from '../email/email.service';

export async function recover(
  db: PrismaClient,
  id: number,
  mail: EmailService,
  newEmail?: string,
) {
  const email = newEmail?.trim().toLowerCase();
  if (newEmail !== undefined && (!email || !isEmail(email)))
    throw Error('Email');
  const letter = await serial(db, async (tx) => {
    const user = await tx.user.findUniqueOrThrow({
      where: { id, roles: { has: 'SUPER_ADMIN' } },
      include: { organization: true },
    });
    available(user);
    await tx.adminAuditLog.create({
      data: event(user, 'ADMIN_RECOVERY_REQUESTED'),
    });
    if (email) {
      await checkEmail(tx, email);
      await revokeLinks(tx, { userId: id });
      const updated = await tx.user.update({
        where: { id },
        data: {
          sessionVersion: { increment: 1 },
          email: user.status === 'PENDING' ? email : undefined,
        },
      });
      if (user.status === 'ACTIVE')
        return issue(
          tx,
          user,
          'EMAIL_CHANGE',
          'EMAIL_CHANGE_REQUESTED',
          undefined,
          email,
          true,
        );
      await tx.adminAuditLog.create({
        data: {
          ...event(user, 'USER_UPDATED'),
          before: { email: user.email },
          after: { email },
        },
      });
      return issue(tx, updated, 'ACTIVATION', 'INVITATION_RESENT');
    }
    return user.status === 'PENDING'
      ? issue(tx, user, 'ACTIVATION', 'INVITATION_RESENT')
      : issue(tx, user, 'PASSWORD_RESET', 'PASSWORD_RESET_REQUESTED');
  });
  return deliver(db, mail, letter);
}
async function main() {
  const db = new PrismaClient();
  const reader = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const id = parseId(await reader.question('ID SUPER_ADMIN: '));
    if (id === undefined) throw Error('ID');
    const email = (
      await reader.question(
        'Новый Email при утрате доступа к почте или Enter: ',
      )
    ).trim();
    if (
      (await reader.question(
        'Личность владельца проверена. Подтвердите восстановление для ID ' +
          id +
          ' вводом ДА: ',
      )) !== 'ДА'
    )
      return;
    console.log(await recover(db, id, new EmailService(), email || undefined));
  } finally {
    reader.close();
    await db.$disconnect();
  }
}
if (require.main === module)
  void main().catch(() => {
    console.error('Восстановление не выполнено. Проверьте ID, статус и Email.');
    process.exitCode = 1;
  });
