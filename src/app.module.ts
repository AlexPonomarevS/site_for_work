import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
// 05.1: Trainer temporarily disabled.
// import { TrainerModule } from './trainer/trainer.module';
import { UserModule } from './user/user.module';
import { AuthModule } from './auth/auth.module';
import { EmailModule } from './email/email.module';

@Module({
  controllers: [AppController],
  imports: [
    // ApplicationModule stays offline until organization-scoped access is implemented.
    // TrainerModule,
    UserModule,
    AuthModule,
    EmailModule,
  ],
  providers: [AppService],
})
export class AppModule {}
