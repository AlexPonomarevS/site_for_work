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
  imports: [forwardRef(() => AuthModule)],
  controllers: [UserController, OrganizationController, AuditController],
  providers: [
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
