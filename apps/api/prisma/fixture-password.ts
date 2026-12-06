import { PasswordService } from '../src/modules/auth/password/password.service'

export function hashFixturePassword(): Promise<string> {
  const password = process.env.EVALUNE_FIXTURE_PASSWORD
  if (!password?.trim()) {
    throw new Error('Set EVALUNE_FIXTURE_PASSWORD in apps/api/.env before creating demo accounts.')
  }
  return new PasswordService().hash(password)
}
