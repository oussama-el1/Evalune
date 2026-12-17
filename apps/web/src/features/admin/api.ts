import { formatAuditDetail, formatAuditTime, PlatformRole, UserStatus } from '@evalune/contracts'
import { api } from '@/lib/api'
import type {
  AdminActiveSessionsResponse,
  AnalyticsPlatformStatistics,
  PlatformStatisticsFilters,
  AdminDashboardRange,
  AdminDashboardResponse,
  AdminDeleteUserResponse,
  AdminExamsPageResponse,
  AdminIntegrityCasesPageResponse,
  AdminOrganizationsPageResponse,
  AdminUserDetailResponse,
  AdminUsersPageResponse,
  DeleteOrganizationResponse,
  RestoreOrganizationResponse,
  SuspendOrganizationResponse,
} from '@evalune/contracts'
// ─── Domain Types (aligned with openapi.yaml & contracts) ─────────────────────

export interface AdminIntegrityFilterParams {
  status?: 'open' | 'resolved'
  page?: number
  pageSize?: number
}

export interface AdminExamsFilterParams {
  q?: string
  status?: string
  type?: string
  page?: number
  pageSize?: number
}

export interface AdminUserMembership {
  organizationId: string
  organizationName: string
  role: 'Owner' | 'Member'
  examsCount: number
  since: string
}

export interface AdminUser {
  id: string
  name: string
  email: string
  /** Signed link to the avatar, or null (initials are shown). */
  avatarUrl: string | null
  role: PlatformRole | 'Admin' | 'Teacher' | 'Student'
  orgs: string
  memberships?: AdminUserMembership[]
  provider: 'Email' | 'Google' | '42'
  lastSeenAt: string
  status: UserStatus | 'Active' | 'Suspended' | 'Pending verification'
  suspendedAt?: string | null
  suspendReason?: string | null
  createdAt?: string,
  emailVerified?: boolean
  activity ?: Array<Record<string, string>>
}

export interface AdminOrganization {
  id: string
  name: string
  owner: string
  members: number
  exams: number
  status: 'Active' | 'Suspended' | 'Pending'
  created: string
}
export interface AdminOrganizationsPage {
  items: AdminOrganization[]
  meta: {
    page: number
    pageSize: number
    total: number
    pageCount: number
  }
}


export const ACTIONS_LABELS : Record<string , string> = {
  'user.role_changed': 'Changed role',
  'user.suspended': 'Suspended user',
  'user.restored': 'Reactivated user',
  'user.deleted': 'Deleted user',
  'user.updated': 'Edited user',
  'organization.deleted': 'Deleted organization',
  'organization.suspended': 'Suspended organization',
  'organization.restored': 'Reactivated organization',
  'exam.integrity_policy_updated' : 'Exam integrity policy updated',
  'exam.location_rule_updated' : 'Exam location rule updated',
  'user.first_admin_created': 'Created first admin',
  'organization.created': 'Created organization',
  'exam.created': 'Created exam',
  'exam.updated': 'Edited exam',
  'exam.published': 'Published exam',
  'exam.opened': 'Opened exam',
  'exam.closed': 'Closed exam',
  'exam.in_review': 'Exam in review',
  'exam.cancelled': 'Cancelled exam',
  'grading.results_published': 'Published results',
  'integrity.case_escalated': 'Escalated integrity case',
  'integrity.decision_recorded': 'Recorded integrity decision',
}

