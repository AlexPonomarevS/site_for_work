import {
  Injectable,
  ForbiddenException,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { UserTokenPurpose, Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuditService } from '../audit/audit.service';
import { serial } from '../prisma/serial';
import {
  revokeLinks,
  issue,
  digest,
  available,
  event,
  invalid,
  deliver,
  Letter,
} from './user-token.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import type { AuthenticatedUser } from './session';

export async function checkEmail(tx: Prisma.TransactionClient, email: string) {
  if (await tx.user.findUnique({ where: { email }, select: { id: true } }))
    throw new ConflictException('Email уже занят');
}
@Injectable()
export class AccountAccessService {
  constructor(
    private prisma: PrismaService,
    private mail: EmailService,
    private audit: AuditService,
  ) {}
  send(letter: Letter) {
    return deliver(this.prisma.getPrismaClient(), this.mail, letter);
  }
  async request(
    actor: AuthenticatedUser,
    id: number,
    purpose: UserTokenPurpose,
    email?: string,
  ) {
    const permission =
      purpose === 'ACTIVATION'
        ? 'USER_INVITE'
        : purpose === 'PASSWORD_RESET'
          ? 'USER_RESET'
          : 'USER_MANAGE';
    const letter = await this.audit.run(
      actor,
      permission,
      async (tx, ordinary) => {
        const user = await tx.user.findUnique({
          where: {
            id,
            ...(ordinary
              ? { NOT: { roles: { hasSome: ['ADMIN', 'SUPER_ADMIN'] } } }
              : {}),
          },
          include: { organization: true },
        });
        if (!user) throw new NotFoundException();
        if (actor.id === id) throw new ForbiddenException();
        available(user);
        if (purpose === 'EMAIL_CHANGE' && email) {
          await checkEmail(tx, email);
          if (user.status === 'PENDING') {
            await revokeLinks(tx, { userId: id });
            const updated = await tx.user.update({
              where: { id },
              data: { email, sessionVersion: { increment: 1 } },
            });
            await tx.adminAuditLog.create({
              data: {
                ...event(user, 'USER_UPDATED', actor.id),
                before: { email: user.email },
                after: { email },
              },
            });
            return issue(
              tx,
              updated,
              'ACTIVATION',
              'INVITATION_RESENT',
              actor.id,
            );
          }
          return issue(
            tx,
            user,
            purpose,
            'EMAIL_CHANGE_REQUESTED',
            actor.id,
            email,
          );
        }
        if ((purpose === 'ACTIVATION') !== (user.status === 'PENDING'))
          throw new ConflictException();
        return issue(
          tx,
          user,
          purpose,
          purpose === 'ACTIVATION'
            ? 'INVITATION_RESENT'
            : 'PASSWORD_RESET_REQUESTED',
          actor.id,
        );
      },
    );
    return { delivery: await this.send(letter) };
  }
  async consume(purpose: UserTokenPurpose, token: string, password?: string) {
    const db = this.prisma.getPrismaClient();
    const tokenHash = digest(token);
    if (password !== undefined && Buffer.byteLength(password) > 72)
      throw new BadRequestException('Максимум 72 байта');
    const valid = { tokenHash, purpose, usedAt: null, revokedAt: null };
    if (
      !(await db.userToken.findFirst({
        where: { ...valid, expiresAt: { gt: new Date() } },
        select: { id: true },
      }))
    )
      throw invalid();
    const passwordHash =
      password === undefined ? undefined : await bcrypt.hash(password, 12);
    const letters = await serial(db, async (tx) => {
      const row = await tx.userToken.findUnique({
        where: valid,
        include: { user: { include: { organization: true } } },
      });
      if (!row) throw invalid();
      const { user, pendingEmail } = row;
      available(user);
      if (user.status !== (purpose === 'ACTIVATION' ? 'PENDING' : 'ACTIVE'))
        throw invalid();
      const usedAt = new Date();
      const result = await tx.userToken.updateMany({
        where: { ...valid, expiresAt: { gt: usedAt } },
        data: { usedAt },
      });
      if (result.count !== 1) throw invalid();
      const email = pendingEmail ?? user.email;
      const updated = await tx.user.update({
        where: { id: user.id },
        data: {
          email,
          passwordHash,
          status: 'ACTIVE',
          sessionVersion: { increment: 1 },
        },
      });
      await revokeLinks(tx, { userId: user.id });
      const action =
        purpose === 'ACTIVATION'
          ? 'USER_ACTIVATED'
          : pendingEmail
            ? 'EMAIL_CHANGE_CONFIRMED'
            : 'PASSWORD_RESET_COMPLETED';
      const data = event(user, action);
      await tx.adminAuditLog.create({
        data: {
          ...data,
          ...(pendingEmail
            ? { before: { email: user.email }, after: { email } }
            : {}),
        },
      });
      const out: Letter[] = [];
      if (row.recovery)
        out.push(
          await issue(
            tx,
            updated,
            'PASSWORD_RESET',
            'PASSWORD_RESET_REQUESTED',
          ),
        );
      if (pendingEmail)
        out.push({
          targetUserId: user.id,
          restricted: data.restricted,
          to: user.email,
          purpose: 'EMAIL_CHANGED',
        });
      return out;
    });
    const results = await Promise.all(
      letters.map((letter) => this.send(letter)),
    );
    return {
      success: true,
      ...(letters[0]?.purpose === 'PASSWORD_RESET'
        ? { resetDelivery: results[0] }
        : {}),
    };
  }
}
