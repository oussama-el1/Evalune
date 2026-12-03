import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import type {
  AdminActiveSessionsResponse,
  AdminDashboardResponse,
  AdminDeleteUserResponse,
  AdminExamsPageResponse,
  AdminIntegrityCasesPageResponse,
  AdminOrganizationsPageResponse,
  AdminUserDetailResponse,
  AdminUsersPageResponse,
} from '@evalune/contracts'
import { Roles } from './decorators/roles.decorators'
import { RolesGuard } from './guards/roles.guard'
import { AuditService } from './audit.service'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { QueryAuditEventsDto } from './dto/query-audit-events.dto'
import { QueryAdminDashboardDto } from './dto/query-admin-dashboard.dto'
import { QueryAdminUsersDto } from './dto/query-admin-users.dto'
import { QueryAdminOrganizationsDto } from './dto/query-admin-organizations.dto'
import { PatchAdminUserDto } from './dto/patch-admin-user.dto'
import { ChangeUserRoleDto } from './dto/change-user-role.dto'
import { SuspendUserDto } from './dto/suspend-user.dto'
import { UsersService } from '../users/users.service'
import { CurrentUser } from '../auth/session/current-user.decorator'
import { SessionUser } from '../auth/session/session.types'
import { SessionService } from '../auth/session/session.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { AdminDashboardService } from './admin-dashboard.service'
import { AdminService } from './admin.services'
import { AdminOrganizationsService } from '../organizations/organizations-admin.service'
import { suspendOrganizationDTO } from './dto/suspend-organization.dto'
import { QueryAdminExamsDto } from './dto/query-admin-exams.dto'
import { QueryAdminIntegrityCasesDto } from './dto/query-admin-integrity-cases.dto'
import { AdminUsersService } from '../users/admin-users.services'
import { NotificationsService } from '../notifications/notifications.service'
import { accountChangeNotice } from './account-change-notice'
import { AppError } from '../../common/errors/app-error'




@UseGuards(RolesGuard)
@Controller('admin')
@Roles('admin')
export class AdminController {

  constructor(private auditservice: AuditService, private usersservice: UsersService, private readonly sessionService: SessionService, private readonly adminUsersService: AdminUsersService, private readonly dashboardService: AdminDashboardService, private readonly adminService: AdminService, private readonly adminOganService: AdminOrganizationsService, private readonly notifications: NotificationsService) { }

  /** An admin never locks themselves out */
  private refuseOwnAccount(userId: string, admin: SessionUser): void {
    if (userId !== admin.userId) return
    throw new AppError(HttpStatus.CONFLICT, 'OWN_ADMIN_ACCOUNT', 'You cannot change the role of, suspend or delete your own account. Ask another admin.')
  }

  /** the user hears about an admin's change to their account; an admin changing their own gets no notification. */
  private async notifyAccountChange(before: AdminUserDetailResponse, after: AdminUserDetailResponse, actorId: string): Promise<void> {
    const notice = accountChangeNotice(before, after)
    if (!notice || after.id === actorId) return
    const send = await this.notifications.notify(null, { userIds: [after.id], targetUrl: '/profile', ...notice })
    send()
  }

  @Get('dashboard')
  async getDashboard(@Query() query: QueryAdminDashboardDto): Promise<AdminDashboardResponse> {

    return await this.dashboardService.getStats(query)
  }

  @Get('users')
  async getUsers(@Query() query: QueryAdminUsersDto): Promise<AdminUsersPageResponse> {
    return await this.adminUsersService.adminSearch(query);
  }

  @Get('users/:userId')
  async getUserById(@Param('userId', ParseUuidPipe) userId: string): Promise<AdminUserDetailResponse> {
    const user = await this.adminService.getUserById(userId);

    return user

  }

  @Patch('users/:userId')
  async patchUserById(@Param('userId', ParseUuidPipe) userId: string, @Body() dto: PatchAdminUserDto, @CurrentUser() admin: SessionUser): Promise<AdminUserDetailResponse> {
    const before = await this.adminUsersService.adminGet(userId)
    const updated = await this.adminUsersService.adminUpdate(userId, dto);
    await this.notifyAccountChange(before, updated, admin.userId)
    await this.auditservice.record(null, {
      actorId: admin.userId,
      action: 'user.updated',
      targetType: 'user',
      targetId: userId,
      details: { ...dto }
    })
    return updated;
  }


  @Delete('users/:userId')
  async deleteById(@Param('userId', ParseUuidPipe) userId: string, @CurrentUser() admin: SessionUser): Promise<AdminDeleteUserResponse> {
    this.refuseOwnAccount(userId, admin)
    const deleted = await this.usersservice.delete(userId);
    await this.sessionService.revokeAllForUser(userId)

    await this.auditservice.record(null, {
      actorId: admin.userId,
      action: 'user.deleted',
      targetType: 'user',
      targetId: userId,
      details: { 'deletedAt': deleted.deletedAt.split('T')[0] },
    })
    return deleted;
  }


