import { AccountAccessService } from '../auth/account-access.service';
import { AccountAccessController } from '../auth/account-access.controller';
import { EmailModule } from '../email/email.module';
import { UserAdminService } from './user-admin.service';
import { UserPolicyService } from './user-policy.service';
import { OrganizationService } from '../organization/organization.service';
import { OrganizationController } from '../organization/organization.controller';
import { AuditService } from '../audit/audit.service';
import { AuditController } from '../audit/audit.controller';
import { Module, forwardRef } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  imports: [EmailModule, forwardRef(() => AuthModule)],
  controllers: [
    AccountAccessController,
    UserController,
    OrganizationController,
    AuditController,
  ],
  providers: [
    AccountAccessService,
    UserService,
    PrismaService,
    UserAdminService,
    UserPolicyService,
    OrganizationService,
    AuditService,
  ],
  exports: [UserService],
})
export class UserModule {}
