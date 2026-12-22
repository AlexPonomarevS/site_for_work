import { EmailService } from '../src/email/email.service';
import { recover } from '../src/cli/admin-recover';
const outbox: { to: string; text: string }[] = [];
let fail = false;
jest.mock('nodemailer', () => ({
  createTransport: () => ({
    sendMail: (message: { to: string; text: string }) => {
      if (fail) {
        fail = false;
        throw Error('offline');
      }
      outbox.push(message);
    },
  }),
}));
function lastToken() {
  return outbox.at(-1)!.text.split('#')[1].slice(0, 43);
}
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { bootstrapAdmin } from '../src/cli/admin-bootstrap';
import { serial } from '../src/audit/audit.service';

jest.setTimeout(30000);
describe('Administration', () => {
  let app: NestExpressApplication, db: PrismaClient;
  const key = randomUUID(),
    password = randomUUID(),
    suffix = key + '@example.test';
  const users = '/api/admin/users',
    orgs = '/api/admin/organizations',
    audit = '/api/admin/audit';
  const agent = () => request.agent(app.getHttpServer());
  type Device = ReturnType<typeof agent>;
  let root: Device,
    admin: Device,
    rootId: number,
    adminId: number,
    hash: string;
  let verified = false;
  async function login(email: string) {
    const device = agent();
    await device
      .post('/auth/login')
      .type('form')
      .send({ email, password })
      .expect(302);
    await device.get('/api/auth/me').expect(200);
    return device;
  }
  function active(role: Role, organizationId?: number) {
    return db.user.create({
      data: {
        email: randomUUID().slice(0, 12) + suffix,
        fullName: key,
        roles: [role],
        organizationId,
        passwordHash: hash,
        status: 'ACTIVE',
      },
    });
  }
  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url || new URL(url).pathname !== '/site_for_work_test')
      throw Error('Expected site_for_work_test');
    process.env.DATABASE_URL = url;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    db = app.get(PrismaService).getPrismaClient();
    const [row] = await db.$queryRaw<
      { name: string }[]
    >`SELECT current_database() AS name`;
    expect(row.name).toBe('site_for_work_test');
    expect(await db.user.count()).toBe(0);
    expect(await db.adminAuditLog.count()).toBe(0);
    verified = true;
    configureApp(app);
    await app.init();
    const results = await Promise.allSettled(
      ['a', 'b'].map((n) => bootstrapAdmin(db, key, n + suffix)),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const first = await db.user.findFirstOrThrow({
      where: { email: { endsWith: suffix } },
    });
    expect(first).toMatchObject({
      status: 'PENDING',
      passwordHash: null,
      roles: ['SUPER_ADMIN'],
    });
    hash = await bcrypt.hash(password, 6);
    rootId = first.id;
    await recover(db, rootId, app.get(EmailService));
    await agent()
      .post('/api/auth/activate')
      .send({ token: lastToken(), password })
      .expect(200);
    root = await login(first.email);
    const other = await active('ADMIN');
    adminId = other.id;
    admin = await login(other.email);
  });
  afterAll(async () => {
    try {
      if (verified) {
        const where = { email: { endsWith: suffix } };
        const ids = (await db.user.findMany({ where })).map((u) => u.id);
        await db.$transaction([
          db.adminAuditLog.deleteMany({
            where: {
              OR: [{ actorId: { in: ids } }, { targetUserId: { in: ids } }],
            },
          }),
          db.userToken.deleteMany({ where: { userId: { in: ids } } }),
          db.user.deleteMany({ where }),
          db.organization.deleteMany({ where: { name: { startsWith: key } } }),
        ]);
        expect(await db.user.count({ where })).toBe(0);
      }
    } finally {
      await app?.close();
      await db?.$disconnect();
    }
  });
  it('recovers privileged mail via CLI and sends a separate reset', async () => {
    const other = await active('SUPER_ADMIN');
    const mail = app.get(EmailService);
    await expect(recover(db, adminId, mail)).rejects.toThrow();
    await admin.post(users + '/' + other.id + '/password-reset').expect(404);
    await root.post(users + '/' + rootId + '/password-reset').expect(403);
    await recover(db, other.id, mail, 'rescue' + suffix);
    const token = lastToken();
    await agent()
      .post('/api/auth/confirm-email')
      .send({ token })
      .expect(200)
      .expect({ success: true, resetDelivery: 'SENT' });
    expect(outbox.at(-2)?.to).toBe('rescue' + suffix);
    expect(outbox.at(-2)?.text).toContain('reset-password#');
    expect(outbox.at(-1)?.to).toBe(other.email);
  });
  it('recovers failed delivery and consumes an invitation once', async () => {
    fail = true;
    const email = 'invite' + suffix;
    const result = await admin
      .post(users)
      .send({ email, fullName: key, roles: ['ENGINEER'] })
      .expect(201);
    expect((result.body as { delivery: string }).delivery).toBe('FAILED');
    const id = Number((result.body as { id: number }).id);
    const path = users + '/' + id;
    await admin.post(path + '/invitation').expect(200);
    const old = lastToken();
    await admin.post(path + '/invitation').expect(200);
    const token = lastToken();
    const activate = (token: string) =>
      agent().post('/api/auth/activate').send({ token, password });
    await activate(old).expect(400);
    await agent()
      .post('/api/auth/reset-password')
      .send({ token, password })
      .expect(400);
    await agent()
      .get('/account/activate')
      .expect(200)
      .expect(/new-password/);
    const responses = await Promise.all([activate(token), activate(token)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 400]);
    await activate(token).expect(400);
    const first = await login(email),
      second = await login(email);
    await admin.post(path + '/password-reset').expect(200);
    const reset = lastToken();
    await first.get('/api/auth/me').expect(200);
    const next = randomUUID();
    await agent()
      .post('/api/auth/reset-password')
      .send({ token: reset, password: next })
      .expect(200);
    for (const device of [first, second])
      await device.get('/api/auth/me').expect(401);
    const user = await db.user.findUniqueOrThrow({ where: { id } });
    expect(await bcrypt.compare(password, user.passwordHash!)).toBe(false);
    expect(await bcrypt.compare(next, user.passwordHash!)).toBe(true);
    await admin
      .post(path + '/email-change')
      .send({ email: 'fresh' + suffix })
      .expect(200);
    expect((await db.user.findUniqueOrThrow({ where: { id } })).email).toBe(
      email,
    );
    const confirm = lastToken();
    await agent()
      .post('/api/auth/confirm-email')
      .send({ token: confirm })
      .expect(200);
    expect((await db.user.findUniqueOrThrow({ where: { id } })).email).toBe(
      'fresh' + suffix,
    );
    const logs = await db.adminAuditLog.findMany({
      where: { targetUserId: id },
    });
    expect(logs.some((l) => l.action === 'EMAIL_DELIVERY_FAILED')).toBe(true);
    expect(JSON.stringify(logs)).not.toContain(token);
  });

  it('rejects expired, blocked and replaced links under concurrent resets', async () => {
    const target = await active('ENGINEER');
    const path = users + '/' + target.id;
    const reset = () => admin.post(path + '/password-reset');
    await reset().expect(200);
    const token = lastToken();
    const where = { userId: target.id, usedAt: null, revokedAt: null };
    const row = await db.userToken.findFirstOrThrow({ where });
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBe(1800000);
    await db.userToken.update({
      where: { id: row.id },
      data: {
        createdAt: new Date(Date.now() - 3600000),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    await agent()
      .post('/api/auth/reset-password')
      .send({ token, password })
      .expect(400);
    const pair = await Promise.all([reset(), reset()]);
    expect(pair.some((r) => r.status === 200)).toBe(true);
    expect(pair.every((r) => [200, 409].includes(r.status))).toBe(true);
    expect(await db.userToken.count({ where })).toBe(1);
    await admin.post(path + '/block').expect(200);
    await reset().expect(409);
    expect(await db.userToken.count({ where })).toBe(0);
  });
  it('allows only one confirmation of a shared destination', async () => {
    const a = await active('ENGINEER'),
      b = await active('ENGINEER');
    const tokens: string[] = [];
    for (const user of [a, b]) {
      await admin
        .post(users + '/' + user.id + '/email-change')
        .send({ email: 'shared' + suffix })
        .expect(200);
      tokens.push(lastToken());
    }
    const results = await Promise.all(
      tokens.map((token) =>
        agent().post('/api/auth/confirm-email').send({ token }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });
  it('prevents repeat bootstrap and protects privileged accounts', async () => {
    await expect(
      bootstrapAdmin(db, key, 'again' + suffix),
    ).rejects.toMatchObject({ status: 409 });
    await agent().get(users).expect(401);
    await admin.get(users + '/' + rootId).expect(404);
    await admin.get(users + '/' + adminId).expect(404);
    await admin
      .post(users)
      .send({ email: 'priv' + suffix, fullName: key, roles: ['ADMIN'] })
      .expect(403);
    await root.post(users + '/' + rootId + '/block').expect(403);
    await root.post(users + '/' + adminId + '/block').expect(409);
    await root
      .patch(users + '/' + adminId + '/access')
      .send({ roles: ['SUPER_ADMIN'] })
      .expect(409);
    await root
      .patch(users + '/' + adminId)
      .send({ email: 'other' + suffix })
      .expect(409);
    await admin.get(users + '?take=101').expect(400);
  });
  it('validates input, races duplicate emails and restores PENDING', async () => {
    const data = {
      email: 'pending' + suffix,
      fullName: key,
      roles: ['MANAGER'],
    };
    await admin
      .post(users)
      .send({ ...data, status: 'ACTIVE' })
      .expect(400);
    await admin
      .post(users)
      .send({ ...data, roles: ['CLIENT'] })
      .expect(400);
    const results = await Promise.all(
      [data.email, ' ' + data.email.toUpperCase() + ' '].map((email) =>
        admin.post(users).send({ ...data, email }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const user = await db.user.findUniqueOrThrow({
      where: { email: data.email },
    });
    const path = users + '/' + user.id;
    await admin
      .get(path)
      .expect(200)
      .expect((r) => {
        expect(r.body).not.toHaveProperty('passwordHash');
      });
    await admin
      .patch(path + '/access')
      .send({ roles: ['ADMIN'] })
      .expect(403);
    await admin
      .patch(path)
      .send({ email: 'changed' + suffix })
      .expect(200);
    await admin.post(path + '/block').expect(200);
    await admin.post(path + '/block').expect(409);
    await admin
      .post(path + '/unblock')
      .expect(200)
      .expect((r) => {
        expect(r.body).toMatchObject({ status: 'PENDING' });
      });
  });
  it('revokes sessions and outstanding links, preserves historical restrictions', async () => {
    const u = await active('ENGINEER'),
      path = users + '/' + u.id;
    const a = await login(u.email),
      b = await login(u.email);
    await a.get(users).expect(403);
    const token = await db.userToken.create({
      data: {
        userId: u.id,
        purpose: 'PASSWORD_RESET',
        tokenHash: key,
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    await admin
      .patch(path + '/access')
      .send({ roles: ['MANAGER', 'ENGINEER'] })
      .expect(200);
    await a.get('/api/auth/me').expect(401);
    await b.get('/api/auth/me').expect(401);
    expect(
      (await db.userToken.findUniqueOrThrow({ where: { id: token.id } }))
        .revokedAt,
    ).toBeTruthy();
    await admin.post(path + '/block').expect(200);
    await admin
      .post(path + '/unblock')
      .expect(200)
      .expect((r) => {
        expect(r.body).toMatchObject({ status: 'ACTIVE' });
      });
    for (const role of ['ADMIN', 'ENGINEER'])
      await root
        .patch(path + '/access')
        .send({ roles: [role] })
        .expect(200);
    const logs = await admin.get(audit).expect(200);
    expect(JSON.stringify(logs.body)).not.toMatch(
      /ADMIN|passwordHash|tokenHash/,
    );
    expect(
      JSON.stringify((await root.get(audit + '?take=100').expect(200)).body),
    ).toContain('SUPER_ADMIN_BOOTSTRAPPED');
  });
  it('preserves personal status and invalidates sessions on organization deactivation', async () => {
    await admin.post(orgs).send({ name: key }).expect(201);
    const { id } = await db.organization.findFirstOrThrow({
      where: { name: key },
    });
    const path = orgs + '/' + id;
    const client = await active('CLIENT', id),
      a = await login(client.email);
    await a.get(users).expect(403);
    await admin
      .patch(path)
      .send({ name: key + '-updated' })
      .expect(200);
    const reset = users + '/' + client.id + '/password-reset';
    await admin.post(reset).expect(200);
    const token = lastToken();
    await admin.post(path + '/deactivate').expect(200);
    await admin.post(reset).expect(409);
    await agent()
      .post('/api/auth/reset-password')
      .send({ token, password })
      .expect(400);
    await admin
      .post(users)
      .send({
        fullName: key,
        email: 'new' + suffix,
        roles: ['CLIENT'],
        organizationId: id,
      })
      .expect(409);
    await admin.post(path + '/activate').expect(200);
    await a.get('/api/auth/me').expect(401);
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: client.id } })).status,
    ).toBe('ACTIVE');
  });
  it('checks remaining roles, lists, and normalized no-ops', async () => {
    for (const role of ['DISPATCHER', 'MANAGER'] as const) {
      const user = await active(role);
      const device = await login(user.email);
      await device.get(users).expect(403);
      await device.get(orgs).expect(403);
      await device.get(audit).expect(403);
    }
    const list = await admin.get(users + '?take=100').expect(200);
    expect(JSON.stringify(list.body)).not.toMatch(
      /ADMIN|passwordHash|sessionVersion/,
    );
    const worker = await active('ENGINEER');
    const path = users + '/' + worker.id;
    await admin
      .patch(path + '/access')
      .send({ roles: ['ENGINEER'] })
      .expect(200);
    await admin
      .patch(path)
      .send({ email: worker.email.toUpperCase(), fullName: 'Updated' })
      .expect(200);
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: worker.id } }))
        .sessionVersion,
    ).toBe(0);
    await admin
      .post(path + '/block')
      .send({ status: 'ACTIVE' })
      .expect(400);
    await admin.get(users + '/0').expect(400);
    await root
      .patch(users + '/' + rootId + '/access')
      .send({ roles: ['MANAGER'] })
      .expect(403);
  });
  it('serializes competing blocks and rolls back failed writes', async () => {
    const second = await active('ADMIN');
    const results = await Promise.all(
      [second.id, adminId].map((id) => root.post(users + '/' + id + '/block')),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const blocked = await db.user.findFirstOrThrow({
      where: { status: 'BLOCKED', email: { endsWith: suffix } },
    });
    await root.post(users + '/' + blocked.id + '/unblock').expect(200);
    await expect(
      serial(db, async (tx) => {
        await tx.user.update({
          where: { id: second.id },
          data: { fullName: 'rollback' },
        });
        throw Error('abort');
      }),
    ).rejects.toThrow('abort');
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: second.id } })).fullName,
    ).toBe(key);
  });
});
