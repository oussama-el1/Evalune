import type { ReactNode } from 'react'

export type EmptyArtVariant = 'page' | 'search' | 'lock' | 'upload'

/** The small line drawing of the design's empty states). */
export function EmptyArt({ variant = 'page' }: { variant?: EmptyArtVariant }) {
  return (
    <svg width="112" height="80" viewBox="0 0 112 80" fill="none" aria-hidden="true">
      <rect x="20" y="10" width="72" height="62" rx="6" stroke="var(--line-strong)" strokeWidth="1.5" />
      <path d="M38 62V36a18 18 0 0 1 36 0v6" stroke="var(--evergreen)" strokeWidth="2" strokeLinecap="square" />
      {variant === 'page' && <path d="M48 50l6 6 16-16" stroke="var(--signal)" strokeWidth="2" strokeLinecap="square" />}
      {variant === 'search' && (
        <>
          <circle cx="74" cy="50" r="9" stroke="var(--ocean)" strokeWidth="2" />
          <path d="M81 57l8 8" stroke="var(--ocean)" strokeWidth="2" strokeLinecap="square" />
        </>
      )}
      {variant === 'lock' && (
        <>
          <rect x="46" y="46" width="20" height="16" rx="2" stroke="var(--oxide)" strokeWidth="2" />
          <path d="M56 52v4" stroke="var(--oxide)" strokeWidth="2" />
        </>
      )}
      {variant === 'upload' && <path d="M56 62V44m-7 7l7-7 7 7" stroke="var(--signal-ink)" strokeWidth="2" strokeLinecap="square" />}
    </svg>
  )
}

/** "Nothing here yet": a drawing, a title, a sentence, an optional action. */
export function EmptyState({ title, body, action, art = 'page' }: {
  title: string
  body: string
  action?: ReactNode
  art?: EmptyArtVariant
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <EmptyArt variant={art} />
      <h3 className="mt-4 text-card font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-[14px] text-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
