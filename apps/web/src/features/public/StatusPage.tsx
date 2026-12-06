import type { ReactNode } from 'react'
import { cx, Icon, type IconName } from '@evalune/ui'

type Tone = 'neutral' | 'error' | 'success'

const toneClasses: Record<Tone, string> = {
  neutral: 'bg-ever-100 text-ever',
  error: 'bg-oxide-100 text-oxide',
  success: 'bg-leaf-100 text-leaf',
}

/**
 * One centred message with an icon, an optional code, a title, a sentence and actions.
 * Every system page (403, 404, 500, maintenance) is this component with different props.
 * From `StatusPage` in reference/figma-make/src/features/public-auth/screens.tsx.
 */
export function StatusPage({ code, title, body, icon, actions, tone = 'neutral' }: {
  code?: string
  title: string
  body: string
  icon: IconName
  actions: ReactNode
  tone?: Tone
}) {
  return (
    <div className="mx-auto max-w-[440px] py-10 text-center">
      {/* React 19 moves a <title> rendered anywhere into <head>: this sets the browser tab text. */}
      <title>{`${title} · Evalune`}</title>
      <span className={cx('mx-auto flex h-12 w-12 items-center justify-center rounded-full', toneClasses[tone])}>
        <Icon name={icon} />
      </span>
      {code && <p className="mt-5 font-mono text-meta text-muted">{code}</p>}
      <h1 className="mt-2 text-section font-semibold">{title}</h1>
      <p className="mt-2 text-[14px] text-muted">{body}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>
    </div>
  )
}