/** "exam.questions_replaced" → "Exam questions replaced" for actions without a written label. */
export function auditActionLabel(action: string): string {
  const known = ACTIONS_LABELS[action]
  if (known) return known
  const words = action.replace(/[._]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export interface AdminAuditEvent {
  actorN : string
  id: string
  timestamp: string
  actor: string
  action: string
  target: string
  detail: string
}
 interface RawAuditEventsResponse
 {
    items : Array<{
                    actorN : string
                    id: string ,
                    actorId: string | null,
                    action: string,
                    targetType: string,
                    targetId: string | null ,
                    organizationId: string | null,
                    details: Record<string, unknown> | null,
                    ip: string | null,
                    createdAt: string}>,
    meta :
    {
      page: number; pageSize: number; total: number; pageCount: number
    }
 }

export interface AuditEventFilterParams { q?: string; action?: string; page?: number; pageSize?: number }

export interface AuditEventsPageMeta { page: number; pageSize: number; total: number; pageCount: number }

export interface AuditEventsPage { items: AdminAuditEvent[]; meta: AuditEventsPageMeta }

export type DashboardTimeRange = '7 days' | '30 days' | '6 months'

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

export interface AdminDashboardStats {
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

export type AdminUserSortField = 'name' | 'lastSeenAt' | 'createdAt'
export type AdminUserStatusFilter = UserStatus | 'unverified'
export type AdminUserProvider = 'email' | 'google' | 'forty_two'

export interface UserFilterParams {
  search?: string
  role?: PlatformRole
  status?: AdminUserStatusFilter
  provider?: AdminUserProvider
  sortBy?: AdminUserSortField
  sortDir?: 'asc' | 'desc'
  page?: number
  pageSize?: number
}

export interface AdminUsersPage {
  items: AdminUser[]
  meta: {
    page: number
    pageSize: number
    total: number
    pageCount: number
  }
}

export interface AdminUsersPage {
  items: AdminUser[]
  meta: {
    page: number
    pageSize: number
    total: number
    pageCount: number
  }
}


export interface AdminOrganizationDetailMember {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  role: 'Owner' | 'Member'
}
export interface AdminOrganizationDetailExam {
  id: string
  title: string
  status: string
  createdAt: string
}
export interface AdminOrganizationDetailData {
  id: string
  name: string
  owner: string
  ownerCreatedAt?: string
  status: 'active' | 'suspended' | 'pending'
  createdAt: string
  suspendedAt: string | null
  suspendReason: string | null
  membersCount: number
  examsCount: number
  attempts30d: number
  alerts30d: number
  cancelledAttempts: number
  members: AdminOrganizationDetailMember[]
  recentExams: AdminOrganizationDetailExam[]
  usage : Array<{k : string ,  v : number}>
}


// ─── API Functions (US-11) ────────────────────────────────────────────────────



function mapAdminUserDetail(u: AdminUserDetailResponse): AdminUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    avatarUrl: u.avatarUrl,
    role: u.role,
    orgs: u.memberships.map((m) => m.organizationName).join(', ') || '—',
    memberships: u.memberships.map((m) => ({
      organizationId: m.organizationId,
      organizationName: m.organizationName,
      role: m.role === 'owner' ? 'Owner' : 'Member',
      examsCount: m.examsCount,
      since: new Date(m.since).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
    })),
    provider: u.provider === 'forty_two' ? '42' : u.provider === 'google' ? 'Google' : 'Email',
    lastSeenAt: u.lastSeenAt ? formatShortDate(u.lastSeenAt) : 'Never',
    status: u.status,
    suspendedAt: u.suspendedAt,
    suspendReason: u.suspendReason,
    createdAt: u.createdAt,
    emailVerified: u.emailVerified,
    activity: u.activity,
  }
}

const toRange : Record< DashboardTimeRange , AdminDashboardRange > = {
  '7 days': '7d',
  '30 days': '30d',
  '6 months': '6m',
}

/** GET /admin/dashboard?range= */
export async function getAdminDashboardStats( range: DashboardTimeRange = '30 days' ): Promise<AdminDashboardStats>
{
   const actual_range = toRange[range] ?? '30d'

  return  await api<AdminDashboardResponse>(`/admin/dashboard?range=${actual_range}`)

}

/** GET /admin/statistics?from=&to= (dates `YYYY-MM-DD`, inclusive; default the last 6 months). */
export function getAdminStatistics(filters: PlatformStatisticsFilters = {}): Promise<AnalyticsPlatformStatistics> {
  const params = new URLSearchParams()
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  const query = params.toString()
  return api<AnalyticsPlatformStatistics>(`/admin/statistics${query ? `?${query}` : ''}`)
}

/** GET /admin/users */
export async function getAdminUsersPage(params: UserFilterParams = {}): Promise<AdminUsersPage>
{
  const res = await api<AdminUsersPageResponse>(`/admin/users?${adminUsersQuery(params)}`)
  const items = res.items.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    avatarUrl: u.avatarUrl,
    role: u.role,
    orgs: u.orgs,
    provider: providerLabel(u.provider),
    lastSeenAt: u.lastSeenAt ? formatShortDate(u.lastSeenAt) : 'Never',
    status: u.status,
    createdAt: u.createdAt,
    emailVerified: u.emailVerified,
  }))

  return { items, meta: res.meta }
}

