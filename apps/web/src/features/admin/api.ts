import { PlatformRole, UserStatus } from '@evalune/contracts'
import { api } from '@/lib/api'
import type {
  AdminDashboardRange,
  AdminDashboardResponse,
  AdminDeleteUserResponse,
  AdminOrganizationsPageResponse,
  AdminUserDetailResponse,
  AdminUsersPageResponse,
} from '@evalune/contracts'
// ─── Domain Types (aligned with openapi.yaml & contracts) ─────────────────────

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
  role: PlatformRole | 'Admin' | 'Teacher' | 'Student'
  orgs: string
  memberships?: AdminUserMembership[]
  provider: 'Email' | 'Google' | '42'
  lastSeenAt: string
  status: UserStatus | 'Active' | 'Suspended' | 'Pending verification'
  suspendedAt?: string | null
  suspendReason?: string | null
  createdAt?: string,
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

export interface AdminAuditEvent {
  id: string
  timestamp: string
  actor: string
  action: string
  target: string
  detail: string
}
 interface RawAuditEventsResponse
 {
    items : Array<{ id: string ,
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
  autosaveLatency: string
  suspendedAccounts: string
  suspendedDelta: string
  uptimePct: string
  growth: DashboardGrowthData
  alertsByType: DashboardAlertPoint[]
}

export interface UserFilterParams {
  search?: string
  role?: string
  status?: string
  provider?: string
  sortBy?: 'name' | 'lastSeenAt'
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

// ─── Mutable Mock Store ───────────────────────────────────────────────────────

export let usersStore: AdminUser[] = [
  {
    id: 'u1',
    name: 'Dr. Amara Okafor',
    email: 'a.okafor@northfield.edu',
    role: 'Teacher',
    orgs: 'Northfield University',
    memberships: [
      {
        organizationId: 'northfield',
        organizationName: 'Northfield University',
        role: 'Owner',
        examsCount: 14,
        since: 'Feb 2025',
      },
    ],
    provider: 'Google',
    lastSeenAt: '2 min ago',
    status: 'Active',
    activity: [
      { timestamp: '09:41', text: 'Published “Human Anatomy Practical I”' },
      { timestamp: 'Yesterday', text: 'Invited 38 students to Cell Biology Midterm' },
      { timestamp: '28 Sep', text: 'Added 12 questions to question bank' },
      { timestamp: '22 Sep', text: 'Signed in with Google' },
    ],
  },
  {
    id: 'u2',
    name: 'Jonas Lindqvist',
    email: 'j.lindqvist@northfield.edu',
    role: 'Teacher',
    orgs: 'Northfield University',
    memberships: [
      {
        organizationId: 'northfield',
        organizationName: 'Northfield University',
        role: 'Member',
        examsCount: 6,
        since: 'Apr 2025',
      },
    ],
    provider: 'Email',
    lastSeenAt: '1 h ago',
    status: 'Active',
    activity: [
      { timestamp: '1 h ago', text: 'Signed in with Email' },
      { timestamp: '3 days ago', text: 'Exported grade report for BIO 240' },
      { timestamp: '18 Sep', text: 'Published results for Biochemistry Unit 2' },
    ],
  },
  {
    id: 'u3',
    name: 'Léa Moreau',
    email: 'lea.moreau@student.northfield.edu',
    role: 'Student',
    orgs: '—',
    memberships: [],
    provider: '42',
    lastSeenAt: '4 s ago',
    status: 'Active',
    activity: [
      { timestamp: '4 s ago', text: 'Signed in with 42' },
      { timestamp: '10 min ago', text: 'Submitted Organic Chemistry Lab Practical' },
      { timestamp: 'Yesterday', text: 'Completed Secure Exam lobby check' },
    ],
  },
  {
    id: 'u4',
    name: 'Marta Ferreira',
    email: 'm.ferreira@lisbon-polytechnic.pt',
    role: 'Teacher',
    orgs: 'Lisbon Polytechnic, Northfield University',
    memberships: [
      {
        organizationId: 'lisbon',
        organizationName: 'Lisbon Polytechnic',
        role: 'Owner',
        examsCount: 8,
        since: 'Sep 2025',
      },
      {
        organizationId: 'northfield',
        organizationName: 'Northfield University',
        role: 'Member',
        examsCount: 3,
        since: 'Jan 2026',
      },
    ],
    provider: 'Google',
    lastSeenAt: 'Yesterday',
    status: 'Active',
    activity: [
      { timestamp: 'Yesterday', text: 'Signed in with Google' },
      { timestamp: '22 Sep', text: 'Joined Northfield University as Member' },
      { timestamp: '15 Sep', text: 'Created new exam draft' },
    ],
  },
  { id: 'u5', name: 'Tomás Rivera', email: 't.rivera@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: 'Email', lastSeenAt: '12 s ago', status: 'Active', activity: [{ timestamp: '12 s ago', text: 'Signed in with Email' }] },
  {
    id: 'u6',
    name: 'Priya Raman',
    email: 'priya.raman@evalune.com',
    role: 'Admin',
    orgs: '—',
    memberships: [],
    provider: 'Email',
    lastSeenAt: 'Now',
    status: 'Active',
    activity: [
      { timestamp: 'Now', text: 'Logged in to Platform Administration' },
      { timestamp: '10 min ago', text: 'Audited security events' },
      { timestamp: 'Yesterday', text: 'Changed user role for Marta Ferreira' },
    ],
  },
  {
    id: 'u7',
    name: 'Henrik Bauer',
    email: 'h.bauer@rheinschule.de',
    role: 'Teacher',
    orgs: 'Rheinschule Köln',
    memberships: [
      {
        organizationId: 'rhein',
        organizationName: 'Rheinschule Köln',
        role: 'Owner',
        examsCount: 4,
        since: 'Jan 2026',
      },
    ],
    provider: '42',
    lastSeenAt: '9 days ago',
    status: 'Suspended',
    suspendedAt: '2026-09-22T09:10:00.000Z',
    suspendReason: 'Repeated policy violations',
    activity: [
      { timestamp: '9 days ago', text: 'Account suspended by administrator (Repeated policy violations)' },
      { timestamp: '10 days ago', text: 'Multiple suspicious login attempts flagged' },
      { timestamp: '12 days ago', text: 'Signed in with 42' },
    ],
  },
  { id: 'u8', name: 'Kwame Mensah', email: 'k.mensah@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: 'Google', lastSeenAt: '48 s ago', status: 'Active', activity: [{ timestamp: '48 s ago', text: 'Signed in with Google' }] },
  { id: 'u9', name: 'Aiko Tanaka', email: 'aiko.t@kyoto-ia.jp', role: 'Teacher', orgs: 'Kyoto Institute of Arts', memberships: [{ organizationId: 'kyoto', organizationName: 'Kyoto Institute of Arts', role: 'Owner', examsCount: 0, since: 'Sep 2026' }], provider: 'Email', lastSeenAt: '3 days ago', status: 'Pending verification', activity: [{ timestamp: '3 days ago', text: 'Requested organization verification' }] },
  {
    id: 'u10',
    name: 'Hana Sato',
    email: 'hana.sato@student.northfield.edu',
    role: 'Student',
    orgs: '—',
    memberships: [],
    provider: '42',
    lastSeenAt: '6 min ago',
    status: 'Active',
    activity: [
      { timestamp: '09:41', text: 'Signed in with 42' },
      { timestamp: 'Yesterday', text: 'Submitted Genetics Quiz 3' },
      { timestamp: '28 Sep', text: 'Joined exam from invitation link' },
      { timestamp: '22 Sep', text: 'Completed lobby system check' },
    ],
  },
  { id: 'u11', name: 'Rafael Domínguez', email: 'r.dominguez@unimad.es', role: 'Teacher', orgs: 'Universidad de Madrid Norte', memberships: [{ organizationId: 'madrid', organizationName: 'Universidad de Madrid Norte', role: 'Owner', examsCount: 22, since: 'Nov 2024' }], provider: 'Google', lastSeenAt: '5 h ago', status: 'Active', activity: [{ timestamp: '5 h ago', text: 'Signed in with Google' }, { timestamp: 'Yesterday', text: 'Published Linear Algebra Midterm' }] },
  { id: 'u12', name: 'Ingrid Halvorsen', email: 'ingrid.h@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: 'Email', lastSeenAt: '2 s ago', status: 'Active', activity: [{ timestamp: '2 s ago', text: 'Signed in with Email' }] },
  { id: 'u13', name: 'Sofia Andersson', email: 'sofia.andersson@stockholm.edu', role: 'Teacher', orgs: 'Stockholm University', memberships: [{ organizationId: 'stockholm', organizationName: 'Stockholm University', role: 'Owner', examsCount: 9, since: 'Mar 2025' }], provider: 'Google', lastSeenAt: '15 min ago', status: 'Active', activity: [{ timestamp: '15 min ago', text: 'Signed in with Google' }] },
  { id: 'u14', name: 'Adam Benali', email: 'adam.benali@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: '42', lastSeenAt: '30 s ago', status: 'Active', activity: [{ timestamp: '30 s ago', text: 'Signed in with 42' }] },
  { id: 'u15', name: 'Emily Carter', email: 'e.carter@oxford-institute.uk', role: 'Teacher', orgs: 'Oxford Institute', memberships: [{ organizationId: 'oxford', organizationName: 'Oxford Institute', role: 'Owner', examsCount: 11, since: 'Jan 2025' }], provider: 'Email', lastSeenAt: '2 days ago', status: 'Active', activity: [{ timestamp: '2 days ago', text: 'Signed in with Email' }] },
  { id: 'u16', name: 'Youssef El Amrani', email: 'y.elamrani@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: 'Google', lastSeenAt: '8 min ago', status: 'Active', activity: [{ timestamp: '8 min ago', text: 'Signed in with Google' }] },
  { id: 'u17', name: 'Lucas Schneider', email: 'lucas.schneider@berlin-tech.de', role: 'Teacher', orgs: 'Berlin Technical Institute', memberships: [{ organizationId: 'berlin', organizationName: 'Berlin Technical Institute', role: 'Owner', examsCount: 5, since: 'May 2025' }], provider: '42', lastSeenAt: '12 days ago', status: 'Suspended', suspendedAt: '2026-09-19T14:20:00.000Z', suspendReason: 'Unauthorized exam session sharing', activity: [{ timestamp: '12 days ago', text: 'Account suspended by administrator' }] },
  { id: 'u18', name: 'Mei Chen', email: 'mei.chen@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: 'Email', lastSeenAt: '1 min ago', status: 'Active', activity: [{ timestamp: '1 min ago', text: 'Signed in with Email' }] },
  { id: 'u19', name: 'Oliver Williams', email: 'oliver.w@evalune.com', role: 'Admin', orgs: '—', memberships: [], provider: 'Google', lastSeenAt: 'Now', status: 'Active', activity: [{ timestamp: 'Now', text: 'Signed in with Google' }] },
  { id: 'u20', name: 'Nadia Rahmani', email: 'nadia.rahmani@casablanca.edu.ma', role: 'Teacher', orgs: 'Casablanca University', memberships: [{ organizationId: 'casablanca', organizationName: 'Casablanca University', role: 'Owner', examsCount: 2, since: 'Aug 2026' }], provider: 'Email', lastSeenAt: 'Yesterday', status: 'Pending verification', activity: [{ timestamp: 'Yesterday', text: 'Submitted organization verification documents' }] },
  { id: 'u21', name: 'Ethan Brooks', email: 'ethan.brooks@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: '42', lastSeenAt: '5 s ago', status: 'Active', activity: [{ timestamp: '5 s ago', text: 'Signed in with 42' }] },
  { id: 'u22', name: 'Isabella Rossi', email: 'i.rossi@milano-academy.it', role: 'Teacher', orgs: 'Milano Academy', memberships: [{ organizationId: 'milano', organizationName: 'Milano Academy', role: 'Owner', examsCount: 7, since: 'Nov 2025' }], provider: 'Google', lastSeenAt: '4 h ago', status: 'Active', activity: [{ timestamp: '4 h ago', text: 'Signed in with Google' }] },
  { id: 'u23', name: 'Omar Haddad', email: 'omar.haddad@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: 'Email', lastSeenAt: '3 min ago', status: 'Suspended', suspendedAt: '2026-10-01T08:05:00.000Z', suspendReason: 'Repeated proctoring circumvention attempts', activity: [{ timestamp: '3 min ago', text: 'Account suspended by administrator' }] },
  { id: 'u24', name: 'Chloe Martin', email: 'chloe.martin@paris-campus.fr', role: 'Teacher', orgs: 'Paris Campus', memberships: [{ organizationId: 'paris', organizationName: 'Paris Campus', role: 'Owner', examsCount: 15, since: 'Oct 2024' }], provider: 'Google', lastSeenAt: '6 days ago', status: 'Active', activity: [{ timestamp: '6 days ago', text: 'Signed in with Google' }] },
  { id: 'u25', name: 'Daniel Kim', email: 'daniel.kim@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: '42', lastSeenAt: '45 s ago', status: 'Pending verification', activity: [{ timestamp: '45 s ago', text: 'Awaiting email verification' }] },
  { id: 'u26', name: 'Fatima Zahra', email: 'fatima.zahra@evalune.com', role: 'Admin', orgs: '—', memberships: [], provider: 'Email', lastSeenAt: '20 min ago', status: 'Active', activity: [{ timestamp: '20 min ago', text: 'Signed in with Email' }] },
  { id: 'u27', name: 'Noah Fischer', email: 'noah.fischer@munich.edu', role: 'Teacher', orgs: 'Munich University', memberships: [{ organizationId: 'munich', organizationName: 'Munich University', role: 'Owner', examsCount: 3, since: 'Jun 2026' }], provider: '42', lastSeenAt: '1 day ago', status: 'Suspended', suspendedAt: '2026-09-29T16:40:00.000Z', suspendReason: 'Suspended pending security review', activity: [{ timestamp: '1 day ago', text: 'Account suspended by administrator' }] },
  { id: 'u28', name: 'Aya Nakamura', email: 'aya.nakamura@student.northfield.edu', role: 'Student', orgs: '—', memberships: [], provider: 'Google', lastSeenAt: '10 s ago', status: 'Active', activity: [{ timestamp: '10 s ago', text: 'Signed in with Google' }] },
]

let organizationsStore: AdminOrganization[] = [
  { id: 'northfield', name: 'Northfield University — Life Sciences', owner: 'Dr. Amara Okafor', members: 14, exams: 86, status: 'Active', created: 'Feb 2025' },
  { id: 'lisbon', name: 'Lisbon Polytechnic', owner: 'Marta Ferreira', members: 9, exams: 41, status: 'Active', created: 'Sep 2025' },
  { id: 'rhein', name: 'Rheinschule Köln', owner: 'Henrik Bauer', members: 4, exams: 12, status: 'Suspended', created: 'Jan 2026' },
  { id: 'kyoto', name: 'Kyoto Institute of Arts', owner: 'Aiko Tanaka', members: 2, exams: 0, status: 'Pending', created: 'Sep 2026' },
  { id: 'madrid', name: 'Universidad de Madrid Norte', owner: 'Rafael Domínguez', members: 22, exams: 133, status: 'Active', created: 'Nov 2024' },
]

let auditEventsStore: AdminAuditEvent[] = [
  { id: 'AUD-20931', timestamp: '1 Oct 2026 · 09:42', actor: 'Priya Raman', action: 'Changed role', target: 'Marta Ferreira', detail: 'Student → Teacher' },
  { id: 'AUD-20930', timestamp: '1 Oct 2026 · 09:10', actor: 'Priya Raman', action: 'Suspended user', target: 'Henrik Bauer', detail: 'Reason: Repeated policy violation reports' },
  { id: 'AUD-20927', timestamp: '30 Sep 2026 · 17:55', actor: 'Daniel Okoro', action: 'Deleted organization', target: 'Test Org Staging', detail: 'Confirmed by typed name' },
  { id: 'AUD-20921', timestamp: '30 Sep 2026 · 11:02', actor: 'Priya Raman', action: 'Reactivated user', target: 'Clara Bianchi', detail: 'Appeal accepted' },
  { id: 'AUD-20914', timestamp: '29 Sep 2026 · 15:30', actor: 'Daniel Okoro', action: 'Edited user', target: 'Rafael Domínguez', detail: 'Email updated' },
]

let nextAuditId = 20932

// ─── API Functions (US-11) ────────────────────────────────────────────────────

const DEFAULT_ALERTS_BY_TYPE: DashboardAlertPoint[] = [
  { k: 'FS', v: 52 },
  { k: 'TAB', v: 41 },
  { k: 'BLUR', v: 27 },
  { k: 'COPY', v: 19 },
  { k: 'DISC', v: 16 },
  { k: 'AREA', v: 7, tone: 'var(--oxide)' },
  { k: 'SIM', v: 6, tone: 'var(--signal)' },
]

const DASHBOARD_METRICS_BY_RANGE: Record<
  DashboardTimeRange,
  Omit<AdminDashboardStats, 'suspendedAccounts'>
> = {
  '7 days': {
    totalUsers: '18,204',
    totalUsersDelta: '+96 this period',
    activeUsers: '1,863',
    activeUsersDelta: '+2.4%',
    teachersCount: '1,184',
    studentsCount: '16,998',
    organizationsCount: '312',
    organizationsDelta: '+2',
    openExamsCount: '227',
    attemptsToday: '3,941',
    attemptsLiveLabel: '412 live now',
    alertsToday: '168',
    alertsEscalatedLabel: '7 escalated',
    completionRate: '96.8%',
    autosaveLatency: '176 ms',
    suspendedDelta: '+1',
    uptimePct: '99.98',
    growth: {
      subtitle: 'Daily active accounts',
      labels: ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'],
      students: [4120, 4380, 2950, 2610, 4890, 5410, 5100],
      teachers: [410, 435, 210, 185, 520, 580, 560],
    },
    alertsByType: DEFAULT_ALERTS_BY_TYPE,
  },
  '30 days': {
    totalUsers: '18,204',
    totalUsersDelta: '+412 this period',
    activeUsers: '6,210',
    activeUsersDelta: '+6.1%',
    teachersCount: '1,184',
    studentsCount: '16,998',
    organizationsCount: '312',
    organizationsDelta: '+9',
    openExamsCount: '227',
    attemptsToday: '3,941',
    attemptsLiveLabel: '412 live now',
    alertsToday: '168',
    alertsEscalatedLabel: '7 escalated',
    completionRate: '96.4%',
    autosaveLatency: '182 ms',
    suspendedDelta: '+2',
    uptimePct: '99.98',
    growth: {
      subtitle: 'Monthly active accounts',
      labels: ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'],
      students: [9800, 10400, 8900, 7600, 12800, 16998],
      teachers: [720, 790, 760, 700, 980, 1184],
    },
    alertsByType: DEFAULT_ALERTS_BY_TYPE,
  },
  '6 months': {
    totalUsers: '18,204',
    totalUsersDelta: '+3,840 this period',
    activeUsers: '9,936',
    activeUsersDelta: '+18.4%',
    teachersCount: '1,184',
    studentsCount: '16,998',
    organizationsCount: '312',
    organizationsDelta: '+61',
    openExamsCount: '227',
    attemptsToday: '3,941',
    attemptsLiveLabel: '412 live now',
    alertsToday: '168',
    alertsEscalatedLabel: '7 escalated',
    completionRate: '95.9%',
    autosaveLatency: '189 ms',
    suspendedDelta: '+5',
    uptimePct: '99.98',
    growth: {
      subtitle: 'Monthly active accounts',
      labels: ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'],
      students: [11200, 12400, 10600, 9100, 14800, 16998],
      teachers: [720, 790, 760, 700, 980, 1184],
    },
    alertsByType: DEFAULT_ALERTS_BY_TYPE,
  },
}

function mapAdminUserDetail(u: AdminUserDetailResponse): AdminUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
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
    lastSeenAt: u.lastSeenAt
      ? new Date(u.lastSeenAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
      : 'Never',
    status: u.status,
    suspendedAt: u.suspendedAt,
    suspendReason: u.suspendReason,
    createdAt: u.createdAt,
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

/** GET /admin/users */
export async function getAdminUsersPage(params?: UserFilterParams): Promise<AdminUsersPage>
{
  const search = new URLSearchParams();
  if (params?.page) search.set('page', String(params.page))
  if (params?.pageSize) search.set('pageSize', String(params.pageSize))
  if (params?.search)
      search.set('q', params.search);
  if (params?.role && !params.role.startsWith('All'))
      search.set('role', params.role.toLowerCase())
  if (params?.status && !params.status.startsWith('All'))
    {
       if (params.status.toLowerCase().startsWith('pending'))
            search.set('emailVerified', 'false')
        else
          search.set('status', params.status.toLowerCase())
    }

  if (params?.provider && !params.provider.startsWith('All'))
    search.set('provider' , params.provider === '42' ? 'forty_two' : params.provider.toLowerCase())
  if (params?.sortBy)
      search.set('sortBy', params.sortBy)
  if (params?.sortDir)
      search.set('sortDir', params.sortDir)

  const query = search.toString();

  const res = await api<AdminUsersPageResponse>(query ? `/admin/users?${query}` : '/admin/users')
   const items = res.items.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    orgs: u.orgs,
    provider: u.provider === 'forty_two' ? '42' as const : u.provider === 'google' ? 'Google' as const : 'Email' as const,
    lastSeenAt: u.lastSeenAt ? new Date(u.lastSeenAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'Never',
    status: u.status,
    createdAt: u.createdAt,
  }))

  return {items , meta : res.meta}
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
export async function updateAdminUser(userId: string, patch: Partial<Pick<AdminUser, 'name' | 'email'>>): Promise<AdminUser>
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
       id: row.id,
      timestamp: row.createdAt,
      actor: row.actorId ?? 'System',
      action: row.action,
      target: row.targetId ?? row.targetType,
      detail: row.details ? JSON.stringify(row.details) : '—',
    }
  ) )

  return { items , meta : res.meta};
}

/** GET /admin/organizations (convenience helper for simple lists) */
export async function getAdminOrganizations(
  params?: OrganizationFilterParams,
): Promise<AdminOrganization[]> {
  const page = await getAdminOrganizationsPage(params)
  return page.items
}

/** GET /admin/audit-events */
export async function getAdminAuditEvents(): Promise<AdminAuditEvent[]>
{
    const res = await getAdminAuditEventsPage();

    return res.items;

}
