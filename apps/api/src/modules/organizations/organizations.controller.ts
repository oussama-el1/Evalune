import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common'
import type { InviteTeachersResult, Organization, OrganizationMembers } from '@evalune/contracts'
import { OrganizationRoles } from '../access-control/decorators/organization-roles.decorator'
import { Roles } from '../access-control/decorators/roles.decorators'
import { OrganizationRolesGuard } from '../access-control/guards/organization-roles.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { CreateOrganizationDto } from './dto/create-organization.dto'
import { InviteTeacherContactsDto } from './dto/invite-teacher-contacts.dto'
import { InviteTeachersDto } from './dto/invite-teachers.dto'
import { TransferOwnershipDto } from './dto/transfer-ownership.dto'
import { UpdateOrganizationDto } from './dto/update-organization.dto'
import { invitationNotFound, membershipNotFound } from './organization-errors'
import { OrganizationInvitationsService } from './organization-invitations.service'
import { OrganizationMembersService } from './organization-members.service'
import { OrganizationsService } from './organizations.service'

const InvitationId = new ParseUUIDPipe({
  exceptionFactory: invitationNotFound,
})

const MembershipId = new ParseUUIDPipe({
  exceptionFactory: membershipNotFound,
})

/**
 * Organization routes. Teachers only.
 * Routes with `:organizationId` require a memberships.
 */
@Controller('organizations')
@Roles('teacher')
@UseGuards(RolesGuard)
export class OrganizationsController {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly invitations: OrganizationInvitationsService,
    private readonly members: OrganizationMembersService,
  ) {}

  /** getOrganizations: 200. */
  @Get()
  listMine(@SignedIn() user: SessionUser): Promise<Organization[]> {
    return this.organizations.listMine(user.userId)
  }

  /** postOrganizations: 201, 422. */
  @Post()
  create(@SignedIn() user: SessionUser, @Body() dto: CreateOrganizationDto): Promise<Organization> {
    return this.organizations.create(user.userId, dto.name)
  }

  /** getOrganizationsByOrganizationId: 200, 404. */
  @Get(':organizationId')
  @UseGuards(OrganizationRolesGuard)
  getOne(@SignedIn() user: SessionUser, @Param('organizationId') organizationId: string): Promise<Organization> {
    return this.organizations.getMine(organizationId, user.userId)
  }

  /** getOrganizationsByOrganizationIdMembers: 200, 404. Members and the Owner. */
  @Get(':organizationId/members')
  @UseGuards(OrganizationRolesGuard)
  async listMembers(@Param('organizationId') organizationId: string): Promise<OrganizationMembers> {
    const [members, invitations] = await Promise.all([
      this.members.list(organizationId),
      this.invitations.listOpen(organizationId),
    ])
    return { members, invitations }
  }

  /** post MemberInvitations: 200, 404, 409, 422. Owner only. */
  @Post(':organizationId/member-invitations')
  @HttpCode(HttpStatus.OK)
  @OrganizationRoles('owner')
  @UseGuards(OrganizationRolesGuard)
  invite(
    @SignedIn() user: SessionUser,
    @Param('organizationId') organizationId: string,
    @Body() dto: InviteTeachersDto,
  ): Promise<InviteTeachersResult> {
    return this.invitations.invite(organizationId, user.userId, dto.emails)
  }

  /** post MemberInvitations from contacts: 200, 404, 409, 422. Owner only. */
  @Post(':organizationId/member-invitations/contacts')
  @HttpCode(HttpStatus.OK)
  @OrganizationRoles('owner')
  @UseGuards(OrganizationRolesGuard)
  inviteContacts(
    @SignedIn() user: SessionUser,
    @Param('organizationId') organizationId: string,
    @Body() dto: InviteTeacherContactsDto,
  ): Promise<InviteTeachersResult> {
    return this.invitations.inviteContacts(organizationId, user.userId, dto.userIds)
  }

  /** revoke MemberInvitations : 204, 404, 409. Owner only. */
  @Delete(':organizationId/member-invitations/:invitationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @OrganizationRoles('owner')
  @UseGuards(OrganizationRolesGuard)
  revoke(
    @Param('organizationId') organizationId: string,
    @Param('invitationId', InvitationId) invitationId: string,
  ): Promise<void> {
    return this.invitations.revoke(organizationId, invitationId)
  }

  /** Transfer Ownership: 204, 403, 404, 409, 422. Owner only. */
  @Post(':organizationId/transfer-ownership')
  @HttpCode(HttpStatus.NO_CONTENT)
  @OrganizationRoles('owner')
  @UseGuards(OrganizationRolesGuard)
  transferOwnership(
    @SignedIn() user: SessionUser,
    @Param('organizationId') organizationId: string,
    @Body() dto: TransferOwnershipDto,
  ): Promise<void> {
    return this.members.transferOwnership(organizationId, user.userId, dto.membershipId)
  }

  /** patch Organizations: 200, 404, 409, 422. Owner only. */
  @Patch(':organizationId')
  @OrganizationRoles('owner')
  @UseGuards(OrganizationRolesGuard)
  rename(
    @SignedIn() user: SessionUser,
    @Param('organizationId') organizationId: string,
    @Body() dto: UpdateOrganizationDto,
  ): Promise<Organization> {
    return this.organizations.rename(organizationId, user.userId, dto.name)
  }

  /** delete Organizations: 204, 404, 409. Owner only. */
  @Delete(':organizationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @OrganizationRoles('owner')
  @UseGuards(OrganizationRolesGuard)
  delete(@SignedIn() user: SessionUser, @Param('organizationId') organizationId: string): Promise<void> {
    return this.organizations.delete(organizationId, user.userId)
  }

  /** delete Memeber in Organizations: 204, 404, 409. Owner only. */
  @Delete(':organizationId/members/:membershipId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @OrganizationRoles('owner')
  @UseGuards(OrganizationRolesGuard)
  removeMember(
    @Param('organizationId') organizationId: string,
    @Param('membershipId', MembershipId) membershipId: string,
  ): Promise<void> {
    return this.members.remove(organizationId, membershipId)
  }
}