function adminUsersQuery(params: UserFilterParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.pageSize) search.set('pageSize', String(params.pageSize))
  if (params.search) search.set('q', params.search)
  if (params.role) search.set('role', params.role)
  if (params.status === 'unverified') search.set('emailVerified', 'false')
  else if (params.status) search.set('status', params.status)
  if (params.provider) search.set('provider', params.provider)
  if (params.sortBy) search.set('sortBy', params.sortBy)
  if (params.sortDir) search.set('sortDir', params.sortDir)
  return search.toString()
}

function providerLabel(provider: AdminUserProvider): AdminUser['provider'] {
  if (provider === 'forty_two') return '42'
  if (provider === 'google') return 'Google'
  return 'Email'
}

/** "17 Dec", with the year only when it is not the current one. */
export function formatShortDate(iso: string): string {
  const date = new Date(iso)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' })
}

export async function getAdminUsers(params?: UserFilterParams): Promise<AdminUser[]> {
  const page = await getAdminUsersPage(params)
  return page.items
}

/** GET /admin/users/:userId */
export async function getAdminUser(userId: string): Promise<AdminUser | null>
{
    try {
    const u = await api<AdminUserDetailResponse>(`/admin/users/${userId}`)
    return mapAdminUserDetail(u)
  } catch (err) {
    return null
  }
}

/** PATCH /admin/users/:userId */
export async function updateAdminUser(userId: string, patch: Partial<Pick<AdminUser, 'name'>>): Promise<AdminUser>
{
  const updated = await api<AdminUserDetailResponse>(`/admin/users/${userId}`,
    {
      method : 'PATCH',
      body : patch
    }
  )
  return mapAdminUserDetail(updated);
}

/** PATCH /admin/users/:userId/role */
export async function updateUserRole(userId: string, newRole: AdminUser['role']): Promise<AdminUser>
{
    const res = await api<AdminUserDetailResponse>(`/admin/users/${userId}/role` ,
      {
        method : 'PATCH',
        body :{ role : newRole.toLowerCase()}
      }
    )

    return mapAdminUserDetail(res)
}


/** POST /admin/users/:userId/suspend */
export async function suspendUser(userId: string, reason: string): Promise<AdminUser>
{
  const updated = await api<AdminUserDetailResponse>(`/admin/users/${userId}/suspend`, {
    method: 'POST',
    body: { reason },
  })
  return mapAdminUserDetail(updated)
}

/** POST /admin/users/:userId/restore */
export async function restoreUser(userId: string): Promise<AdminUser>
{
  const updated = await api<AdminUserDetailResponse>(`/admin/users/${userId}/restore`, {
    method: 'POST',
  })
  return mapAdminUserDetail(updated)
}

/** DELETE /admin/users/:userId */
export async function deleteUser(userId: string): Promise<void>
{
   await api<AdminDeleteUserResponse>(`/admin/users/${userId}`, {
    method: 'DELETE',
  })
}

/** GET /admin/organizations */
export interface OrganizationFilterParams {
  search?: string
  status?: string
  page?: number
  pageSize?: number 
}

export async function getAdminOrganizationsPage(params?: OrganizationFilterParams): Promise<AdminOrganizationsPage>
{
      const search = new URLSearchParams()

      search.set('pageSize', String(params?.pageSize ?? 100))
      if (params?.page) search.set('page', String(params.page))
      if (params?.search) search.set('q', params.search)
       if (params?.status && !params.status.startsWith('All'))
        {
          const s = params.status.toLowerCase()
          if (s === 'active' || s === 'suspended')
              search.set('status', s)
         }
    const query = search.toString()
    const res = await api<AdminOrganizationsPageResponse>(query ? `/admin/organizations?${query}` : '/admin/organizations')

    const items =  res.items.map((org) => ({
    id: org.id,
    name: org.name,
    owner: org.owner,
    members: org.members,
    exams: org.exams ,
    status : org.status === 'active' ? 'Active' as const : org.status === 'suspended' ? 'Suspended' as const : 'Pending' as const,
    created : new Date (org.createdAt).toLocaleDateString('en-GB', {month : 'short' , year: 'numeric'}),
   }))

   return {items , meta : res.meta}

}

