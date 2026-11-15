import { Injectable } from '@nestjs/common'
import type { AdminOrganizationsPageResponse, UserOrganization } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import { QueryAdminOrganizationsDto } from '../access-control/dto/query-admin-organizations.dto'
import { Prisma } from '../../generated/prisma/client'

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






	// added by delyasss
	async adminListOrganization(query: QueryAdminOrganizationsDto): Promise<AdminOrganizationsPageResponse>
	{
			const where : Prisma.OrganizationWhereInput = {}
			where.deletedAt = null;
			const skip = (query.page - 1) * query.pageSize

			if (query.status) {
 				 where.status = query.status
				}

			const search_trim = query.q?.trim()
			if (search_trim)
			{
				where.OR = [
					{ name : { contains: search_trim , mode : 'insensitive'}},
					{ memberships : {some : {role : 'owner' , user : {name : {contains : search_trim , mode : 'insensitive'} }} }},
				]
			}

			const [organ , total] = await  Promise.all(
				[
							this.prisma.organization.findMany(
						{
							where,
							skip,
							take : query.pageSize,
							orderBy : {createdAt : 'desc'},
							select :
							{
								id : true,
								name: true,
								status: true,
								createdAt: true,
								memberships :
								{
									where :  { role : 'owner'},
									select : { user : {select : {name : true} } }
								},
								_count: { //_count is a built-in Prisma feature that tells the database to run the SQL COUNT() function.
								select: {
									memberships: true,
									exams: true,
								},
							},

							}
						}
					),

				this.prisma.organization.count({where})
				])

			const items = organ.map((org) => ({
      id: org.id,
      name: org.name,
      owner: org.memberships[0]?.user.name ?? 'No Owner',
      members: org._count.memberships,
      exams: org._count.exams,
      status: org.status,
      createdAt: org.createdAt.toISOString(),
    }))

		return {items , meta : {page : query.page , pageSize : query.pageSize , total , pageCount :  Math.ceil(total / query.pageSize) || 1} }


	}
}
