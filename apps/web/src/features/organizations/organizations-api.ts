import type { CreateOrganizationRequest, Organization, UserOrganization } from '@evalune/contracts'
import { api } from '@/lib/api'

export const organizationsApi = {
  create: (body: CreateOrganizationRequest) => api<Organization>('/organizations', { method: 'POST', body }),
  acceptInvitation: (token: string) =>
    api<UserOrganization>('/organization-invitations/accept', { method: 'POST', body: { token } }),
}
