import type { IconName } from '@evalune/ui'
import { integrityReviewPath } from '@/components/exam/exam-tabs'

export type Owner = 'Member 1' | 'Member 2' | 'Member 3' | 'Member 4'

export interface NavItem {
  label: string
  to: string
  icon: IconName
  owner: Owner
  end?: boolean
  title?: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
  action?: NavItem
}

const teacherWorkNav: NavGroup[] = [
  {
    label: 'Plan',
    action: { label: 'New exam', to: '/teacher/exams/new', icon: 'plus', owner: 'Member 2' },
    items: [
      { label: 'Dashboard', to: '/teacher', icon: 'home', owner: 'Member 2', end: true },
      { label: 'Exams', to: '/teacher/exams', icon: 'exams', owner: 'Member 2' },
      { label: 'Question bank', to: '/teacher/questions', icon: 'bank', owner: 'Member 2' },
    ],
  },
  {
    label: 'Run',
    items: [
      { label: 'Invitations', to: '/teacher/invitations', icon: 'invite', owner: 'Member 1' },
      { label: 'Live sessions', to: '/teacher/live', icon: 'live', owner: 'Member 2' },
    ],
  },
  {
    label: 'Review',
    items: [
      { label: 'Grading', to: '/teacher/grading', icon: 'grading', owner: 'Member 3' },
      { label: 'Integrity', to: integrityReviewPath, icon: 'shield', owner: 'Member 4' },
      { label: 'Results', to: '/teacher/results', icon: 'results', owner: 'Member 3' },
      { label: 'Analytics', to: '/teacher/analytics', icon: 'analytics', owner: 'Member 3' },
    ],
  },
]

export type OrganizationStanding = 'none' | 'member' | 'owner'

const MEMBERS: NavItem = { label: 'Members', to: '/teacher/organization/members', icon: 'users', owner: 'Member 1' }
const ORGANIZATION_SETTINGS: NavItem = {
  label: 'Settings', to: '/teacher/organization', icon: 'org', owner: 'Member 1', end: true, title: 'Organization settings',
}
const SET_UP: NavItem = { label: 'Set up organization', to: '/teacher/onboarding', icon: 'plus', owner: 'Member 1' }

const ORGANIZATION_ITEMS: Record<OrganizationStanding, NavItem[]> = {
  none: [SET_UP],
  member: [MEMBERS],
  owner: [MEMBERS, ORGANIZATION_SETTINGS],
}

export function teacherNavFor(standing: OrganizationStanding): NavGroup[] {
  return [...teacherWorkNav, { label: 'Organization', items: ORGANIZATION_ITEMS[standing] }]
}

export const teacherNav: NavGroup[] = teacherNavFor('owner')

export const adminNav: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', to: '/admin', icon: 'home', owner: 'Member 4', end: true },
      { label: 'Statistics', to: '/admin/statistics', icon: 'analytics', owner: 'Member 4' },
    ],
  },
  {
    label: 'Directory',
    items: [
      { label: 'Users', to: '/admin/users', icon: 'users', owner: 'Member 4' },
      { label: 'Organizations', to: '/admin/organizations', icon: 'org', owner: 'Member 4' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Exams', to: '/admin/exams', icon: 'exams', owner: 'Member 4' },
      { label: 'Active sessions', to: '/admin/sessions', icon: 'live', owner: 'Member 4' },
      { label: 'Integrity', to: '/admin/integrity', icon: 'shield', owner: 'Member 4' },
    ],
  },
  {
    label: 'Governance',
    items: [
      { label: 'Audit activity', to: '/admin/audit', icon: 'archive', owner: 'Member 4' },
      // { label: 'Settings', to: '/admin/settings', icon: 'settings', owner: 'Member 4', title: 'Platform settings' }, 
    ],
  },
]

export const studentNav: NavItem[] = [
  { label: 'Upcoming', to: '/student', icon: 'calendar', owner: 'Member 2', end: true },
  { label: 'In progress', to: '/student/in-progress', icon: 'play', owner: 'Member 2' },
  { label: 'Results', to: '/student/results', icon: 'results', owner: 'Member 3' },
  { label: 'Notifications', to: '/notifications', icon: 'bell', owner: 'Member 1' },
  { label: 'Profile', to: '/profile', icon: 'user', owner: 'Member 1' },
]

export const studentBottomBar = ['/student', '/student/results', '/notifications']

export const utilityNav: NavItem[] = [
  { label: 'Help', to: '/help', icon: 'help', owner: 'Member 1' },
  { label: 'Settings', to: '/profile', icon: 'settings', owner: 'Member 1' },
]

export const accountLinks: NavItem[] = [
  { label: 'Profile', to: '/profile', icon: 'user', owner: 'Member 1' },
  { label: 'Contacts', to: '/contacts', icon: 'contacts', owner: 'Member 1' },
  { label: 'Notifications', to: '/notifications', icon: 'bell', owner: 'Member 1' },
]

export function comingSoonRoutes(built: readonly string[]): { path: string; title: string; owner: Owner }[] {
  const all = [
    ...[...teacherNav, ...adminNav].flatMap((group) => [...group.items, ...(group.action ? [group.action] : [])]),
    ...studentNav,
    ...utilityNav,
    ...accountLinks,
  ]
  const seen = new Set<string>(built)
  const routes: { path: string; title: string; owner: Owner }[] = []
  for (const item of all) {
    if (seen.has(item.to)) continue
    seen.add(item.to)
    routes.push({ path: item.to.slice(1), title: item.title ?? item.label, owner: item.owner })
  }
  return routes
}
