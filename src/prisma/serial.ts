import { ConflictException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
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