  @Patch('users/:userId/role')
  async patchUserRoleById(@Param('userId', ParseUuidPipe) userId: string, @Body() dto: ChangeUserRoleDto, @CurrentUser() user: SessionUser): Promise<AdminUserDetailResponse> {
    this.refuseOwnAccount(userId, user)
    const before = await this.adminUsersService.adminGet(userId)
    const updated = await this.adminUsersService.adminsetRole(userId, dto.role)
    await this.notifyAccountChange(before, updated, user.userId)

    await this.auditservice.record(null, {
      actorId: user.userId,
      action: 'user.role_changed',
      targetType: 'user',
      targetId: userId,
      details: { role: dto.role },
    })
    return updated
  }

  @Post('users/:userId/suspend')
  @HttpCode(HttpStatus.OK)
  async postUserSuspend(@Param('userId', ParseUuidPipe) userId: string, @Body() dto: SuspendUserDto, @CurrentUser() admin: SessionUser): Promise<AdminUserDetailResponse> {
    this.refuseOwnAccount(userId, admin)
    const before = await this.adminUsersService.adminGet(userId)
    const updated = await this.adminUsersService.adminsuspend(userId, dto.reason);
    await this.notifyAccountChange(before, updated, admin.userId)

    await this.sessionService.revokeAllForUser(userId) // remove their session form redis

    await this.auditservice.record(null,
      {
        actorId: admin.userId,
        action: 'user.suspended',
        targetType: 'user',
        targetId: userId,
        details: {
          reason: dto.reason,
          'current status': updated.status
        }
      }
    )

    return updated;
  }


  @Post('users/:userId/restore')
  @HttpCode(HttpStatus.OK)
  async postUserRestore(@Param('userId', ParseUuidPipe) userId: string, @CurrentUser() admin: SessionUser): Promise<AdminUserDetailResponse> {
    const before = await this.adminUsersService.adminGet(userId)
    const updated = await this.adminUsersService.adminrestore(userId)
    await this.notifyAccountChange(before, updated, admin.userId)

    await this.auditservice.record(null, {
      actorId: admin.userId,
      action: 'user.restored',
      targetType: 'user',
      targetId: userId,
      details: { 'current status': updated.status },
    })
    return updated
  }


  @Get('organizations')
  async getOrganizations(@Query() query: QueryAdminOrganizationsDto,): Promise<AdminOrganizationsPageResponse> {
    return await this.adminOganService.adminListOrganization(query);
  }

  @Get('organizations/:organizationId')
  async getOrganizationById(@Param('organizationId', ParseUuidPipe) orgId: string) {
    return await this.adminOganService.getAdminOrganizationDetail(orgId)
  }

  @Post('organizations/:organizationId/suspend')
  @HttpCode(HttpStatus.OK)
  async suspendOrganization(@Param('organizationId', ParseUuidPipe) orgId: string, @Body() dto: suspendOrganizationDTO, @CurrentUser() admin: SessionUser) {
    const updated = await this.adminOganService.adminOrganSuspend(orgId, dto.reason)

    await this.auditservice.record(null, {
      actorId: admin.userId,
      action: 'organization.suspended',
      targetType: 'organization',
      targetId: orgId,
      details: {
        targetName: updated.name,
        reason: dto.reason,
        status: updated.status,
      },
    })
    return updated
  }


  @Post('organizations/:organizationId/restore')
  @HttpCode(HttpStatus.OK)
  async restoreOrganization(@Param('organizationId', ParseUuidPipe) orgId: string, @CurrentUser() admin: SessionUser,) {
    const updated = await this.adminOganService.adminOrganRestore(orgId)

    await this.auditservice.record(null, {
      actorId: admin.userId,
      action: 'organization.restored',
      targetType: 'organization',
      targetId: orgId,
      details: {
        targetName: updated.name,
        status: updated.status,
      },
    })

    return updated
  }

  @Delete('organizations/:organizationId')
  async deleteOrganization(@Param('organizationId', ParseUuidPipe) orgId: string, @CurrentUser() admin: SessionUser) {
    const deleted = await this.adminOganService.adminOrganDelete(orgId)
    await this.auditservice.record(null, {
      actorId: admin.userId,
      action: 'organization.deleted',
      targetType: 'organization',
      targetId: orgId,
      details: { targetName: deleted.name, deletedAt: deleted.deletedAt.split('T')[0] },
    })
    return { id: deleted.id, deletedAt: deleted.deletedAt }
  }

  @Get('audit-events')
  async getAudit_Events(@Query() query: QueryAuditEventsDto) {

    return await this.auditservice.list(query);

  }

  @Get('exams')
  async getExams(@Query() query: QueryAdminExamsDto): Promise<AdminExamsPageResponse> {
    return await this.adminService.listAdminExams(query)
  }

  @Get('sessions')
  async getAdminActiveSessions(): Promise<AdminActiveSessionsResponse> {
    return await this.adminService.getAdminActiveSessions();
  }

  @Get('integrity-cases')
  async getAdminIntegrityCases(@Query() query: QueryAdminIntegrityCasesDto): Promise<AdminIntegrityCasesPageResponse> {
    return await this.adminService.listAdminIntegrity(query)
  }

}
