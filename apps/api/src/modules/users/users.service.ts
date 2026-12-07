import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { isUniqueViolation } from '../../prisma/prisma-errors'
import { PrismaService } from '../../prisma/prisma.service'
import { FilesService } from '../files/files.service'
import { normalizeEmail } from './email'
import { currentUserSelect, summarySelect, toCurrentUser, type CurrentUserRow, type SummaryRow } from './users.mapper'
import type { AccessProfile, FirstAdminOutcome, LoginCandidate, NewUser, UserSummaryWithEmail } from './users.types'
import { QueryAdminUsersDto } from '../access-control/dto/query-admin-users.dto'
import { Prisma } from '../../generated/prisma/client'
import { AuditService } from '../access-control/audit.service'
import { PatchAdminUserDto } from '../access-control/dto/patch-admin-user.dto'
import { error } from 'console'
import type { AdminUserDetailResponse, CurrentUser ,  AdminUsersPageResponse, PlatformRole, AdminDeleteUserResponse } from '@evalune/contracts'
import { AdminUsersService } from './admin-users.services'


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

  /** True when an active, not deleted admin can sign in. */
  async hasActiveAdmin(): Promise<boolean> {
    const admin = await this.prisma.user.findFirst({
      where: { role: 'admin', status: 'active', deletedAt: null },
      select: { id: true },
    })
    return admin !== null
  }

  /**
   * Creates the platform's first admin from the server settings (A52): only while no active admin exists,
   * and never by promoting an existing account. The account is verified and onboarded.
   */
  async createFirstAdmin(data: NewUser): Promise<FirstAdminOutcome> {
    const email = normalizeEmail(data.email)
    try {
      return await this.prisma.$transaction(async (tx) => {
        const admin = await tx.user.findFirst({ where: { role: 'admin', status: 'active', deletedAt: null }, select: { id: true } })
        if (admin) return 'admin_exists'
        const taken = await tx.user.findUnique({ where: { email }, select: { id: true } })
        if (taken) return 'email_taken'

        const now = new Date()
        const created = await tx.user.create({
          data: { ...data, email, role: 'admin', status: 'active', emailVerifiedAt: now, onboardedAt: now },
          select: { id: true },
        })
        await this.auditservice.record(tx, {
          actorId: created.id, action: 'user.first_admin_created', targetType: 'user', targetId: created.id,
          details: { source: 'ADMIN_EMAIL' },
        })
        return 'created'
      })
    } catch (error) {
      if (isUniqueViolation(error)) return 'email_taken'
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

  async hasPassword(userId: string): Promise<boolean> {
    const row = await this.prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } })
    return !!row?.passwordHash
  }

  async setPasswordHash(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash }, select: { id: true } })
  }

  async replacePendingRegistration(userId: string, data: { name: string; passwordHash: string }): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({ where: { id: userId, emailVerifiedAt: null }, data })
    return count === 1
  }

  async createFromOAuth(tx: Prisma.TransactionClient, data: { email: string; name: string }): Promise<string> {
    const row = await tx.user.create({
      data: { email: normalizeEmail(data.email), name: data.name, passwordHash: null, emailVerifiedAt: new Date() },
      select: { id: true },
    })
    return row.id
  }

  async takeOverUnverified(tx: Prisma.TransactionClient, userId: string, name: string): Promise<boolean> {
    const { count } = await tx.user.updateMany({
      where: { id: userId, emailVerifiedAt: null, deletedAt: null },
      data: { name, passwordHash: null, emailVerifiedAt: new Date() },
    })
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

  async onboardAsStudent(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    await tx.user.updateMany({
      where: { id: userId, onboardedAt: null },
      data: { role: 'student', onboardedAt: new Date() },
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

  async importAvatar(userId: string, bytes: Buffer, originalName: string): Promise<void> {
    const fileId = await this.files.importAvatar(userId, bytes, originalName)
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, deletedAt: null, avatarFileId: null },
      data: { avatarFileId: fileId },
    })
    if (count === 0) await this.discardFile(userId, fileId)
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
  async getSummaries(userIds: string[], tx?: Prisma.TransactionClient): Promise<UserSummaryWithEmail[]> {
    if (userIds.length === 0) return []

    const rows = await (tx ?? this.prisma).user.findMany({
      where: { id: { in: userIds } },
      select: summarySelect,
    })
    return rows.map((row) => this.toSummary(row))
  }

  /** Platform statistics: accounts created in the range, and how many existed before it. Deleted ones left out. */
  async listCreatedBetween(range: { from: Date; until: Date }): Promise<{ created: { createdAt: Date; role: PlatformRole }[]; before: number }> {
    const [created, before] = await Promise.all([
      this.prisma.user.findMany({ where: { deletedAt: null, createdAt: { gte: range.from, lt: range.until } }, select: { createdAt: true, role: true } }),
      this.prisma.user.count({ where: { deletedAt: null, createdAt: { lt: range.from } } }),
    ])
    return { created, before }
  }

  /** Owner-name matches for administrative Exam search. Includes historical owners. */
  async findIdsByName(search: string): Promise<string[]> {
    const name = search.trim()
    if (!name) return []
    const users = await this.prisma.user.findMany({
      where: { name: { contains: name.replace(/[\\%_]/g, character => '\\' + character), mode: 'insensitive' } }, select: { id: true },
    })
    return users.map(user => user.id)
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
  public avatarUrl(fileId: string | null): string | null {
    return fileId ? this.files.getDownloadUrl(fileId) : null
  }

  public async avatarFileId(userId: string): Promise<string | null> {
    const row = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarFileId: true } })
    return row?.avatarFileId ?? null
  }

  public async discardFile(userId: string, fileId: string): Promise<void> {
    try {
      await this.files.delete(userId, fileId)
    } catch (error) {
      this.logger.warn(`Old avatar ${fileId} of user ${userId} was not deleted: ${error instanceof Error ? error.message : error}`)
    }
  }

async delete(userId: string): Promise<AdminDeleteUserResponse>
  {
    await this.requireUser(userId); // modified by delyassss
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
      this.prisma.oAuthIdentity.deleteMany({ where: { userId } }),
    ])
    // The avatar is a photo of the person: it must not outlive the anonymized account (same path as removeAvatar).
    if (previousAvatar) await this.discardFile(userId, previousAvatar)
    return { id : userId , deletedAt : now.toISOString() }
  }
}
