import { EmailService } from '../email/email.service';
import { issue, deliver } from '../auth/user-token.service';
import { ConflictException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createInterface } from 'node:readline/promises';
import { serial } from '../prisma/serial';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { input } from '../common/pipes/input.pipe';

export async function bootstrapAdmin(
  db: PrismaClient,
  fullName: string,
  email: string,
  mail = new EmailService(),
) {
  const data = input(CreateUserDto).transform(
    { fullName, email, roles: ['SUPER_ADMIN'] },
    { type: 'body' },
  );
  const result = await serial(db, async (tx) => {
    if (
      (await tx.user.count()) ||
      (await tx.adminAuditLog.findFirst({
        where: { action: 'SUPER_ADMIN_BOOTSTRAPPED' },
      }))
    )
      throw new ConflictException('Первичное создание недоступно');
    const user = await tx.user.create({
      data,
      select: { id: true, status: true, email: true, roles: true },
    });
    await tx.adminAuditLog.create({
      data: { action: 'SUPER_ADMIN_BOOTSTRAPPED', targetUserId: user.id },
    });
    return {
      id: user.id,
      status: user.status,
      letter: await issue(tx, user, 'ACTIVATION', 'INVITATION_ISSUED'),
    };
  });
  return {
    id: result.id,
    status: result.status,
    delivery: await deliver(db, mail, result.letter),
  };
}
async function main() {
  const db = new PrismaClient();
  const reader = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const name = await reader.question('ФИО: ');
    const email = await reader.question('Email: ');
    const result = await bootstrapAdmin(db, name, email);
    console.log(result);
    if (result.delivery === 'FAILED')
      console.error(
        'Запись создана. Повторите отправку через npm run admin:recover',
      );
  } finally {
    reader.close();
    await db.$disconnect();
  }
}
if (require.main === module)
  void main().catch((error) => {
    console.error(
      error instanceof ConflictException
        ? error.message
        : 'Не удалось создать SUPER_ADMIN. Проверьте данные и подключение.',
    );
    process.exitCode = 1;
  });
