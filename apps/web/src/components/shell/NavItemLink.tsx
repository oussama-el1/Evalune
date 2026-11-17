import { NavLink } from 'react-router'
import { cx, Icon, Tooltip } from '@evalune/ui'
import type { NavItem } from './navigation'

export function NavItemLink({ item, compact = false, dense = false }: { item: NavItem; compact?: boolean; dense?: boolean }) {
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      aria-label={compact ? item.label : undefined}
      className={({ isActive }) =>
        cx(
          'group/nav relative flex items-center gap-3 rounded-md text-[14px] transition-colors duration-150',
          dense ? 'h-10' : 'h-11',
          compact ? 'w-full justify-center px-0' : 'pl-4 pr-2',
          isActive ? 'bg-ever-50 font-semibold text-ever' : 'text-ink-2 hover:bg-canvas hover:text-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            aria-hidden="true"
            className={cx(
              'absolute bottom-2 left-0 top-2 w-[3px] origin-center bg-ever transition-transform duration-200',
              isActive ? 'scale-y-100' : 'scale-y-0',
            )}
          />
          <Icon name={item.icon} size={19} />
          {!compact && <span className="flex-1 truncate">{item.label}</span>}
        </>
      )}
    </NavLink>
  )
  return compact ? (
    <li>
      <Tooltip label={item.label} side="right" strategy="fixed" className="w-full">{link}</Tooltip>
    </li>
  ) : (
    <li>{link}</li>
  )
}
