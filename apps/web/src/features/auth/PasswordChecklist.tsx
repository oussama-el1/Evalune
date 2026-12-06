import type { ReactNode } from 'react'
import { PasswordPolicy } from '@evalune/contracts'
import { cx, Icon } from '@evalune/ui'

/** Characters as people count them (an emoji is one), like the API (API piece 4). */
export const passwordLength = (password: string) => [...password.normalize('NFKC')].length

/** F1: 15 to 128 characters. */
export const passwordLengthOk = (password: string) => {
  const length = passwordLength(password)
  return length >= PasswordPolicy.minLength && length <= PasswordPolicy.maxLength
}

export const PASSWORD_LENGTH_MESSAGE = `Use between ${PasswordPolicy.minLength} and ${PasswordPolicy.maxLength} characters.`

/** True when the API refused the password as commonly used (its 422 message). */
export const isTooCommon = (messages?: string[]) => messages?.some((message) => message.includes('too common')) ?? false

type RuleStatus = 'met' | 'unmet' | 'failed' | 'unknown'

const RULE_LOOK: Record<RuleStatus, { color: string; icon: 'check' | 'x' | 'info'; spoken: string }> = {
  met: { color: 'text-leaf', icon: 'check', spoken: 'met' },
  unmet: { color: 'text-muted', icon: 'x', spoken: 'not met yet' },
  failed: { color: 'text-oxide', icon: 'x', spoken: 'not met' },
  unknown: { color: 'text-muted', icon: 'info', spoken: 'checked when you submit' },
}

/**
 * The live password rules under a new-password field (sign-up, reset). Decision D2: the length is
 * checked as you type; "commonly used" is only known after the API answers (the list is server-side).
 * Not yet met is grey (not an error while typing); red only when the API refused the password.
 */
export function PasswordChecklist({ password, tooCommon }: { password: string; tooCommon: boolean }) {
  return (
    <ul className="mt-1 grid gap-1">
      <Rule status={passwordLengthOk(password) ? 'met' : 'unmet'}>
        {PasswordPolicy.minLength} to {PasswordPolicy.maxLength} characters
      </Rule>
      <Rule status={tooCommon ? 'failed' : 'unknown'}>Not a commonly used password</Rule>
    </ul>
  )
}

function Rule({ status, children }: { status: RuleStatus; children: ReactNode }) {
  const look = RULE_LOOK[status]
  return (
    <li className={cx('flex items-center gap-1.5 text-meta', look.color)}>
      <Icon name={look.icon} size={13} />
      {children}
      <span className="sr-only">, {look.spoken}</span>
    </li>
  )
}
