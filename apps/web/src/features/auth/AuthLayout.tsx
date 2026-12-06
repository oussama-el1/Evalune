import { Outlet } from 'react-router'
import { Icon, type IconName } from '@evalune/ui'

const REASONS: [IconName, string, string][] = [
  ['shield', 'No camera, microphone, or screen recording', 'Integrity checks rely on browser signals. Teachers review every alert.'],
  ['clock', 'Server-held timer and autosave', 'Answers are confirmed by the server. A dropped connection never resets the clock.'],
  ['grading', 'Teacher decides every grade', 'Short-answer suggestions run on Evalune servers and are never published without review.'],
]

export function AuthLayout() {
  return (
    <div className="grid gap-10 lg:grid-cols-[440px_1fr] lg:py-6">
      <div className="rounded-xl border border-line bg-surface p-6 sm:p-8">
        <Outlet />
      </div>
      <aside aria-label="Why Evalune" className="hidden lg:block">
        <ul className="flex h-full max-w-md flex-col justify-center gap-8 border-l border-line pl-10">
          {REASONS.map(([icon, title, body]) => (
            <li key={title} className="flex gap-4">
              <Icon name={icon} className="mt-0.5 text-ever" size={20} />
              <div>
                <p className="text-card font-semibold">{title}</p>
                <p className="mt-1 text-[14px] text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
