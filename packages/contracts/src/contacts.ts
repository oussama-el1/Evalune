// Contacts and presence

import type { UserSummary } from './accounts'

export const ContactStatus = {
  pending: 'pending',
  accepted: 'accepted',
} as const
export type ContactStatus = (typeof ContactStatus)[keyof typeof ContactStatus]

export const ContactRelation = {
  none: 'none',
  sent: 'sent',
  incoming: 'incoming',
  contact: 'contact',
} as const
export type ContactRelation = (typeof ContactRelation)[keyof typeof ContactRelation]

export const ContactRequestDirection = {
  incoming: 'incoming',
  sent: 'sent',
} as const
export type ContactRequestDirection = (typeof ContactRequestDirection)[keyof typeof ContactRequestDirection]

export const UserSearchPolicy = {
  minLength: 3,
  maxLength: 254,
  maxResults: 20,
} as const

export const CONTACTS_PAGE_SIZE = 25

/** `GET /users/search` */
export interface ContactCandidate {
  user: UserSummary
  relation: ContactRelation
}

export interface ContactCandidateList {
  items: ContactCandidate[]
}

export interface Contact {
  user: UserSummary
  online: boolean
  lastSeenAt: string | null
  createdAt: string
}

export interface ContactPage {
  items: Contact[]
  nextCursor: string | null
}

/** `GET /contacts/requests` */
export interface ContactRequest {
  user: UserSummary
  direction: ContactRequestDirection
  createdAt: string
}

export interface ContactRequestPage {
  items: ContactRequest[]
  nextCursor: string | null
}

export interface SendContactRequest {
  userId: string
}

export type ContactRoleFilter = 'student' | 'teacher'

export interface InviteContactsRequest {
  userIds: string[]
}

export interface PresenceUpdate {
  userId: string
  online: boolean
  lastSeenAt: string | null
}
