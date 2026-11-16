import type { CurrentUser, UpdateProfileRequest } from '@evalune/contracts'
import { api } from '@/lib/api'

/** The profile routes. */
export const accountApi = {
  updateProfile: (body: UpdateProfileRequest) => api<CurrentUser>('/users/me', { method: 'PATCH', body }),
  setAvatar: (fileId: string) => api<CurrentUser>('/users/me/avatar', { method: 'PUT', body: { fileId } }),
  removeAvatar: () => api<CurrentUser>('/users/me/avatar', { method: 'DELETE' }),
}
