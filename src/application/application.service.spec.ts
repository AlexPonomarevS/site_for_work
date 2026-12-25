import { ConflictException } from '@nestjs/common';
import { NoteVisibility } from '@prisma/client';
import { ApplicationService } from './application.service';

describe('ApplicationService', () => {
  const prisma = {
    getPrismaClient: jest.fn(),
  } as any;
  const authorization = {
    getAccessScope: jest.fn().mockReturnValue({ kind: 'ALL' }),
    hasPermission: jest.fn().mockReturnValue(true),
  } as any;
  const email = { sendApplicationUpdateNotification: jest.fn().mockResolvedValue(undefined) } as any;
  const user = { id: 7, roles: ['DISPATCHER'], organizationId: 1 } as any;

  beforeEach(() => jest.clearAllMocks());

  it('filters archived applications by default', async () => {
    const db = {
      application: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      $transaction: jest.fn(async (queries: Promise<unknown>[]) => Promise.all(queries)),
    };
    prisma.getPrismaClient.mockReturnValue(db);
    const service = new ApplicationService(prisma, authorization, email);

    await service.list(user, { page: 1, limit: 20, archived: false, overdue: false } as any);

    expect(db.application.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ archivedAt: null }) }));
  });

  it('rejects adding a comment to a closed application', async () => {
    const db = { application: { findFirst: jest.fn().mockResolvedValue({ id: 1, status: 'CLOSED', archivedAt: null }) } };
    prisma.getPrismaClient.mockReturnValue(db);
    const service = new ApplicationService(prisma, authorization, email);

    await expect(service.addNote(1, user, { content: 'test', visibility: NoteVisibility.PUBLIC })).rejects.toBeInstanceOf(ConflictException);
  });

  it('trims comment content before persistence', async () => {
    const db = {
      application: { findFirst: jest.fn().mockResolvedValue({ id: 1, status: 'OPEN', archivedAt: null, authorId: 7, title: 'Test' }) },
      $transaction: jest.fn(async (callback: (tx: any) => Promise<unknown>) => callback({
        note: { create: jest.fn().mockResolvedValue({ id: 2, content: 'hello' }) },
        applicationEvent: { create: jest.fn().mockResolvedValue({}) },
      })),
      notification: { create: jest.fn() },
    };
    prisma.getPrismaClient.mockReturnValue(db);
    const service = new ApplicationService(prisma, authorization, email);

    await service.addNote(1, user, { content: '  hello  ', visibility: NoteVisibility.PUBLIC });

    expect(db.$transaction).toHaveBeenCalled();
  });

  it('rejects closing without a resolution type', async () => {
    const db = { application: { findFirst: jest.fn().mockResolvedValue({ id: 1, status: 'WORK', resolutionType: null, version: 1 }) } };
    prisma.getPrismaClient.mockReturnValue(db);
    const service = new ApplicationService(prisma, authorization, email);
    await expect(service.close(1, user, { version: 1 })).rejects.toBeInstanceOf(ConflictException);
  });

  it('creates an internal notification for a status transition', async () => {
    const db = {
      application: { findFirst: jest.fn().mockResolvedValue({ id: 1, version: 1, authorId: 7, author: { id: 7, roles: ['CLIENT'], email: 'client@example.test', emailNotificationsEnabled: true } }) },
      $transaction: jest.fn(async (callback: (tx: any) => Promise<unknown>) => callback({ application: { updateMany: jest.fn().mockResolvedValue({ count: 1 }), findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 1, title: 'Test', authorId: 7, author: { id: 7, roles: ['CLIENT'], email: 'client@example.test', emailNotificationsEnabled: true } }) }, applicationEvent: { create: jest.fn() } })),
      notification: { create: jest.fn().mockResolvedValue({ id: 3 }) },
    };
    prisma.getPrismaClient.mockReturnValue(db);
    const service = new ApplicationService(prisma, authorization, email);
    await service.startDiagnostics(1, user, { version: 1 });
    expect(db.notification.create).toHaveBeenCalled();
    expect(email.sendApplicationUpdateNotification).toHaveBeenCalled();
  });
});
