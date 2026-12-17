import { HttpStatus, Injectable } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { PrismaService } from '../../prisma/prisma.service'
import { FilesService } from '../files/files.service'
import { AdminUserSortField, QueryAdminUsersDto } from '../access-control/dto/query-admin-users.dto'
import { Prisma } from '../../generated/prisma/client'
import { AuditService } from '../access-control/audit.service'
import { PatchAdminUserDto } from '../access-control/dto/patch-admin-user.dto'
import type { AdminUserDetailResponse, AdminUsersPageResponse, PlatformRole, AdminDeleteUserResponse } from '@evalune/contracts'
import { UsersService } from './users.service'
import { ExamsService } from '../exams/exams.service'


/** Dates sort newest first and names A to Z unless the query says otherwise. */
function adminUserOrder(field: AdminUserSortField, dir?: Prisma.SortOrder): Prisma.UserOrderByWithRelationInput[] {
  const direction = dir ?? (field === 'name' ? 'asc' : 'desc')
  // The id breaks ties, so a row never shows on two pages.
  const tieBreak = { id: direction }
  if (field === 'lastSeenAt') {
    return [{ lastSeenAt: { sort: direction, nulls: 'last' } }, tieBreak]
  }
  return [{ [field]: direction }, tieBreak]
}

/** Service for users */
@Injectable()
export class AdminUsersService
{
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditservice: AuditService,
    private readonly userService: UsersService,
    private readonly exams: ExamsService,
  ) {}

async adminSearch(query: QueryAdminUsersDto): Promise<AdminUsersPageResponse>
  {
    const where : Prisma.UserWhereInput = {}

    where.deletedAt = null;

    if (query.q)
    {
        where.OR = [

          { name: { contains: query.q, mode: 'insensitive' } },
          { email: { contains: query.q, mode: 'insensitive' } }

      ]
    }
    if (query.role)
    {
      where.role = query.role
    }
    if (query.status)
        where.status = query.status;

    if (query.emailVerified !== undefined)
        where.emailVerifiedAt = query.emailVerified ? {not : null} : null;

     if (query.provider)
      {
        where.oauthIdentities =
        query.provider === 'email' ? { none: {} }: { some: { provider: query.provider } }
      }
          const skip = (query.page - 1) * query.pageSize

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: query.pageSize,
        orderBy: adminUserOrder(query.sortBy, query.sortDir),
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          lastSeenAt: true,
          createdAt: true,
          emailVerifiedAt: true,
          avatarFileId: true,
          memberships: {
            select: { organization: { select: { name: true } } },
          },
          oauthIdentities: {
            select: { provider: true },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ])

      const items = rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        avatarUrl: this.userService.avatarUrl(u.avatarFileId),
        role: u.role,
        status: u.status,
        // Combine organization names with commas, or '—' if they have none:
        orgs: u.memberships.map((m) => m.organization.name).join(', ') || '—',
        // If they have an OAuth identity use its provider, otherwise they signed up with 'email':
        provider: (u.oauthIdentities[0]?.provider ?? 'email') as 'email' | 'google' | 'forty_two',
        lastSeenAt: u.lastSeenAt ? u.lastSeenAt.toISOString() : null,
        createdAt: u.createdAt.toISOString(),
        emailVerified: u.emailVerifiedAt !== null,
      }))

    return {
      items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        pageCount: Math.ceil(total / query.pageSize) || 1,
      },
    }
  }

  async adminGet(userId: string) : Promise<AdminUserDetailResponse>
  {
    const user = await this.prisma.user.findUnique({
      where :
      {
        id : userId,
        deletedAt : null
      },
      select :
      {
            id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        lastSeenAt: true,
        suspendedAt: true,
        suspendReason: true,
        createdAt: true,
        avatarFileId: true,
        oauthIdentities :
        {
          select : {
            provider : true
          }
        },
        memberships :
        {
          select :
          {
            organizationId : true ,
            role : true ,
            createdAt : true ,
            organization :
            {
              select : {
                name : true
              }
            }
          }
        }
      }
    })
      if (!user)
      {
        throw new AppError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User not found.')
      }
      const examCounts = await this.exams.countOwnedByOrganization(user.id, user.memberships.map((m) => m.organizationId))

      return {
      id: user.id,
      name: user.name,
      email: user.email,
      avatarUrl: this.userService.avatarUrl(user.avatarFileId),
      role: user.role,
      status: user.status,
      // If they have an OAuth identity use it, else 'email':
      provider: (user.oauthIdentities[0]?.provider ?? 'email') as 'email' | 'google' | 'forty_two',
      // Boolean: true if date is present, false if null:
      emailVerified: user.emailVerifiedAt !== null,
      lastSeenAt: user.lastSeenAt ? user.lastSeenAt.toISOString() : null,
      suspendedAt: user.suspendedAt ? user.suspendedAt.toISOString() : null,
      suspendReason: user.suspendReason,
      createdAt: user.createdAt.toISOString(),
      memberships: user.memberships.map((m) => ({
        organizationId: m.organizationId,
        organizationName: m.organization.name,
        role: m.role,
        examsCount: examCounts.get(m.organizationId) ?? 0,
        since: m.createdAt.toISOString(),
      })),
      activity: []
    }
  }

  async adminUpdate(userId : string , query : PatchAdminUserDto) : Promise<AdminUserDetailResponse>
  {

      await this.adminGet(userId); //adminGet throws 404 if not found

      if (query.name)
      {
        await this.prisma.user.update({
          where : { id : userId , deletedAt : null },
          data : { name : query.name }
        })
      }
      return await this.adminGet(userId)
  }

  async adminsetRole(userId: string, role: PlatformRole) : Promise<AdminUserDetailResponse>
  {
     await this.adminGet(userId)

     await this.prisma.$transaction([
      this.prisma.user.update({
        where : { id : userId , deletedAt : null } ,
        data : { role }
      }),
      this.prisma.user.updateMany({
        where : { id : userId , onboardedAt : null } ,
        data : { onboardedAt : new Date() }
      }),
     ])
     return await this.adminGet(userId);
  }

  async adminsuspend(userId: string, reason: string): Promise<AdminUserDetailResponse>
  {
    await this.adminGet(userId) // Throws 404 if not found
    await this.prisma.user.update({
      where: { id: userId, deletedAt: null },
      data: {
        status: 'suspended',
        suspendedAt: new Date(),
        suspendReason: reason,
      },
    })
    return await this.adminGet(userId)
  }
    async adminrestore(userId: string): Promise<AdminUserDetailResponse>
    {
      await this.adminGet(userId) // Throws 404 if not found
      await this.prisma.user.update(
        {
          where : {id : userId , deletedAt : null},
          data : {
            status : 'active',
            suspendedAt: null,
            suspendReason: null,
          }
        }
      )
      return await this.adminGet(userId);
  }

  async admindelete(userId: string): Promise<AdminDeleteUserResponse>
  {
    await this.adminGet(userId);
    const previousAvatar = await this.userService.avatarFileId(userId)

    const  now = new Date();
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        name: 'Deleted User',
        email: `deleted-${userId}@evalune.deleted`, // according to docs
        passwordHash: null,
        avatarFileId: null,
        deletedAt: now,
      },
    })
    // The avatar is a photo of the person: it must not outlive the anonymized account (same path as removeAvatar).
    if (previousAvatar) await this.userService.discardFile(userId, previousAvatar)
    return { id : userId , deletedAt : now.toISOString() }
  }

}
