import type { PlatformRole, UserStatus } from './accounts'
import type { MembershipRole, OrganizationStatus } from './organizations'


export interface PageMeta
{
    page: number, pageSize: number, total: number, pageCount: number
}

export type AdminDashboardRange = '7d' | '30d' | '6m'

export interface PatchAdminUserRequest
{
    name?: string, email?: string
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
  autosaveLatency: string
  suspendedAccounts: string
  suspendedDelta: string
  uptimePct: string
  growth: DashboardGrowthData
  alertsByType: DashboardAlertPoint[]
}

// ── 2. GET /admin/users (Table Rows & Drawer) ────────────────────────────────
export interface AdminUserSummary {
  id: string
  name: string
  email: string
  role: PlatformRole
  orgs: string
  provider: 'email' | 'google' | 'forty_two'
  lastSeenAt: string | null
  status: UserStatus
  createdAt: string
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
