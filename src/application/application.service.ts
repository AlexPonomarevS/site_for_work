import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ApplicationEventType, ApplicationPriority, ApplicationStatus, NoteVisibility, Prisma, Role } from '@prisma/client';
import { AuthorizationService, Permission } from '../auth/authorization.service';
import type { AuthenticatedUser } from '../auth/session';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { ApplicationQueryDto, ChangeAssigneeDto, ChangeDueDateDto, ChangePriorityDto, CreateApplicationDto, CreateNoteDto, FinishDiagnosticsDto, UpdateApplicationDetailsDto, VersionDto } from './dto/application.dto';

@Injectable()
export class ApplicationService {
  constructor(private readonly prisma: PrismaService, private readonly authorization: AuthorizationService, private readonly email: EmailService) {}
  private db() { return this.prisma.getPrismaClient(); }
  private where(user: AuthenticatedUser, action: Permission): Prisma.ApplicationWhereInput {
    const scope = this.authorization.getAccessScope(user, action);
    if (scope.kind === 'ALL') return {};
    if (scope.kind === 'ORGANIZATION') return { organizationId: scope.organizationId };
    if (scope.kind === 'OWN') return { organizationId: scope.organizationId, authorId: scope.authorId };
    if (scope.kind === 'ASSIGNED') return { assigneeId: scope.engineerId };
    throw new ForbiddenException();
  }
  private async inScope(id: number, user: AuthenticatedUser, action: Permission) {
    const canReadInternal = user.roles.some(role => ['DISPATCHER', 'ENGINEER', 'MANAGER', 'SUPER_ADMIN'].includes(role));
    const result = await this.db().application.findFirst({ where: { id, ...this.where(user, action) }, include: { notes: { where: canReadInternal ? {} : { visibility: NoteVisibility.PUBLIC }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }, events: { where: canReadInternal ? {} : { visibility: NoteVisibility.PUBLIC }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } } });
    if (!result) throw new NotFoundException('Заявка не найдена');
    return result;
  }
  async list(user: AuthenticatedUser, q: ApplicationQueryDto) {
    const where: Prisma.ApplicationWhereInput = { ...this.where(user, 'APPLICATION_READ'), archivedAt: q.archived ? { not: null } : null };
    if (q.status) where.status = q.status;
    if (q.priority) where.priority = q.priority;
    if (q.search) where.OR = [{ title: { contains: q.search, mode: 'insensitive' } }, { description: { contains: q.search, mode: 'insensitive' } }];
    if (q.overdue) where.dueDate = { lt: new Date(), not: null };
    const limit = Math.min(q.limit, 100), skip = (q.page - 1) * limit;
    const [items, total] = await this.db().$transaction([this.db().application.findMany({ where, skip, take: limit, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }), this.db().application.count({ where })]);
    return { items, page: q.page, limit, total };
  }
  async get(id: number, user: AuthenticatedUser) { return this.inScope(id, user, 'APPLICATION_READ'); }
  async create(user: AuthenticatedUser, dto: CreateApplicationDto) {
    if (!this.authorization.hasPermission(user, 'APPLICATION_CREATE')) throw new ForbiddenException();
    if (!user.roles.includes(Role.DISPATCHER) && dto.organizationId !== user.organizationId) throw new ForbiddenException();
    return this.db().application.create({ data: { ...dto, authorId: user.id, priority: ApplicationPriority.NORMAL, status: ApplicationStatus.OPEN } });
  }
  private async change(id: number, user: AuthenticatedUser, version: number, data: Prisma.ApplicationUncheckedUpdateManyInput, type: ApplicationEventType, event: Omit<Prisma.ApplicationEventCreateInput, 'application'|'actor'|'type'> = {}) {
    const current = await this.inScope(id, user, 'APPLICATION_READ');
    if (current.version !== version) throw new ConflictException('Заявка уже изменена');
    const updated = await this.db().$transaction(async tx => {
      const result = await tx.application.updateMany({ where: { id, version, archivedAt: null }, data: { ...data, version: { increment: 1 } } });
      if (result.count !== 1) throw new ConflictException('Заявка уже изменена');
      await tx.applicationEvent.create({ data: { ...event, application: { connect: { id } }, actor: { connect: { id: user.id } }, type } });
      return tx.application.findUniqueOrThrow({ where: { id }, include: { author: true } });
    });
    if (['DIAGNOSTICS_STARTED', 'DIAGNOSTICS_FINISHED', 'STATUS_CHANGED', 'CLOSED', 'REOPENED'].includes(type) && updated.author.roles.includes(Role.CLIENT)) await this.notifyClient(updated, type === ApplicationEventType.CLOSED ? 'CLOSED' : type === ApplicationEventType.REOPENED ? 'REOPENED' : 'STATUS_CHANGED');
    return updated;
  }
  private async notifyClient(application: { id: number; title: string; authorId: number; author: { id: number; email: string; emailNotificationsEnabled: boolean } }, type: 'STATUS_CHANGED'|'CLOSED'|'REOPENED') {
    const notification = await this.db().notification.create({ data: { applicationId: application.id, recipientId: application.authorId, type, title: `Изменение заявки №${application.id}`, message: `В заявке «${application.title}» произошло изменение.` } });
    if (!application.author.emailNotificationsEnabled) return;
    try {
      await this.email.sendApplicationUpdateNotification(application.author.email, { id: application.id, name: application.title, status: type }, 'status', `Откройте карточку заявки: ${process.env.APP_URL ?? 'http://localhost:3000'}/application/${application.id}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Неизвестная ошибка доставки';
      await this.db().emailDeliveryError.create({ data: { applicationId: application.id, notificationId: notification.id, recipientId: application.authorId, email: application.author.email, errorMessage: message } });
    }
  }
  async updateDetails(id: number, user: AuthenticatedUser, dto: UpdateApplicationDetailsDto) { const { version, ...data } = dto; await this.inScope(id, user, 'APPLICATION_EDIT'); return this.change(id, user, version, data, ApplicationEventType.STATUS_CHANGED); }
  async setPriority(id: number, user: AuthenticatedUser, dto: ChangePriorityDto) { await this.inScope(id, user, 'APPLICATION_PRIORITY_EDIT'); return this.change(id, user, dto.version, { priority: dto.priority }, ApplicationEventType.PRIORITY_CHANGED, { reason: dto.reason, newPriority: dto.priority }); }
  async setDueDate(id: number, user: AuthenticatedUser, dto: ChangeDueDateDto) { await this.inScope(id, user, 'APPLICATION_DUE_DATE_EDIT'); return this.change(id, user, dto.version, { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }, ApplicationEventType.DUE_DATE_CHANGED, { reason: dto.reason, newDueDate: dto.dueDate ? new Date(dto.dueDate) : null }); }
  async assign(id: number, user: AuthenticatedUser, dto: ChangeAssigneeDto) { await this.inScope(id, user, 'APPLICATION_ASSIGNEE_EDIT'); if (dto.assigneeId && !(await this.db().user.findFirst({ where: { id: dto.assigneeId, status: 'ACTIVE', roles: { has: Role.ENGINEER } } }))) throw new ConflictException('Инженер недоступен'); return this.change(id, user, dto.version, dto.assigneeId ? { assigneeId: dto.assigneeId, firstAssignedAt: new Date() } : { assigneeId: null }, dto.assigneeId ? ApplicationEventType.REASSIGNED : ApplicationEventType.UNASSIGNED, { reason: dto.reason, newAssigneeId: dto.assigneeId }); }
  async startDiagnostics(id: number, user: AuthenticatedUser, dto: VersionDto) { await this.inScope(id, user, 'APPLICATION_WORK'); return this.change(id, user, dto.version, { status: ApplicationStatus.WORK }, ApplicationEventType.DIAGNOSTICS_STARTED, { toStatus: ApplicationStatus.WORK }); }
  async finishDiagnostics(id: number, user: AuthenticatedUser, dto: FinishDiagnosticsDto) { await this.inScope(id, user, 'APPLICATION_WORK'); return this.change(id, user, dto.version, { status: dto.resolutionType as unknown as ApplicationStatus, resolutionType: dto.resolutionType }, ApplicationEventType.DIAGNOSTICS_FINISHED, { toStatus: dto.resolutionType as unknown as ApplicationStatus, toResolutionType: dto.resolutionType }); }
  async close(id: number, user: AuthenticatedUser, dto: VersionDto) { const current = await this.inScope(id, user, 'APPLICATION_CLOSE'); if (!current.resolutionType || current.status === ApplicationStatus.OPEN || current.status === ApplicationStatus.WORK) throw new ConflictException('Нужны статус оформления и вариант'); return this.change(id, user, dto.version, { status: ApplicationStatus.CLOSED, closedAt: new Date() }, ApplicationEventType.CLOSED, { fromStatus: current.status, toStatus: ApplicationStatus.CLOSED }); }
  async reopen(id: number, user: AuthenticatedUser, dto: VersionDto) { await this.inScope(id, user, 'APPLICATION_REOPEN'); return this.change(id, user, dto.version, { status: ApplicationStatus.OPEN, closedAt: null }, ApplicationEventType.REOPENED, { toStatus: ApplicationStatus.OPEN }); }
  async archive(id: number, user: AuthenticatedUser, dto: VersionDto) { const current = await this.inScope(id, user, 'APPLICATION_ARCHIVE'); if (current.status !== ApplicationStatus.CLOSED || current.archivedAt) throw new ConflictException('Архивировать можно только закрытую заявку'); return this.change(id, user, dto.version, { archivedAt: new Date(), lastArchivedAt: new Date(), lastArchivedById: user.id }, ApplicationEventType.ARCHIVED); }
  async unarchive(id: number, user: AuthenticatedUser, dto: VersionDto) { await this.inScope(id, user, 'APPLICATION_UNARCHIVE'); return this.change(id, user, dto.version, { archivedAt: null }, ApplicationEventType.UNARCHIVED); }
  async addNote(id: number, user: AuthenticatedUser, dto: CreateNoteDto) { const application = await this.inScope(id, user, dto.visibility === NoteVisibility.PUBLIC ? 'NOTE_PUBLIC_ADD' : 'NOTE_INTERNAL_ADD'); if (application.status === ApplicationStatus.CLOSED || application.archivedAt) throw new ConflictException('В закрытую заявку нельзя добавить комментарий'); const content = dto.content.trim(); if (!content) throw new ConflictException('Комментарий пуст'); const note = await this.db().$transaction(async tx => { const created = await tx.note.create({ data: { applicationId: id, authorId: user.id, visibility: dto.visibility, content } }); await tx.applicationEvent.create({ data: { application: { connect: { id } }, actor: { connect: { id: user.id } }, type: dto.visibility === NoteVisibility.PUBLIC ? ApplicationEventType.PUBLIC_NOTE_ADDED : ApplicationEventType.INTERNAL_NOTE_ADDED, visibility: dto.visibility } }); return created; }); if (dto.visibility === NoteVisibility.PUBLIC && application.authorId !== user.id) { const recipient = await this.db().user.findUnique({ where: { id: application.authorId }, select: { email: true, emailNotificationsEnabled: true } }); if (recipient) { const notification = await this.db().notification.create({ data: { applicationId: id, recipientId: application.authorId, type: 'PUBLIC_NOTE_ADDED', title: `Новый комментарий к заявке №${id}`, message: `В заявке «${application.title}» появился публичный комментарий.` } }); if (recipient.emailNotificationsEnabled) try { await this.email.sendApplicationUpdateNotification(recipient.email, { id, name: application.title, status: 'PUBLIC' }, 'note', `Откройте карточку заявки: ${process.env.APP_URL ?? 'http://localhost:3000'}/application/${id}`); } catch (error) { await this.db().emailDeliveryError.create({ data: { applicationId: id, notificationId: notification.id, recipientId: application.authorId, email: recipient.email, errorMessage: error instanceof Error ? error.message : 'Неизвестная ошибка доставки' } }); } } } return note; }
}
