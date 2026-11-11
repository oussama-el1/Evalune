// Owner: Member 4
import { Module } from '@nestjs/common'
import { RolesGuard } from './guards/roles.guard';
import { OrganizationRolesGuard } from './guards/organization-roles.guard';
import { WsRolesGuard } from './guards/ws-roles.guard';
import { AdminController } from './admin.controller';
import { ConfigModule } from '@nestjs/config';
import { AuditModule } from './audit.module';
import { WsAuthGuard } from './guards/ws-auth.guard';
import { WsOrganizationRolesGuard } from './guards/ws-organization-roles.guard';
import { UsersModule } from '../users/users.module';
import { UsersService } from '../users/users.service';
import { OrganizationsModule } from '../organizations/organizations.module';
import { OrganizationsService } from '../organizations/organizations.service';

@Module({
  imports: [AuditModule , UsersModule , OrganizationsModule],
  controllers: [AdminController],
  providers: [RolesGuard, OrganizationRolesGuard, WsRolesGuard, WsOrganizationRolesGuard, WsAuthGuard],
  exports: [RolesGuard, OrganizationRolesGuard, WsOrganizationRolesGuard, WsRolesGuard, WsAuthGuard],
})
export class AccessControlModule { }
