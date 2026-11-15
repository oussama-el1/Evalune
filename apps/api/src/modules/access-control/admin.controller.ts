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
  AdminDashboardResponse,
  AdminDeleteUserResponse,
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
import {UsersService} from '../users/users.service'
import { CurrentUser } from '../auth/session/current-user.decorator'
import { SessionUser } from '../auth/session/session.types'
import { SessionService } from '../auth/session/session.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { AdminDashboardService } from './admin-dashboard.service'




@UseGuards(RolesGuard)
@Controller('admin')
@Roles('admin')
export class AdminController {

  constructor (private auditservice : AuditService , private usersservice : UsersService , private readonly sessionService: SessionService, private readonly organizationsService: OrganizationsService , private readonly dashboardService : AdminDashboardService) {}

  @Get('dashboard')
  async getDashboard(@Query() query : QueryAdminDashboardDto) : Promise<AdminDashboardResponse>
  {

    return await this.dashboardService.getStats(query)
  }

  @Get('users')
  async getUsers(@Query() query : QueryAdminUsersDto) : Promise<AdminUsersPageResponse>
  {
    return await this.usersservice.adminSearch(query);
  }

  @Get('users/:userId')
  async getUserById(@Param('userId', ParseUuidPipe) userId: string) : Promise<AdminUserDetailResponse>
  {
    const user = await this.usersservice.adminGet(userId)
    const audit = await this.auditservice.list({ targetId: userId, page: 1, pageSize: 5 })

    return { ...user ,
            activity: audit.items.map((a) => ({ timestamp: a.createdAt, text: a.action })),
     }

  }

  @Patch('users/:userId')
  async patchUserById(@Param('userId' , ParseUuidPipe) userId: string, @Body() dto : PatchAdminUserDto , @CurrentUser() admin : SessionUser) : Promise<AdminUserDetailResponse>
  {
    const updated =  await this.usersservice.adminUpdate(userId, dto);
    await this.auditservice.record(null , {
      actorId: admin.userId ,
      action : 'user.updated',
      targetType : 'user',
      targetId : userId,
      details : {...dto}
    })
    return updated;
  }


  @Delete('users/:userId')
  async deleteById(@Param('userId', ParseUuidPipe) userId: string , @CurrentUser() admin: SessionUser): Promise<AdminDeleteUserResponse>
  {
      const deleted = await this.usersservice.delete(userId);
      await this.sessionService.revokeAllForUser(userId)

      await this.auditservice.record(null, {
      actorId: admin.userId,
      action: 'user.deleted',
      targetType: 'user',
      targetId: userId,
      details: {},
    })
    return deleted;
  }


  @Patch('users/:userId/role')
  async patchUserRoleById(@Param('userId' , ParseUuidPipe) userId: string , @Body() dto : ChangeUserRoleDto , @CurrentUser() admin : SessionUser) : Promise<AdminUserDetailResponse>
  {
      const updated = await this.usersservice.setRole(userId, dto.role)

      await this.auditservice.record(null, {
      actorId: admin.userId,
      action: 'user.role_changed',
      targetType: 'user',
      targetId: userId,
      details: { role: dto.role },
    })
    return updated
  }

  @Post('users/:userId/suspend')
  @HttpCode(HttpStatus.OK)
  async postUserSuspend( @Param('userId', ParseUuidPipe) userId: string, @Body() dto: SuspendUserDto, @CurrentUser() admin: SessionUser): Promise<AdminUserDetailResponse>
  {
      const updated = await this.usersservice.suspend(userId, dto.reason);

      await this.sessionService.revokeAllForUser(userId) // remove their session form redis

      await this.auditservice.record(null ,
        {
          actorId : admin.userId ,
          action: 'user.suspended',
          targetType: 'user',
          targetId: userId,
          details :{ reason : dto.reason}
        }
      )

      return updated;
  }


  @Post('users/:userId/restore')
  @HttpCode(HttpStatus.OK)
  async postUserRestore( @Param('userId', ParseUuidPipe) userId: string, @CurrentUser() admin: SessionUser): Promise<AdminUserDetailResponse>
  {
      const updated = await this.usersservice.restore(userId)

      await this.auditservice.record(null, {
          actorId: admin.userId,
          action: 'user.restored',
          targetType: 'user',
          targetId: userId,
          details: {},
  })
    return updated
  }


  @Get('organizations')
  async getOrganizations(@Query() query: QueryAdminOrganizationsDto,): Promise<AdminOrganizationsPageResponse>
  {
    return await this.organizationsService.adminListOrganization(query);
  }

  @Get('audit-events')
  async getAudit_Events(@Query() query:QueryAuditEventsDto) {

    return await this.auditservice.list(query);

  }

}
