import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
// 05.1: Trainer temporarily disabled.
// import { TrainerModule } from './trainer/trainer.module';
import { UserModule } from './user/user.module';
import { AuthModule } from './auth/auth.module';
import { ApplicationModule } from './application/application.module';

@Module({
  controllers: [AppController],
  imports: [
    ApplicationModule,
    // TrainerModule,
    UserModule,
    AuthModule,
  ],
  providers: [AppService],
})
export class AppModule {}
