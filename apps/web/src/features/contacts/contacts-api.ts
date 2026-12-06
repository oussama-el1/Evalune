import type {
  Contact,
  ContactCandidateList,
  ContactPage,
  ContactRequest,
  ContactRequestDirection,
  ContactRequestPage,
  ContactRoleFilter,
} from '@evalune/contracts'
import { api } from '@/lib/api'

const person = (userId: string) => encodeURIComponent(userId)

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value) query.set(key, value)
  }
  const text = query.toString()
  return text ? `${path}?${text}` : path
}

export const contactsApi = {
  search: (query: string) => api<ContactCandidateList>(withQuery('/users/search', { query })),

  list: ({ query, role, cursor }: { query?: string; role?: ContactRoleFilter; cursor?: string } = {}) =>
    api<ContactPage>(withQuery('/contacts', { query, role, cursor })),

  listRequests: (direction: ContactRequestDirection, cursor?: string) =>
    api<ContactRequestPage>(withQuery('/contacts/requests', { direction, cursor })),

  send: (userId: string) => api<ContactRequest>('/contacts', { method: 'POST', body: { userId } }),

  accept: (userId: string) => api<Contact>(`/contacts/requests/${person(userId)}/accept`, { method: 'POST' }),

  decline: (userId: string) => api(`/contacts/requests/${person(userId)}/decline`, { method: 'POST' }),

  cancel: (userId: string) => api(`/contacts/requests/${person(userId)}`, { method: 'DELETE' }),

  remove: (userId: string) => api(`/contacts/${person(userId)}`, { method: 'DELETE' }),
}
