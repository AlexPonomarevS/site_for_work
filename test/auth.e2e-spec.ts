jest.mock('nodemailer', () => ({
  createTransport: () => ({ sendMail: jest.fn() }),
}));
import { Controller, Get, NotFoundException, UseFilters } from '@nestjs/common';
import { Role } from '@prisma/client';
import { RequirePermission } from '../src/auth/access.decorator';
import { HtmlAccessFilter } from '../src/auth/html-access.filter';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { SessionSerializer } from '../src/auth/session.serializer';

@Controller('probe')
class Probe {
  @Get('unmarked') unmarked() {
    return true;
  }
  @RequirePermission('APPLICATION_CREATE')
  @Get('create')
  create() {
    return true;
  }
  @RequirePermission('APPLICATION_READ')
  @Get('missing')
  missing() {
    throw new NotFoundException();
  }
  @UseFilters(HtmlAccessFilter)
  @RequirePermission('APPLICATION_READ')
  @Get('page')
  page() {
    throw new NotFoundException();
  }
}

describe('Session authentication', () => {
  let app: NestExpressApplication;
  let db: PrismaClient;
  let organizationId: number | undefined;
  const ids: number[] = [];
  const key = randomUUID();
  const password = randomUUID();
  const email = key + '@example.test';
  const client = 'client-' + email;
  const pending = 'pending-' + email;
  const device = () => request.agent(app.getHttpServer());
  type Device = ReturnType<typeof device>;
  const login = (agent: Device, address = email, value: string = password) =>
    agent
      .post('/auth/login')
      .type('form')
      .send({ email: address, password: value });
  const me = (agent: Device) => agent.get('/api/auth/me');
  const engineer = { email };
  const revoke = { sessionVersion: { increment: 1 } };

  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url || new URL(url).pathname !== '/site_for_work_test')
      throw new Error('Expected site_for_work_test');
    process.env.DATABASE_URL = url;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [Probe],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    db = app.get(PrismaService).getPrismaClient();
    const [row] = await db.$queryRaw<
      { name: string }[]
    >`SELECT current_database() AS name`;
    expect(row.name).toBe('site_for_work_test');
    configureApp(app);
    await app.init();
    const passwordHash = await bcrypt.hash(password, 10);
    organizationId = (await db.organization.create({ data: { name: key } })).id;
    const active = {
      fullName: 'Session Test',
      passwordHash,
      status: 'ACTIVE' as const,
    };
    ids.push(
      (
        await db.user.create({
          data: { ...active, email, roles: ['ENGINEER'] },
        })
      ).id,
    );
    ids.push(
      (
        await db.user.create({
          data: { ...active, email: client, organizationId, roles: ['CLIENT'] },
        })
      ).id,
    );
    ids.push(
      (
        await db.user.create({
          data: {
            fullName: 'Pending Test',
            email: pending,
            roles: ['ENGINEER'],
          },
        })
      ).id,
    );
  }, 20000);

  afterAll(async () => {
    try {
      if (organizationId !== undefined) {
        const where = { id: { in: ids } };
        await db.user.deleteMany({ where });
        await db.organization.delete({ where: { id: organizationId } });
        expect(await db.user.count({ where })).toBe(0);
        expect(
          await db.organization.count({ where: { id: organizationId } }),
        ).toBe(0);
      }
    } finally {
      await app?.close();
    }
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('distinguishes HTML from API and rejects invalid credentials', async () => {
    const a = device();
    await a
      .get('/application')
      .expect(302)
      .expect('Location', '/authorization');
    await me(a).expect(401).expect('Content-Type', /json/);
    await login(a, email, 'wrong').expect(401);
    await login(a, 'unknown-' + email).expect(401);
    await login(a, pending).expect(401);
    await me(a).expect(401);
  });

  it('excludes passwordHash at login and restore, refreshes roles and limits the response', async () => {
    const serializer = app.get(SessionSerializer);
    const save = jest.spyOn(serializer, 'serializeUser');
    const restore = jest.spyOn(serializer, 'deserializeUser');
    const a = device();
    await login(a, ' ' + email.toUpperCase() + ' ')
      .expect(302)
      .expect('Location', '/application');
    expect(Object.keys(save.mock.calls[0][0])).not.toContain('passwordHash');
    await a.get('/application').expect(200);
    const done = jest.fn<
      void,
      Parameters<Parameters<SessionSerializer['deserializeUser']>[1]>
    >();
    await serializer.deserializeUser(restore.mock.calls[0][0], done);
    const restored = done.mock.calls[0][1];
    expect(restored).toBeTruthy();
    expect(restored).not.toHaveProperty('passwordHash');
    await db.user.update({ where: engineer, data: { roles: ['MANAGER'] } });
    try {
      const result = await me(a)
        .expect(200)
        .expect('Cache-Control', 'no-store');
      expect(result.body).toEqual({
        id: ids[0],
        fullName: 'Session Test',
        email,
        roles: ['MANAGER'],
        organizationId: null,
      });
    } finally {
      await db.user.update({ where: engineer, data: { roles: ['ENGINEER'] } });
    }
  });

  it('logs out just one device and rejects replay', async () => {
    const a = device(),
      b = device();
    const response = await login(a).expect(302);
    const cookie = response.headers['set-cookie'][0].split(';')[0];
    await login(b).expect(302);
    await a
      .post('/auth/logout')
      .expect(302)
      .expect('Location', '/authorization')
      .expect('Set-Cookie', /connect.sid=;/);
    await me(a).expect(401);
    await me(device()).set('Cookie', cookie).expect(401);
    await me(b).expect(200);
  });

  it('keeps the original 12-hour deadline even with a replayed cookie', async () => {
    const start = Math.floor(Date.now() / 1000) * 1000;
    const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
    const a = device();
    const response = await login(a).expect(302);
    const header = response.headers['set-cookie'][0];
    const end = start + 12 * 3600000;
    expect(header).toContain('Expires=' + new Date(end).toUTCString());
    expect(header).toMatch(/HttpOnly; SameSite=Lax/);
    clock.mockReturnValue(start + 3600000);
    const b = device();
    await login(b).expect(302);
    clock.mockReturnValue(end - 60000);
    const near = await me(a).expect(200);
    expect(near.headers['set-cookie']).toBeUndefined();
    clock.mockReturnValue(end);
    await me(device()).set('Cookie', header.split(';')[0]).expect(401);
    await me(b).expect(200);
  });

  it('revokes both devices on version change', async () => {
    const a = device(),
      b = device();
    await login(a).expect(302);
    await login(b).expect(302);
    await db.user.update({ where: engineer, data: revoke });
    await me(a).expect(401);
    await me(b).expect(401);
  });

  it('blocks login and prevents revival of an idle session after unblock', async () => {
    const a = device(),
      b = device();
    await login(a).expect(302);
    await login(b).expect(302);
    await db.user.update({
      where: engineer,
      data: { status: 'BLOCKED', ...revoke },
    });
    try {
      await me(a).expect(401);
      await login(device()).expect(401);
    } finally {
      await db.user.update({ where: engineer, data: { status: 'ACTIVE' } });
    }
    await me(b).expect(401);
    await login(a).expect(302);
    await me(a).expect(200);
  });

  it('denies guests and separates HTML from JSON', async () => {
    const a = device();
    await a.get('/sections').expect(302).expect('Location', '/authorization');
    await a.get('/probe/unmarked').expect(401);
    await a.get('/probe/create').expect(401);
    await a
      .post('/auth/logout')
      .expect(302)
      .expect('Location', '/authorization');
    await login(a).expect(302);
    await a.get('/probe/missing').expect(404).expect('Content-Type', /json/);
    await a.get('/probe/page').expect(404).expect('Content-Type', /html/);
  });
  it.each([
    'CLIENT',
    'DISPATCHER',
    'ENGINEER',
    'MANAGER',
    'ADMIN',
    'SUPER_ADMIN',
    'ENGINEER MANAGER',
    'DISPATCHER ENGINEER',
    'DISPATCHER MANAGER',
    'DISPATCHER ENGINEER MANAGER',
  ])('checks HTML and API for %s', async (label) => {
    const roles = label.split(' ') as Role[];
    const admin = label === 'ADMIN';
    const create =
      roles.includes('DISPATCHER') ||
      label === 'CLIENT' ||
      label === 'SUPER_ADMIN';
    const a = device();
    try {
      if (label !== 'CLIENT')
        await db.user.update({ where: engineer, data: { roles, ...revoke } });
      await login(a, label === 'CLIENT' ? client : email)
        .expect(302)
        .expect('Location', admin ? '/' : '/application');
      await me(a).expect(200);
      const home = await a.get('/').expect(200);
      expect(home.text.includes('href="/application"')).toBe(!admin);
      const page = await a
        .get('/application')
        .expect(admin ? 403 : 200)
        .expect('Content-Type', /html/);
      expect(page.text.includes('id="applicationForm"')).toBe(create);
      await a.get('/sections').expect(admin ? 403 : 200);
      await a.get('/probe/unmarked').expect(403);
      await a.get('/probe/create').expect(create ? 200 : 403);
    } finally {
      if (label !== 'CLIENT')
        await db.user.update({
          where: engineer,
          data: { roles: ['ENGINEER'], ...revoke },
        });
    }
  });

  it('denies clients of inactive organizations', async () => {
    const a = device();
    await login(a, client).expect(302);
    await me(a).expect(200);
    await db.organization.update({
      where: { id: organizationId },
      data: { isActive: false },
    });
    await me(a).expect(401);
    await login(device(), client).expect(401);
  });
});
