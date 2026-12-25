import { AccountAccessService } from '../auth/account-access.service';
import { AccountAccessController } from '../auth/account-access.controller';
import { EmailModule } from '../email/email.module';
import { UserAdminService } from './user-admin.service';
import { UserPolicyService } from './user-policy.service';
import { OrganizationService } from '../organization/organization.service';
import { OrganizationController } from '../organization/organization.controller';
import { AuditService } from '../audit/audit.service';
import { AuditController } from '../audit/audit.controller';
import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { AuthorizationModule } from '../auth/authorization.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ProfileController } from './profile.controller';

@Module({
  imports: [EmailModule, AuthorizationModule, PrismaModule],
  controllers: [
    AccountAccessController,
    UserController,
    OrganizationController,
    AuditController,
    ProfileController,
  ],
  providers: [
    AccountAccessService,
    UserService,
    UserAdminService,
    UserPolicyService,
    OrganizationService,
    AuditService,
  ],
  exports: [UserService],
})
export class UserModule {}
