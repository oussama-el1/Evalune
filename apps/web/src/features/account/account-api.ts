import type { CurrentUser, OAuthProviderSegment, SignInMethods, UpdateProfileRequest } from '@evalune/contracts'
import { api } from '@/lib/api'

/** The profile routes. */
export const accountApi = {
  updateProfile: (body: UpdateProfileRequest) => api<CurrentUser>('/users/me', { method: 'PATCH', body }),
  setAvatar: (fileId: string) => api<CurrentUser>('/users/me/avatar', { method: 'PUT', body: { fileId } }),
  removeAvatar: () => api<CurrentUser>('/users/me/avatar', { method: 'DELETE' }),
  /** 200 · 401 */
  signInMethods: () => api<SignInMethods>('/auth/sign-in-methods'),
  /** 200 · 404 · 409 OAUTH_LAST_SIGN_IN_METHOD */
  unlinkProvider: (segment: OAuthProviderSegment) => api<SignInMethods>(`/auth/oauth/${segment}/link`, { method: 'DELETE' }),
}
