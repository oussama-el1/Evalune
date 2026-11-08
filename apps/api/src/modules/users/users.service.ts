import { HttpStatus, Injectable } from '@nestjs/common'
import type { CurrentUser } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { isUniqueViolation } from '../../prisma/prisma-errors'
import { PrismaService } from '../../prisma/prisma.service'
import { normalizeEmail } from './email'
import { currentUserSelect, toCurrentUser } from './users.mapper'
import type { AccessProfile, LoginCandidate, NewUser } from './users.types'

/** Service for users */ 
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** New account */
  async create(data: NewUser): Promise<CurrentUser> {
    try {
      const row = await this.prisma.user.create({
        data: { ...data, email: normalizeEmail(data.email) },
        select: currentUserSelect,
      })
      return toCurrentUser(row)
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
    const user = await this.getCurrentUser(userId)
    if (!user) throw new AppError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'This account no longer exists.')
    return user
  }

  /** Signed-in user */
  async getCurrentUser(userId: string): Promise<CurrentUser | null> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: currentUserSelect,
    })
    return row ? toCurrentUser(row) : null
  }

  /** User by AuthGuard on every request. */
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
}
