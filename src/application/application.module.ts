import { Module } from '@nestjs/common';
import { ApplicationController } from './application.controller';
import { ApplicationService } from './application.service';
import { EmailModule } from '../email/email.module';
import { AuthorizationModule } from '../auth/authorization.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [EmailModule, AuthorizationModule, PrismaModule],
  controllers: [ApplicationController],
  providers: [ApplicationService],
})
export class ApplicationModule {}
