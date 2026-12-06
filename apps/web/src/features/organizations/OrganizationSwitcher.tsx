import { useNavigate } from 'react-router'
import type { UserOrganization } from '@evalune/contracts'
import { Icon, Menu, type MenuItem } from '@evalune/ui'
import { useSession } from '@/lib/session'
import { chooseOrganization, useCurrentOrganization } from './current-organization'

const MENU_NAME_LENGTH = 30

export function OrganizationSwitcher() {
  const { state } = useSession()
  const current = useCurrentOrganization()
  const navigate = useNavigate()
  if (state.status !== 'signed-in' || !current) return null

  const items: MenuItem[] = [
    ...state.session.organizations.map((organization) => ({
      label: shortName(organization.name),
      icon: organization.id === current.id ? ('check' as const) : ('org' as const),
      onSelect: () => chooseOrganization(organization.id),
    })),
    { label: 'Create organization', icon: 'plus', onSelect: () => navigate('/teacher/onboarding?new=1') },
  ]

  return (
    <div className="px-3 pt-3">
      <Menu
        label="Your organizations"
        align="left"
        items={items}
        trigger={(props) => (
          <button
            {...props}
            type="button"
            aria-label={`Organization: ${current.name}. Switch organization`}
            className="flex w-[224px] items-center gap-3 rounded-lg border border-line px-3 py-2 text-left hover:border-line-strong"
          >
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-ever-100 text-[12px] font-bold text-ever">
              {initialsOf(current.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-ink" title={current.name}>{current.name}</span>
              <span className="block text-[12px] text-muted">{roleName(current)}</span>
            </span>
            <Icon name="chevronD" size={14} className="shrink-0 text-muted" />
          </button>
        )}
      />
    </div>
  )
}

function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((word) => /^[\p{L}\p{N}]/u.test(word))
  return words.slice(0, 2).map((word) => word[0]!.toUpperCase()).join('')
}

function shortName(name: string): string {
  return name.length > MENU_NAME_LENGTH ? `${name.slice(0, MENU_NAME_LENGTH - 1).trimEnd()}…` : name
}

function roleName(organization: UserOrganization): string {
  return organization.role === 'owner' ? 'Owner' : 'Member'
}
