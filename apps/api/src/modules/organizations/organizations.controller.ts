import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common'
import type { Organization } from '@evalune/contracts'
import { Roles } from '../access-control/decorators/roles.decorators'
import { OrganizationRolesGuard } from '../access-control/guards/organization-roles.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { CreateOrganizationDto } from './dto/create-organization.dto'
import { OrganizationsService } from './organizations.service'

/**
 * Organization routes. Teachers only.
 * Routes with `:organizationId` require a memberships.
 */
@Controller('organizations')
@Roles('teacher')
@UseGuards(RolesGuard)
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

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
}
