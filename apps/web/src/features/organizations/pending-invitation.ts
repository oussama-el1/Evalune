const KEY = 'evalune.organization-invitation'

export function rememberInvitationToken(token: string): void {
  try {
    sessionStorage.setItem(KEY, token)
  } catch {
  }
}

export function rememberedInvitationToken(): string | null {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function forgetInvitationToken(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
  }
}