export async function getAdminAuditEventsPage(params ?: AuditEventFilterParams) : Promise<AuditEventsPage>
{
    const search = new URLSearchParams()

    const q = params?.q?.trim()
    if (q) search.set('q', q)
    if (params?.action) search.set('action', params.action)
    if (params?.page !== undefined) search.set('page', String(params.page))
    if (params?.pageSize !== undefined) search.set('pageSize', String(params.pageSize))

    const full_query_params  = search.toString();

    const res = await api<RawAuditEventsResponse>(
      full_query_params ? `/admin/audit-events?${full_query_params}` : '/admin/audit-events'
    );

    const items = res.items.map((row) => (
    {
      actorN : row.actorN,
      id: row.id,
      timestamp: formatAuditTime(row.createdAt),
      actor: (row.details as any)?.actorName  ?? row.actorId ?? 'System',
      action: auditActionLabel(row.action),
      target:(row.details as any)?.targetName ??  row.targetId ?? row.targetType,
      detail: formatAuditDetail(row.details)
    }
  ) )

  return { items , meta : res.meta};
}



/** GET /admin/audit-events */
export async function getAdminAuditEvents(params?: AuditEventFilterParams): Promise<AdminAuditEvent[]>
{
    const res = await getAdminAuditEventsPage(params);

    return res.items;

}


/** GET /admin/organizations/:organizationId */
export async function getAdminOrganizationDetail(
  orgId: string,
): Promise<AdminOrganizationDetailData | null> {
  try {
    return await api<AdminOrganizationDetailData>(`/admin/organizations/${orgId}`)
  } catch {
    return  null
  }
}

/** GET /admin/organizations (convenience helper for simple lists) */
export async function getAdminOrganizations(
  params?: OrganizationFilterParams,
): Promise<AdminOrganization[]> {
  const page = await getAdminOrganizationsPage(params)
  return page.items
}

/** POST /admin/organizations/:organizationId/suspend */
export async function suspendOrganization(
  orgId: string,
  reason: string,
): Promise<SuspendOrganizationResponse> {
  return await api<SuspendOrganizationResponse>(
    `/admin/organizations/${orgId}/suspend`,
    {
      method: 'POST',
      body: { reason },
    },
  )
}


/** POST /admin/organizations/:organizationId/restore */
export async function restoreOrganization(
  orgId: string,
): Promise<RestoreOrganizationResponse> {
  return await api<RestoreOrganizationResponse>(
    `/admin/organizations/${orgId}/restore`,
    {
      method: 'POST',
    },
  )
}


/** DELETE /admin/organizations/:organizationId */
export async function deleteOrganization(
  orgId: string,
): Promise<DeleteOrganizationResponse> {
  return await api<DeleteOrganizationResponse>(
    `/admin/organizations/${orgId}`,
    {
      method: 'DELETE',
    },
  )
}


/** GET /admin/exams */
export async function getAdminExamsPage(params?: AdminExamsFilterParams,): Promise<AdminExamsPageResponse>
{
  const search = new URLSearchParams()
  if (params?.page) search.set('page', String(params.page))
  if (params?.pageSize) search.set('pageSize', String(params.pageSize))
  if (params?.q) search.set('q', params.q)
  if (params?.status) search.set('status', params.status)
  if (params?.type) search.set('type', params.type)

  const query = search.toString()
  return await api<AdminExamsPageResponse>(
    query ? `/admin/exams?${query}` : '/admin/exams',
  )
}


/** GET /admin/sessions */
export async function getAdminActiveSessions(): Promise<AdminActiveSessionsResponse> {
  return await api<AdminActiveSessionsResponse>('/admin/sessions')
}

/** GET /admin/integrity-cases */
export async function getAdminIntegrityCasesPage(params?: AdminIntegrityFilterParams,): Promise<AdminIntegrityCasesPageResponse> {

  const search = new URLSearchParams()

  if (params?.page) search.set('page', String(params.page))
  if (params?.pageSize) search.set('pageSize', String(params.pageSize))
  if (params?.status) search.set('status', params.status)

  const query = search.toString()

  return await api<AdminIntegrityCasesPageResponse>(
    query ? `/admin/integrity-cases?${query}` : '/admin/integrity-cases',
  )

}
