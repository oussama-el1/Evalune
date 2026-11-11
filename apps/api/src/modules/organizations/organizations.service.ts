import { Injectable } from '@nestjs/common'
import type { UserOrganization } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'

/** Service for organizations */
@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** List organizations for a user */
  async listForUser(userId: string): Promise<UserOrganization[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, organization: { deletedAt: null } },
      select: { role: true, organization: { select: { id: true, name: true } } },
      orderBy: { organization: { name: 'asc' } },
    })
    return memberships.map(({ role, organization }) => ({ id: organization.id, name: organization.name, role }))
  }
}
