import type { ReactNode } from 'react'

/**
 * The top of a page: the page's only <h1>, a description and the page's main actions. Breadcrumbs need router links, so the app passes them in `breadcrumb`.
 */
export function PageHeader({ title, eyebrow, description, actions, breadcrumb }: {
  title: string
  eyebrow?: string
  description?: ReactNode
  actions?: ReactNode
  breadcrumb?: ReactNode
}) {
  return (
    <header className="mb-6">
      {breadcrumb}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-meta font-medium uppercase tracking-[0.08em] text-muted">{eyebrow}</p>}
          <h1 className="text-[26px] leading-[34px] font-semibold tracking-[-0.015em] text-ink md:text-title">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-body text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
