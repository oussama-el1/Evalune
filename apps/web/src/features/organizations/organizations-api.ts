import type {
  CreateOrganizationRequest,
  InviteTeachersResult,
  Organization,
  OrganizationMembers,
  UserOrganization,
} from '@evalune/contracts'
import { api } from '@/lib/api'

const base = (organizationId: string) => `/organizations/${organizationId}`

/** The organization routes. */
export const organizationsApi = {
  get: (organizationId: string, signal?: AbortSignal) => api<Organization>(base(organizationId), { signal }),
  create: (body: CreateOrganizationRequest) => api<Organization>('/organizations', { method: 'POST', body }),
  acceptInvitation: (token: string) =>
    api<UserOrganization>('/organization-invitations/accept', { method: 'POST', body: { token } }),

  rename: (organizationId: string, name: string) =>
    api<Organization>(base(organizationId), { method: 'PATCH', body: { name } }),
  delete: (organizationId: string) => api(base(organizationId), { method: 'DELETE' }),

  members: (organizationId: string) => api<OrganizationMembers>(`${base(organizationId)}/members`),
  invite: (organizationId: string, emails: string[]) =>
    api<InviteTeachersResult>(`${base(organizationId)}/member-invitations`, { method: 'POST', body: { emails } }),
  inviteContacts: (organizationId: string, userIds: string[]) =>
    api<InviteTeachersResult>(`${base(organizationId)}/member-invitations/contacts`, { method: 'POST', body: { userIds } }),
  revokeInvitation: (organizationId: string, invitationId: string) =>
    api(`${base(organizationId)}/member-invitations/${invitationId}`, { method: 'DELETE' }),
  transferOwnership: (organizationId: string, membershipId: string) =>
    api(`${base(organizationId)}/transfer-ownership`, { method: 'POST', body: { membershipId } }),
  removeMember: (organizationId: string, membershipId: string) =>
    api(`${base(organizationId)}/members/${membershipId}`, { method: 'DELETE' }),
}
