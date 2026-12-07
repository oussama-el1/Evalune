import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common'
import { isEmail } from 'class-validator'
import { UsersService } from '../users/users.service'
import { hasAcceptableLength, isCommonPassword, PasswordPolicy } from './password/password-policy'
import { PasswordService } from './password/password.service'

interface FirstAdminSettings {
  email: string
  password: string
  name: string
}

const DEFAULT_NAME = 'Platform Admin'
const NAME_MAX_LENGTH = 100

/**
 * A52: on a fresh install, creates the first admin from ADMIN_EMAIL, ADMIN_PASSWORD and ADMIN_NAME.
 * It does nothing once an active admin exists, so the settings never reset a password or promote an account.
 * A problem is logged and the API still starts.
 */
@Injectable()
export class FirstAdminService implements OnApplicationBootstrap {
  private readonly logger = new Logger(FirstAdminService.name)

  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.ensureFirstAdmin()
    } catch (error) {
      this.logger.error('Could not create the first admin.', error instanceof Error ? error.stack : String(error))
    }
  }

  private async ensureFirstAdmin(): Promise<void> {
    if (await this.users.hasActiveAdmin()) return

    const settings = readSettings()
    if (!settings) {
      this.logger.warn('No admin account exists. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart the API to create one.')
      return
    }
    const problem = settingsProblem(settings)
    if (problem) {
      this.logger.error(`The first admin was not created: ${problem}`)
      return
    }

    const passwordHash = await this.passwords.hash(settings.password)
    const outcome = await this.users.createFirstAdmin({ email: settings.email, name: settings.name, passwordHash })
    if (outcome === 'created') this.logger.log(`Created the first admin account ${settings.email}.`)
    if (outcome === 'email_taken') {
      this.logger.error('The first admin was not created: ADMIN_EMAIL already belongs to an account, which is never promoted.')
    }
  }
}

function readSettings(): FirstAdminSettings | null {
  const email = process.env.ADMIN_EMAIL?.trim() ?? ''
  const password = process.env.ADMIN_PASSWORD ?? ''
  if (!email || !password) return null
  return { email, password, name: process.env.ADMIN_NAME?.trim() || DEFAULT_NAME }
}

/** The same rules as sign-up, plus a refusal of the .env.example placeholder. */
function settingsProblem({ email, password, name }: FirstAdminSettings): string | null {
  if (!isEmail(email)) return 'ADMIN_EMAIL is not a valid email address.'
  if (password.startsWith('CHANGE_ME')) return 'ADMIN_PASSWORD still has the .env.example placeholder.'
  if (!hasAcceptableLength(password)) {
    return `ADMIN_PASSWORD must have ${PasswordPolicy.minLength} to ${PasswordPolicy.maxLength} characters.`
  }
  if (isCommonPassword(password)) return 'ADMIN_PASSWORD is a commonly used password.'
  if (name.length > NAME_MAX_LENGTH) return `ADMIN_NAME must have ${NAME_MAX_LENGTH} characters at most.`
  return null
}
