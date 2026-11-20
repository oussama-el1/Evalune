import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { isUniqueViolation } from '../../prisma/prisma-errors'
import { PrismaService } from '../../prisma/prisma.service'
import { FilesService } from '../files/files.service'
import { normalizeEmail } from './email'
import { currentUserSelect, summarySelect, toCurrentUser, type CurrentUserRow, type SummaryRow } from './users.mapper'
import type { AccessProfile, LoginCandidate, NewUser, UserSummaryWithEmail } from './users.types'
import { QueryAdminUsersDto } from '../access-control/dto/query-admin-users.dto'
import { Prisma } from '../../generated/prisma/client'
import { AuditService } from '../access-control/audit.service'
import { PatchAdminUserDto } from '../access-control/dto/patch-admin-user.dto'
import { error } from 'console'
import type { AdminUserDetailResponse, CurrentUser ,  AdminUsersPageResponse, PlatformRole, AdminDeleteUserResponse } from '@evalune/contracts'


/** Service for users */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name)
  constructor(private readonly prisma: PrismaService , private readonly auditservice : AuditService, private readonly files: FilesService) {}

  /** New account */
  async create(data: NewUser): Promise<CurrentUser> {
    try {
      const row = await this.prisma.user.create({
        data: { ...data, email: normalizeEmail(data.email) },
        select: currentUserSelect,
      })
      return this.toUser(row)
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(HttpStatus.CONFLICT, 'EMAIL_TAKEN', 'An account already uses this email.')
      }
      throw error
    }
  }

  /** Find user for login */
  async findForLogin(email: string): Promise<LoginCandidate | null> {
    const row = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { id: true, passwordHash: true, status: true, emailVerifiedAt: true, deletedAt: true },
    })
    if (!row) return null
    return {
      id: row.id,
      passwordHash: row.passwordHash,
      status: row.status,
      emailVerified: row.emailVerifiedAt !== null,
      deleted: row.deletedAt !== null,
    }
  }

  async setPasswordHash(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash }, select: { id: true } })
  }

  async replacePendingRegistration(userId: string, data: { name: string; passwordHash: string }): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({ where: { id: userId, emailVerifiedAt: null }, data })
    return count === 1
  }

  async markEmailVerified(userId: string): Promise<void> {
    await this.prisma.user.updateMany({ where: { id: userId, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } })
  }

  async completeOnboarding(userId: string, choice: { role: 'teacher' | 'student'; name?: string }): Promise<CurrentUser> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, onboardedAt: null },
      data: { role: choice.role, onboardedAt: new Date(), ...(choice.name !== undefined && { name: choice.name }) },
    })
    if (count === 0) {
      throw new AppError(HttpStatus.CONFLICT, 'ALREADY_ONBOARDED', 'You have already chosen your role.')
    }
    return this.requireUser(userId)
  }

  async onboardAsTeacher(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    await tx.user.updateMany({
      where: { id: userId, onboardedAt: null },
      data: { role: 'teacher', onboardedAt: new Date() },
    })
  }

  async getCurrentUser(userId: string): Promise<CurrentUser | null> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: currentUserSelect,
    })
    return row ? this.toUser(row) : null
  }

  async requireUser(userId: string): Promise<CurrentUser> {
    const user = await this.getCurrentUser(userId)
    if (!user) throw new AppError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'This account no longer exists.')
    return user
  }

  async updateProfile(userId: string, data: { name: string }): Promise<CurrentUser> {
    await this.prisma.user.updateMany({ where: { id: userId, deletedAt: null }, data: { name: data.name } })
    return this.requireUser(userId)
  }

  async setAvatar(userId: string, fileId: string): Promise<CurrentUser> {
    await this.files.assertUsable(fileId, userId, 'avatar')
    const previous = await this.avatarFileId(userId)
    if (previous !== fileId) {
      await this.prisma.user.updateMany({ where: { id: userId, deletedAt: null }, data: { avatarFileId: fileId } })
      if (previous) await this.discardFile(userId, previous)
    }
    return this.requireUser(userId)
  }

  async removeAvatar(userId: string): Promise<CurrentUser> {
    const previous = await this.avatarFileId(userId)
    if (previous) {
      await this.prisma.user.updateMany({ where: { id: userId, deletedAt: null }, data: { avatarFileId: null } })
      await this.discardFile(userId, previous)
    }
    return this.requireUser(userId)
  }

  /** Used by AuthGuard on every request. */
  async getAccessProfile(userId: string): Promise<AccessProfile | null> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true, emailVerifiedAt: true, onboardedAt: true, deletedAt: true },
    })
    if (!row) return null
    return {
      role: row.role,
      status: row.status,
      emailVerified: row.emailVerifiedAt !== null,
      onboarded: row.onboardedAt !== null,
      deleted: row.deletedAt !== null,
    }
  }

  /** Names, emails and avatars of the given users. */
  async getSummaries(userIds: string[]): Promise<UserSummaryWithEmail[]> {
    if (userIds.length === 0) return []

    const rows = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: summarySelect,
    })
    return rows.map((row) => this.toSummary(row))
  }

  /** The account that uses this email */
  async findByEmail(email: string): Promise<UserSummaryWithEmail | null> {
    const row = await this.prisma.user.findFirst({
      where: { email: normalizeEmail(email), deletedAt: null },
      select: summarySelect,
    })
    return row ? this.toSummary(row) : null
  }

  private toSummary(row: SummaryRow): UserSummaryWithEmail {
    return { id: row.id, name: row.name, email: row.email, avatarUrl: this.avatarUrl(row.avatarFileId) }
  }

  private toUser(row: CurrentUserRow): CurrentUser {
    return toCurrentUser(row, this.avatarUrl(row.avatarFileId))
  }

  /** A signed link to the avatar (valid 10 to 20 minutes, F5), or null without one. */
  private avatarUrl(fileId: string | null): string | null {
    return fileId ? this.files.getDownloadUrl(fileId) : null
  }

  private async avatarFileId(userId: string): Promise<string | null> {
    const row = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarFileId: true } })
    return row?.avatarFileId ?? null
  }

  private async discardFile(userId: string, fileId: string): Promise<void> {
    try {
      await this.files.delete(userId, fileId)
    } catch (error) {
      this.logger.warn(`Old avatar ${fileId} of user ${userId} was not deleted: ${error instanceof Error ? error.message : error}`)
    }
  }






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
        orderBy: { [query.sortBy ?? 'name']: query.sortDir },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          lastSeenAt: true,
          createdAt: true,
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
        avatarUrl: this.avatarUrl(u.avatarFileId),
        role: u.role,
        status: u.status,
        // Combine organization names with commas, or '—' if they have none:
        orgs: u.memberships.map((m) => m.organization.name).join(', ') || '—',
        // If they have an OAuth identity use its provider, otherwise they signed up with 'email':
        provider: (u.oauthIdentities[0]?.provider ?? 'email') as 'email' | 'google' | 'forty_two',
        lastSeenAt: u.lastSeenAt ? u.lastSeenAt.toISOString() : null,
        createdAt: u.createdAt.toISOString(),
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

      return {
      id: user.id,
      name: user.name,
      email: user.email,
      avatarUrl: this.avatarUrl(user.avatarFileId),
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
        examsCount: 0, // 0 for now
        since: m.createdAt.toISOString(),
      })),
      activity: []
    }
  }

  async adminUpdate(userId : string , query : PatchAdminUserDto) : Promise<AdminUserDetailResponse>
  {

      await this.adminGet(userId); //adminGet throws 404 if not found

      const data : Prisma.UserUpdateInput = {};

      if (query.email)
          data.email = normalizeEmail(query.email);
      if (query.name)
          data.name = query.name;

      if (Object.keys(data).length > 0)
      {
        try
        {
          await this.prisma.user.update({
            where : { id : userId , deletedAt : null },
            data
          })
        }
        catch (e)
        {
          if (isUniqueViolation(e))
          {
            throw new AppError(HttpStatus.CONFLICT , 'EMAIL_TAKEN', 'An account already uses this email.');
          }
          throw e;
        }
      }
      return await this.adminGet(userId)
  }

  async setRole(userId: string, role: PlatformRole) : Promise<AdminUserDetailResponse>
  {
     await this.adminGet(userId)

     await this.prisma.user.update({
      where : { id : userId , deletedAt : null } ,
      data : { role }
     })
     return await this.adminGet(userId);
  }

  async suspend(userId: string, reason: string): Promise<AdminUserDetailResponse>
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
    async restore(userId: string): Promise<AdminUserDetailResponse>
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

  async delete(userId: string): Promise<AdminDeleteUserResponse>
  {
    await this.adminGet(userId);
    const previousAvatar = await this.avatarFileId(userId)

    const  now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          name: 'Deleted User',
          email: `deleted-${userId}@evalune.deleted`, // according to docs
          passwordHash: null,
          avatarFileId: null,
          deletedAt: now,
        },
      }),
      this.prisma.contact.deleteMany({ where: { OR: [{ userId }, { contactId: userId }] } }),
    ])
    // The avatar is a photo of the person: it must not outlive the anonymized account (same path as removeAvatar).
    if (previousAvatar) await this.discardFile(userId, previousAvatar)
    return { id : userId , deletedAt : now.toISOString() }
  }

}
