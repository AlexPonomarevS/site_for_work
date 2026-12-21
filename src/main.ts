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
  configureApp(app);
  await app.listen(port);
  console.log(`Server running on http://localhost:${port}`);
}

export function configureApp(app: NestExpressApplication) {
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
        eq: (a, b) => a === b,
      },
    }),
  );

  configureSessions(app);
}
if (require.main === module) bootstrap();
