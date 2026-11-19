// Owner: Member 4
import { Module } from '@nestjs/common'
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
import { AdminUsersService } from '../users/admin-users-services';


@Module({
  imports: [AuditModule , UsersModule , OrganizationsModule , AuthModule],
  controllers: [AdminController],
  providers: [AdminUsersService , AdminService , AdminDashboardService, RolesGuard, OrganizationRolesGuard, WsRolesGuard, WsOrganizationRolesGuard, WsAuthGuard],
  exports: [AdminUsersService, AdminService , AdminDashboardService, RolesGuard, OrganizationRolesGuard, WsOrganizationRolesGuard, WsRolesGuard, WsAuthGuard],
})
export class AccessControlModule { }
