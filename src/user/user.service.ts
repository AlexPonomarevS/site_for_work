import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const sessionFields = {
  id: true,
  fullName: true,
  email: true,
  roles: true,
  organizationId: true,
  sessionVersion: true,
  emailNotificationsEnabled: true,
} as const;

const activeUser = {
  status: 'ACTIVE',
  OR: [{ organizationId: null }, { organization: { isActive: true } }],
} satisfies Prisma.UserWhereInput;

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: number) {
    return this.prisma.getPrismaClient().user.findUnique({
      where: { ...activeUser, id },
      select: sessionFields,
    });
  }

  findForLogin(email: string) {
    return this.prisma.getPrismaClient().user.findUnique({
      where: { ...activeUser, email: email.trim().toLowerCase() },
      select: { ...sessionFields, passwordHash: true },
    });
  }

  setEmailNotifications(userId: number, enabled: boolean) {
    return this.prisma.getPrismaClient().user.update({
      where: { id: userId },
      data: { emailNotificationsEnabled: enabled },
      select: { emailNotificationsEnabled: true },
    });
  }
}
