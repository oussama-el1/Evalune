import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PasswordPolicy as ContractPasswordPolicy } from '@evalune/contracts'

/**
 * Decision F1 (OWASP Authentication, NIST SP 800-63B): long passwords, any characters, no
 * "digit + upper + lower" rules, and no password from a list of commonly used ones.
 *
 * The API can only import *types* from @evalune/contracts (the package is TypeScript source that
 * Node can't load at runtime), so the numbers are repeated here. `satisfies typeof …` makes
 * `pnpm typecheck` fail as soon as they differ from the contract the web app uses.
 */
export const PasswordPolicy = { minLength: 15, maxLength: 128 } as const satisfies typeof ContractPasswordPolicy

/**
 * Lower-cased entries of 15-128 characters from SecLists `xato-net-10-million-passwords-1000000.txt`
 * (MIT licence, github.com/danielmiessler/SecLists). Shorter entries are left out: the length rule
 * refuses them anyway. Copied next to the compiled file by nest-cli.json "assets".
 */
const COMMON_PASSWORDS = new Set(
  readFileSync(join(__dirname, 'common-passwords.txt'), 'utf8').split('\n').filter(Boolean),
)

export function normalizePassword(password: string): string {
  return password.normalize('NFKC')
}

export function passwordLength(password: string): number {
  return [...normalizePassword(password)].length
}

export function hasAcceptableLength(password: string): boolean {
  const length = passwordLength(password)
  return length >= PasswordPolicy.minLength && length <= PasswordPolicy.maxLength
}

export function isCommonPassword(password: string): boolean {
  return COMMON_PASSWORDS.has(normalizePassword(password).toLowerCase())
}
