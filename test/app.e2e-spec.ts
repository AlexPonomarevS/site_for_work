import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';

describe('Public HTML', () => {
  let app: NestExpressApplication;
  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url || new URL(url).pathname !== '/site_for_work_test')
      throw new Error('Expected site_for_work_test');
    process.env.DATABASE_URL = url;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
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
