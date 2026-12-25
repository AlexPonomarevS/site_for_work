import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import * as bcrypt from 'bcrypt';

/**
 * These HTTP checks are intentionally opt-in until the prepared migration is
 * reviewed and applied to site_for_work_test.
 */
const e2e = process.env.RUN_APPLICATION_E2E === '1' ? describe : describe.skip;

e2e('Applications and Email profile API', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url || new URL(url).pathname !== '/site_for_work_test')
      throw new Error('Expected site_for_work_test');
    process.env.DATABASE_URL = url;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('requires authentication for the Email preference API', async () => {
    await request(app.getHttpServer())
      .patch('/api/profile/email-notifications')
      .send({ enabled: false })
      .expect(401);
  });

  it('rejects invalid Email preference payloads', async () => {
    if (!process.env.E2E_EMAIL || !process.env.E2E_PASSWORD) return;
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/login').type('form').send({ email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD }).expect(302);
    await agent
      .patch('/api/profile/email-notifications')
      .send({ enabled: 'false' })
      .expect(400);
  });

  it('requires authentication for the application API', async () => {
    await request(app.getHttpServer()).get('/api/applications').expect(401);
  });

  it('updates Email preference and reads the applications list for a seeded user', async () => {
    const email = process.env.E2E_EMAIL;
    const password = process.env.E2E_PASSWORD;
    if (!email || !password) return;
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/login').type('form').send({ email, password }).expect(302);
    await agent.patch('/api/profile/email-notifications').send({ enabled: false }).expect(200).expect({ emailNotificationsEnabled: false });
    await agent.patch('/api/profile/email-notifications').send({ enabled: true }).expect(200).expect({ emailNotificationsEnabled: true });
    await agent.get('/api/applications').expect(200).expect(({ body }) => {
      expect(body).toHaveProperty('items');
      expect(Array.isArray(body.items)).toBe(true);
    });
  });

  it('runs the complete application lifecycle', async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url || new URL(url).pathname !== '/site_for_work_test') return;
    const db = app.get(PrismaService).getPrismaClient();
    const suffix = Date.now();
    const password = 'LifecyclePassword123!';
    const hash = await bcrypt.hash(password, 4);
    const organization = await db.organization.create({ data: { name: `Lifecycle organization ${suffix}` } });
    const client = await db.user.create({ data: { fullName: `Lifecycle client ${suffix}`, email: `lifecycle-client-${suffix}@test.invalid`, passwordHash: hash, status: 'ACTIVE', organizationId: organization.id, roles: ['CLIENT'] } });
    const dispatcher = await db.user.create({ data: { fullName: `Lifecycle dispatcher ${suffix}`, email: `lifecycle-dispatcher-${suffix}@test.invalid`, passwordHash: hash, status: 'ACTIVE', roles: ['DISPATCHER'] } });
    let engineerId: number | undefined;
    try {
      const clientAgent = request.agent(app.getHttpServer());
      const dispatcherAgent = request.agent(app.getHttpServer());
      await clientAgent.post('/auth/login').type('form').send({ email: client.email, password }).expect(302);
      await dispatcherAgent.post('/auth/login').type('form').send({ email: dispatcher.email, password }).expect(302);
      const created = await clientAgent.post('/api/applications').send({ organizationId: organization.id, title: 'Lifecycle request', description: 'Full lifecycle E2E request', requesterName: 'Requester', requesterPhone: '+70000000000', room: '101' }).expect(201);
      let application = created.body;
      await dispatcherAgent.patch(`/api/applications/${application.id}/assignee`).send({ assigneeId: dispatcher.id, version: application.version }).expect(409);
      const engineer = await db.user.create({ data: { fullName: `Lifecycle engineer ${suffix}`, email: `lifecycle-engineer-${suffix}@test.invalid`, passwordHash: hash, status: 'ACTIVE', roles: ['ENGINEER'] } });
      engineerId = engineer.id;
      await dispatcherAgent.patch(`/api/applications/${application.id}/assignee`).send({ assigneeId: engineer.id, version: application.version }).expect(200).then((response) => { application = response.body; });
      await dispatcherAgent.post(`/api/applications/${application.id}/start-diagnostics`).send({ version: application.version }).expect(200).then((response) => { application = response.body; });
      await dispatcherAgent.post(`/api/applications/${application.id}/finish-diagnostics`).send({ resolutionType: 'PGR', version: application.version }).expect(200).then((response) => { application = response.body; });
      await dispatcherAgent.post(`/api/applications/${application.id}/close`).send({ version: application.version }).expect(200).then((response) => { application = response.body; });
      await dispatcherAgent.post(`/api/applications/${application.id}/reopen`).send({ version: application.version }).expect(200).then((response) => { application = response.body; });
      await clientAgent.post(`/api/applications/${application.id}/notes`).send({ visibility: 'PUBLIC', content: 'Комментарий после повторного открытия' }).expect(201);
      await dispatcherAgent.post(`/api/applications/${application.id}/start-diagnostics`).send({ version: application.version }).expect(200).then((response) => { application = response.body; });
      await dispatcherAgent.post(`/api/applications/${application.id}/finish-diagnostics`).send({ resolutionType: 'PGR', version: application.version }).expect(200).then((response) => { application = response.body; });
      await dispatcherAgent.post(`/api/applications/${application.id}/close`).send({ version: application.version }).expect(200).then((response) => { application = response.body; });
      await dispatcherAgent.post(`/api/applications/${application.id}/archive`).send({ version: application.version }).expect(200).then((response) => { application = response.body; });
      expect(application.status).toBe('CLOSED');
      expect(application.archivedAt).toBeTruthy();
    } finally {
      await db.applicationEvent.deleteMany({ where: { application: { organizationId: organization.id } } });
      await db.note.deleteMany({ where: { application: { organizationId: organization.id } } });
      await db.notification.deleteMany({ where: { application: { organizationId: organization.id } } });
      await db.application.deleteMany({ where: { organizationId: organization.id } });
      await db.user.deleteMany({ where: { id: { in: [client.id, dispatcher.id, ...(engineerId ? [engineerId] : [])] } } });
      await db.organization.delete({ where: { id: organization.id } });
    }
  });
});
