import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common'
import type { AdminOrganizationsPageResponse, UserOrganization } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import { QueryAdminOrganizationsDto } from '../access-control/dto/query-admin-organizations.dto'
import { Prisma } from '../../generated/prisma/client'
import { AppError } from '../../common/errors/app-error'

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
					{ memberships : {some : {role : 'owner' , user : {name : {contains : search_trim , mode : 'insensitive'}} } }},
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

	// ── Weekly Usage Helper ──────────────────────────────────────────────────────
	getLast6Weeks()
	{
		const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000 // week to ms
		const now = Date.now()
		return Array.from({ length: 6 }, (_, i) => {
		const weeksAgo = 5 - i // 5 , 4 , 3 ... 0
			return {
			label: `W${i + 1}`,
			start: new Date(now - (weeksAgo + 1) * ONE_WEEK_MS),
			end: new Date(now - weeksAgo * ONE_WEEK_MS),
			}
		})
}

	async getAdminOrganizationDetail(orgId : string)
	{
		const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
		const weeks = this.getLast6Weeks()

		const [org, attempts30d, alerts30d, cancelledAttempts , ...weeksUsage] = await Promise.all([
				this.prisma.organization.findUnique({
					where: { id: orgId, deletedAt: null },
					select: {
						id: true,
						name: true,
						status: true,
						createdAt: true,
						suspendedAt: true,
						suspendReason: true,
						_count: {
						select: {
							memberships: true,
							exams: true,
						},
						},
						memberships: {
						orderBy: { createdAt: 'asc' },
						select: {
							id: true,
							role: true,
							user: {
							select: {
								id: true,
								name: true,
								email: true,
								createdAt : true,
							},
							},
						},
						},
						exams: {
						take: 5,
						orderBy: { createdAt: 'desc' },
						select: {
							id: true,
							title: true,
							status: true,
							createdAt: true,
						},
						},
					},
					}),

					 // 2. Attempts in the last 30 days for this organization
					this.prisma.attempt.count({
							where: {
									exam: { organizationId: orgId },
									createdAt: { gte: thirtyDaysAgo },
							},
					}),

					  // 3. Security alerts in the last 30 days
					this.prisma.integrityEvent.count({
					where: {
						attempt: { exam: { organizationId: orgId } },
						receivedAt: { gte: thirtyDaysAgo },
					},
					}),

					 // 4. Cancelled attempts
					this.prisma.attemptResult.count({
							where: {
								exam: { organizationId: orgId },
								cancelled: true,
							},
							}),
					...weeks.map((wk) =>
								this.prisma.attempt.count(
									{
										where : {
											exam : {organizationId : orgId},
											createdAt : {gte : wk.start, lte : wk.end}
										}
									})
							)
					])

		if (!org)
			throw new AppError(HttpStatus.NOT_FOUND , 'NOT_FOUND' , 'Organization not found')

		// Find the owner from memberships
  			const ownerMembership = org.memberships.find((m) => m.role === 'owner');

			const usage = weeks.map((w, index) => ({
				k: w.label,
				v: weeksUsage[index],
			}))

			  return  {
						id: org.id,
						name: org.name,
						owner: ownerMembership?.user.name ?? 'No Owner',
						ownerCreatedAt : ownerMembership?.user.createdAt.toISOString() ?? null,
						status: org.status,
						createdAt: org.createdAt.toISOString(),
						suspendedAt: org.suspendedAt?.toISOString() ?? null,
						suspendReason: org.suspendReason ?? null,
						membersCount: org._count.memberships,
						examsCount: org._count.exams,
						attempts30d,
						alerts30d,
						cancelledAttempts,
						usage, 
						members: org.memberships.map((m) => ({
						id: m.user.id,
						name: m.user.name,
						email: m.user.email,
						role: m.role === 'owner' ? ('Owner' as const) : ('Member' as const),
						})),
						recentExams: org.exams.map((e) => ({
						id: e.id,
						title: e.title,
						status: e.status,
						createdAt: e.createdAt.toISOString(),
					})),

					}
}







}
