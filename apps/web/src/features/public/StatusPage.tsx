import type { ReactNode } from 'react'
import { cx, Icon, type IconName } from '@evalune/ui'
import { Pen, PenWriting } from './landing/pen'

type Tone = 'neutral' | 'error' | 'success'

const toneClasses: Record<Tone, string> = {
  neutral: 'border-ink/15 text-biro',
  error: 'border-oxide/40 text-oxide',
  success: 'border-leaf/40 text-leaf',
}

/** A number code such as "404" is written by the red pen and circled; other codes are printed small. */
function isNumberCode(code: string) {
  return /^\d{3}$/.test(code)
}

/**
 * One centred message on the exam paper: the code written by hand (or an icon), a title, a sentence
 * and actions. Every system page (403, 404, 500, maintenance, signed out, session expired) is this
 * component with different props.
 */
export function StatusPage({ code, title, body, icon, actions, tone = 'neutral' }: {
  code?: string
  title: string
  body: string
  icon: IconName
  actions: ReactNode
  tone?: Tone
}) {
  const written = code !== undefined && isNumberCode(code)

  return (
    <div className="mx-auto flex min-h-[52vh] max-w-[560px] flex-col items-center justify-center py-8 text-center">
      {/* React 19 moves a <title> rendered anywhere into <head>: this sets the browser tab text. */}
      <title>{`${title} · Evalune`}</title>

      {written ? (
        <p aria-hidden="true">
          <Pen mark="circle" delay={700}>
            <PenWriting delay={150} className="px-3 text-[96px] font-bold">{code}</PenWriting>
          </Pen>
        </p>
      ) : (
        <span className={cx('flex h-14 w-14 items-center justify-center rounded-full border bg-surface', toneClasses[tone])}>
          <Icon name={icon} size={22} />
        </span>
      )}

      {code && !written && <p className="mt-5 font-mono text-[12px] uppercase tracking-[0.12em] text-muted">{code}</p>}
      {written && <p className="sr-only">Error {code}</p>}

      <h1 className={cx(written ? 'mt-10' : 'mt-6', 'text-[32px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[40px]')}>{title}</h1>
      <p className="mt-4 max-w-[460px] text-[16px] leading-[1.6] text-ink-2">{body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">{actions}</div>
    </div>
  )
}
