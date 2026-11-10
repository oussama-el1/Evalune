// Owner: Member 4
import { Module } from '@nestjs/common'
import { RolesGuard } from '../../common/guards/roles.guard';
import { OrganizationRolesGuard } from '../../common/guards/organization-roles.guard';
import { WsRolesGuard } from '../../common/guards/ws-roles.guard';
import { WsOrganizationRolesGuard } from '../../common/guards/ws-organization-roles.guard';
import { WsAuthGuard } from '../../common/guards/ws-auth.guard';
import { AdminController } from './admin.controller';
import { ConfigModule } from '@nestjs/config';
import { AuditModule } from './audit.module';

@Module({
  imports : [AuditModule],
  controllers: [AdminController],
  providers: [RolesGuard , OrganizationRolesGuard , WsRolesGuard , WsOrganizationRolesGuard , WsAuthGuard],
  exports: [RolesGuard , OrganizationRolesGuard , WsOrganizationRolesGuard , WsRolesGuard , WsAuthGuard],
})
export class AccessControlModule {}
