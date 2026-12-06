// Owner: Member 4
import { Module } from '@nestjs/common'
import { NotificationsModule } from '../notifications/notifications.module'
import { RolesGuard } from './guards/roles.guard';
import { OrganizationRolesGuard } from './guards/organization-roles.guard';
import { WsRolesGuard } from './guards/ws-roles.guard';
import { AdminController } from './admin.controller';
import { AuditModule } from './audit.module';
import { WsAuthGuard } from './guards/ws-auth.guard';
import { WsOrganizationRolesGuard } from './guards/ws-organization-roles.guard';
import { UsersModule } from '../users/users.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AuthModule } from '../auth/auth.module';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminService } from './admin.services';
import { AdminUsersService } from '../users/admin-users.services';
import { ExamOwnerGuard } from './guards/exam-owner.guard';
import { ExamsService } from '../exams/exams.service';
import { ExamsModule } from '../exams/exams.module';
import { AttemptOwnerGuard } from './guards/attempt-owner.guard';
import { ExamTypeGuard } from './guards/exam-type.guard';
import { ExamInvitationGuard } from './guards/exam-invitations.guard';
import { RateLimiterService } from './rate-limiter.service'

@Module({
  imports: [AuditModule, UsersModule, OrganizationsModule, AuthModule , ExamsModule, NotificationsModule],
  controllers: [AdminController],
  providers: [ RateLimiterService , ExamInvitationGuard , ExamTypeGuard, AttemptOwnerGuard, ExamOwnerGuard ,  AdminService, AdminDashboardService, RolesGuard, OrganizationRolesGuard, WsRolesGuard, WsOrganizationRolesGuard, WsAuthGuard],
  exports: [ RateLimiterService, ExamInvitationGuard , OrganizationsModule, ExamTypeGuard, AttemptOwnerGuard, ExamOwnerGuard , AdminService, AdminDashboardService, RolesGuard, OrganizationRolesGuard, WsOrganizationRolesGuard, WsRolesGuard, WsAuthGuard],
})
export class AccessControlModule { }
