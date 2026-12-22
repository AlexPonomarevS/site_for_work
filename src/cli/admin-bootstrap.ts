import { ConflictException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createInterface } from 'node:readline/promises';
import { serial } from '../audit/audit.service';
import { CreateUserDto, input } from '../user/dto/create-user.dto';

export async function bootstrapAdmin(
  db: PrismaClient,
  fullName: string,
  email: string,
) {
  const data = input(CreateUserDto).transform(
    { fullName, email, roles: ['SUPER_ADMIN'] },
    { type: 'body' },
  );
  return serial(db, async (tx) => {
    if (
      (await tx.user.count()) ||
      (await tx.adminAuditLog.findFirst({
        where: { action: 'SUPER_ADMIN_BOOTSTRAPPED' },
      }))
    )
      throw new ConflictException('Первичное создание недоступно');
    const user = await tx.user.create({
      data,
      select: { id: true, status: true },
    });
    await tx.adminAuditLog.create({
      data: { action: 'SUPER_ADMIN_BOOTSTRAPPED', targetUserId: user.id },
    });
    return user;
  });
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
    console.log(await bootstrapAdmin(db, name, email));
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
