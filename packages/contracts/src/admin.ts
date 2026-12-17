import type { PlatformRole, UserStatus } from './accounts'
import type { MembershipRole, OrganizationStatus } from './organizations'
import type { ExamStatus, ExamType } from './exams'
import type { IntegrityCaseSource, IntegrityCaseStatus } from './integrity'

export interface PageMeta
{
    page: number, pageSize: number, total: number, pageCount: number
}

export type AdminDashboardRange = '7d' | '30d' | '6m'

export interface PatchAdminUserRequest
{
    name?: string
}

export interface ChangeUserRoleRequest
{
    role : PlatformRole
}


export interface SuspendUserRequest {reason: string}




// ── 1. GET /admin/dashboard ──────────────────────────────────────────────────
export interface DashboardGrowthData {
  subtitle: string
  labels: string[]
  students: number[]
  teachers: number[]
}

export interface DashboardAlertPoint {
  k: string
  v: number
  tone?: string
}

export interface AdminDashboardResponse {
  totalUsers: string
  totalUsersDelta: string
  activeUsers: string
  activeUsersDelta: string
  teachersCount: string
  studentsCount: string
  organizationsCount: string
  organizationsDelta: string
  openExamsCount: string
  attemptsToday: string
  attemptsLiveLabel: string
  alertsToday: string
  alertsEscalatedLabel: string
  completionRate: string
  autosaveLatency: string | null 
  suspendedAccounts: string
  suspendedDelta: string
  uptimePct: string | null
  growth: DashboardGrowthData
  alertsByType: DashboardAlertPoint[]
}

// ── 2. GET /admin/users (Table Rows & Drawer) ────────────────────────────────
export interface AdminUserSummary {
  id: string
  name: string
  email: string
  /** Signed link to the avatar (10-20 minutes), or null. */
  avatarUrl: string | null
  role: PlatformRole
  orgs: string
  provider: 'email' | 'google' | 'forty_two'
  lastSeenAt: string | null
  status: UserStatus
  createdAt: string
  emailVerified: boolean
}

export interface AdminUsersPageResponse {
  items: AdminUserSummary[]
  meta: PageMeta
}

// ── 3. GET / PATCH /admin/users/:userId & status/role changes ─────────────────
export interface AdminUserMembership {
  organizationId: string
  organizationName: string
  role: MembershipRole
  examsCount: number
  since: string
}

export interface AdminUserDetailResponse {
  id: string
  name: string
  email: string
  /** Signed link to the avatar (10-20 minutes), or null. */
  avatarUrl: string | null
  role: PlatformRole
  status: UserStatus
  provider: 'email' | 'google' | 'forty_two'
  emailVerified: boolean
  lastSeenAt: string | null
  suspendedAt: string | null
  suspendReason: string | null
  createdAt: string
  memberships: AdminUserMembership[]
  activity: Array<{ timestamp: string; text: string }>
}

// ── 4. DELETE /admin/users/:userId ───────────────────────────────────────────
export interface AdminDeleteUserResponse {
  id: string
  deletedAt: string
}

// ── 5. GET /admin/organizations ──────────────────────────────────────────────
export interface AdminOrganizationSummary {
  id: string
  name: string
  owner: string
  members: number
  exams: number
  status: OrganizationStatus
  createdAt: string
}

export interface AdminOrganizationsPageResponse {
  items: AdminOrganizationSummary[]
  meta: PageMeta
}


export function formatAuditTime(iso: string): string {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })
  return `${date} · ${time}`
}

export function formatAuditDetail(details : Record<string, unknown> | null)
{
  const { actorName, targetName, targetRole, ...rest } = details || {}

  return Object.entries(rest).map(([k , v]) => `${k}: ${v}`).join(', ') || '-'

}
export function getVisiblePages(currentPage: number, totalPages: number): (number | '...')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }
  // Near the start: 1, 2, 3, 4, 5 ... 126
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, '...', totalPages]
  }
  // Near the end: 1 ... 122, 123, 124, 125, 126
  if (currentPage >= totalPages - 3) {
    return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages]
  }
  // In the middle: 1 ... 44, 45, 46 ... 126
  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages]
}


export interface AdminOrganizationDetailResponse {
  id: string
  name: string
  owner: string
  ownerCreatedAt: string | null
  status: OrganizationStatus
  createdAt: string
  suspendedAt: string | null
  suspendReason: string | null
  membersCount: number
  examsCount: number
  attempts30d: number
  alerts30d: number
  cancelledAttempts: number
  usage: Array<{ k: string; v: number }>
  members: Array<{ id: string; name: string; email: string; avatarUrl: string | null; role: 'Owner' | 'Member' }>
  recentExams: Array<{ id: string; title: string; status: string; createdAt: string }>
}



export interface SuspendOrganizationResponse {
  id: string
  name: string
  status: 'suspended'
  suspendReason: string | null
  suspendedAt: string | null
}
export interface RestoreOrganizationResponse {
  id: string
  name: string
  status: 'active'
}
export interface DeleteOrganizationResponse {
  id: string
  deletedAt: string
}

export interface AdminExamSummary {
  id: string
  title: string
  owner: string
  type: ExamType
  students: number
  status: ExamStatus
  createdAt: string
}

export interface AdminExamsPageResponse {
  items: AdminExamSummary[]
  meta: PageMeta
}


export interface AdminOrgActiveSessions { organizationId: string; organizationName: string; liveCount: number }

export interface AdminActiveSessionsResponse
{
  liveAttempts: number
  disconnected: number
  locked: number
  heartbeatP95Ms: number | null
  byOrganization: AdminOrgActiveSessions[]
}

export interface AdminIntegrityCaseSummary {
  id: string
  organizationId: string
  organizationName: string
  examTitle: string
  source: IntegrityCaseSource
  status: IntegrityCaseStatus
  detail: string
  escalatedAt: string
}
export interface AdminIntegrityCasesPageResponse {
  items: AdminIntegrityCaseSummary[]
  meta: PageMeta
}
