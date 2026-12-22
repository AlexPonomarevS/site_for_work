import { HttpErrorFilter, jsonError } from './common/http-error.filter';
import { AuthorizationService } from './auth/authorization.service';
import type { AuthenticatedUser } from './auth/session';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { join } from 'path';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as hbs from 'express-handlebars';
import { configureSessions } from './auth/session';
import * as process from 'node:process';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const port = process.env.PORT || 3000;

  // Настройка статических файлов, папок для представлений и движка шаблонов
  app.enableShutdownHooks();
  configureApp(app);
  await app.listen(port);
  console.log(`Server running on http://localhost:${port}`);
}

export function configureApp(app: NestExpressApplication) {
  app.useGlobalFilters(new HttpErrorFilter(app.getHttpAdapter()));
  app.useBodyParser('json');
  app.use(jsonError);
  const authorization = app.get(AuthorizationService);
  app.useStaticAssets(join(__dirname, '..', 'public'));
  app.setBaseViewsDir(join(__dirname, '..', 'views'));
  app.setViewEngine('hbs');
  app.engine(
    'hbs',
    hbs.engine({
      extname: 'hbs',
      partialsDir: join(__dirname, '..', 'views/partials'),
      defaultLayout: 'main',
      layoutsDir: join(__dirname, '..', 'views/layout'),
      helpers: {
        canReadApplications: (user?: AuthenticatedUser) =>
          !!user && authorization.hasPermission(user, 'APPLICATION_READ'),
        canCreateApplications: (user?: AuthenticatedUser) =>
          !!user && authorization.hasPermission(user, 'APPLICATION_CREATE'),
        eq: (a, b) => a === b,
      },
    }),
  );

  configureSessions(app);
}
if (require.main === module) void bootstrap();
