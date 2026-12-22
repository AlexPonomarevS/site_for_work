import { Controller, Get, Logger } from '@nestjs/common';
import { Public } from '../src/auth/access.decorator';
import { PrismaService } from '../src/prisma/prisma.service';
jest.mock('nodemailer', () => ({
  createTransport: () => ({ sendMail: jest.fn() }),
}));
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';

@Controller('failure')
class FailureProbe {
  @Public() @Get() fail() {
    throw new Error(
      'DEMO_SECRET passwordHash tokenHash https://example.invalid/#TOKEN',
    );
  }
}
describe('Public HTML', () => {
  let app: NestExpressApplication;
  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url || new URL(url).pathname !== '/site_for_work_test')
      throw new Error('Expected site_for_work_test');
    process.env.DATABASE_URL = url;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [FailureProbe],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });
  afterAll(async () => {
    if (!app) return;
    const clients = app.get(PrismaService, { each: true });
    const disconnect = jest.spyOn(clients[0].getPrismaClient(), '$disconnect');
    await app.close();
    expect(clients).toHaveLength(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
  it('keeps secrets out of errors and logs', async () => {
    const log = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    try {
      const bad = await request(app.getHttpServer())
        .post('/api/auth/activate')
        .type('json')
        .send('{"token":DEMO_SECRET}')
        .expect(400);
      expect(bad.body).toMatchObject({ message: 'Invalid JSON' });
      const failure = await request(app.getHttpServer())
        .get('/failure?token=DEMO_SECRET')
        .expect(500);
      expect(log).toHaveBeenCalledWith({
        method: 'GET',
        route: '/failure',
        status: 500,
      });
      expect(
        bad.text + failure.text + JSON.stringify(log.mock.calls),
      ).not.toMatch(/DEMO_SECRET|passwordHash|tokenHash|example.invalid/);
    } finally {
      log.mockRestore();
    }
  });
  it('preserves JSON size limits', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/activate')
      .send({ token: 'x'.repeat(110000) })
      .expect(413);
  });
  it('rejects passwords over 72 UTF-8 bytes before lookup', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/activate')
      .send({ token: 'a'.repeat(43), password: 'я'.repeat(40) })
      .expect(400)
      .expect(/72/);
  });
  it.each([
    '/',
    '/authorization',
    '/servicecenter',
    '/techsupport',
    ...['activity', 'certificatessc', 'authorizationsc', 'gratitudes'].map(
      (name) => '/servicecenter/' + name,
    ),
    ...['szi_skzi', 'mfu', 'ARM', 'PSPD', 'UPS'].map(
      (name) => '/techsupport/' + name,
    ),
  ])('renders %s for guests', async (path) => {
    await request(app.getHttpServer())
      .get(path)
      .expect(200)
      .expect('Content-Type', /html/);
  });
  it.each(['/applications', '/trainer', '/registration'])(
    'keeps %s disabled',
    async (path) => {
      await request(app.getHttpServer()).get(path).expect(404);
    },
  );
  it('keeps registration disabled', async () => {
    await request(app.getHttpServer()).post('/auth/register').expect(404);
  });
});
