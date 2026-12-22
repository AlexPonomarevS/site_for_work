import { ConflictException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { serial } from './serial';
describe('serial', () => {
  const failure = (code: string) =>
    new Prisma.PrismaClientKnownRequestError('demo', {
      code,
      clientVersion: 'test',
    });
  const run = ($transaction: jest.Mock) =>
    serial({ $transaction } as unknown as PrismaClient, () =>
      Promise.resolve(true),
    );
  it.each([
    ['P2002', 1],
    ['P2034', 4],
  ] as const)('maps %s to conflict', async (code, count) => {
    const attempt = jest.fn().mockRejectedValue(failure(code));
    await expect(run(attempt)).rejects.toThrow(ConflictException);
    expect(attempt).toHaveBeenCalledTimes(count);
  });
  it('retries serialization conflicts', async () => {
    const attempt = jest
      .fn()
      .mockRejectedValueOnce(failure('P2034'))
      .mockResolvedValue(true);
    await expect(run(attempt)).resolves.toBe(true);
    expect(attempt).toHaveBeenCalledTimes(2);
  });
  it('propagates unknown failures', async () => {
    const error = Error('unexpected');
    await expect(run(jest.fn().mockRejectedValue(error))).rejects.toBe(error);
  });
});
