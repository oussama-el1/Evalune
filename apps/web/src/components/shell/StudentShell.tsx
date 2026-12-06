import { useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useMatch } from 'react-router'
import { cx, EvaluneLogo, Icon } from '@evalune/ui'
import type { CurrentUser } from '@evalune/contracts'
import { AccountMenu } from './AccountMenu'
import { AppFooter } from './AppFooter'
import { Bell } from '@/features/notifications/Bell'
import { NavItemLink } from './NavItemLink'
import { NavSheet } from './NavSheet'
import { studentBottomBar, studentNav, utilityNav } from './navigation'
import type { SignOutControls } from './useSignOut'

/**
 * StudentShell: The student sidebar.
 */
export function StudentShell({ user, signOut, children, waitingRoom = false }: {
  user: CurrentUser; signOut: SignOutControls; children?: ReactNode; waitingRoom?: boolean
})
{
  const [moreOpen, setMoreOpen] = useState(false)
  const lobby = useMatch('/student/exams/:examId/lobby')
  const bottom = studentBottomBar.map((to) => studentNav.find((item) => item.to === to)!)
  const more = [
    ...studentNav.filter((item) => !studentBottomBar.includes(item.to)),
    { label: 'Contacts', to: '/contacts', icon: 'contacts' as const, owner: 'Member 1' as const },
    utilityNav[0]!,
  ]

  return (
    <div className="flex min-h-screen flex-col bg-canvas pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-5">
          <Link to="/student" aria-label="Evalune, your dashboard">
            <EvaluneLogo size={24} />
          </Link>
          <span aria-hidden="true" className="hidden h-5 w-px bg-line sm:block" />
          <span className="hidden text-meta text-muted sm:block">Student</span>
          <div className="flex-1" />
          <Bell />
          <AccountMenu user={user} roleLabel="Student" signOut={signOut} />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1200px] flex-1 gap-8 px-5 py-8">
        {!lobby && !waitingRoom && <nav aria-label="Student" className="hidden w-[196px] shrink-0 md:block">
          <ul className="sticky top-24 flex flex-col gap-0.5">
            {studentNav.map((item) => (
              <NavItemLink key={item.to} item={item} dense />
            ))}
            <li className="mt-4 border-t border-line pt-3">
              <button
                type="button"
                onClick={() => void signOut.signOut()}
                disabled={signOut.signingOut}
                className="flex h-10 w-full items-center gap-3 pl-4 text-[14px] text-muted hover:text-oxide disabled:opacity-50"
              >
                <Icon name="logout" size={18} />
                Sign out
              </button>
            </li>
          </ul>
        </nav>}
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          {children ?? <Outlet />}
        </main>
      </div>
      {!waitingRoom && <AppFooter className="mx-5 xl:mx-auto xl:w-full xl:max-w-[1160px]" />}

      { !lobby && 
        <nav aria-label="Student, phone" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-surface md:hidden">
          {bottom.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cx('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px]', isActive ? 'font-semibold text-ever' : 'text-muted')
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span aria-hidden="true" className="absolute top-0 h-[3px] w-8 bg-ever" />}
                  <Icon name={item.icon} size={20} />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(true)}
            className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] text-muted"
          >
            <Icon name="more" size={20} />
            More
          </button>
        </nav>
      }
      <NavSheet open={moreOpen} onClose={() => setMoreOpen(false)} side="bottom" label="More">
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        <ul>
          {more.map((item) => (
            <li key={item.to}>
              <Link to={item.to} className="flex h-12 items-center gap-3 border-b border-line px-2 text-[15px]">
                <Icon name={item.icon} />
                {item.label}
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false)
                void signOut.signOut()
              }}
              className="flex h-12 w-full items-center gap-3 px-2 text-[15px] text-oxide"
            >
              <Icon name="logout" />
              Sign out
            </button>
          </li>
        </ul>
      </NavSheet>
    </div>
  )
}
