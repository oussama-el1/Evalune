import { useEffect, useState, type ReactNode } from 'react'
import { cx } from '@evalune/ui'
import { legalInfo } from './legalInfo'

export type LegalSection = {
  /** Used as the anchor in the URL (/privacy#your-rights), so keep it stable once published. */
  id: string
  title: string
  content: ReactNode
}

/**
 * Tracks which section is at the top of the screen, to highlight it in the "On this page" menu.
 * useEffect is right here: it connects React to something outside React (the browser's
 * IntersectionObserver) and disconnects on unmount.
 */
function useActiveSection(sections: readonly LegalSection[]) {
  const [active, setActive] = useState(sections[0]?.id)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return // old browsers and jsdom: no highlight
    const observer = new IntersectionObserver(
      (entries) => {
        const topmost = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (topmost) setActive(topmost.target.id)
      },
      // A section counts as "current" while its top is in the upper 30% of the screen.
      { rootMargin: '0px 0px -70% 0px' },
    )
    for (const { id } of sections) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [sections])
  return active
}

/**
 * A long legal text: title, date, numbered sections and an "On this page" menu of anchor links.
 * Based on `Legal` in reference/figma-make/src/features/public-auth/screens.tsx.
 */
export function LegalDocument({ title, intro, sections }: { title: string; intro: ReactNode; sections: readonly LegalSection[] }) {
  const active = useActiveSection(sections)
  const number = (index: number) => String(index + 1).padStart(2, '0')

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
      <title>{`${title} · Evalune`}</title>

      <nav aria-labelledby="toc-title" className="lg:sticky lg:top-8 lg:self-start">
        <p id="toc-title" className="text-meta font-medium uppercase tracking-[0.08em] text-muted">On this page</p>
        <ol className="mt-3 space-y-1 border-l border-line text-[14px]">
          {sections.map((section, index) => (
            <li key={section.id}>
              {/* A plain <a href="#id">: the browser scrolls to the element with that id. */}
              <a
                href={`#${section.id}`}
                aria-current={active === section.id ? 'location' : undefined}
                className={cx(
                  '-ml-px flex gap-2 border-l-2 py-1 pl-3 hover:text-ink',
                  active === section.id ? 'border-ever font-medium text-ink' : 'border-transparent text-muted',
                )}
              >
                <span className="font-mono text-meta">{number(index)}</span>
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <article className="max-w-[680px]">
        <h1 className="text-title font-semibold">{title}</h1>
        <p className="mt-2 text-meta text-muted">
          Last updated <time dateTime={legalInfo.updatedIso}>{legalInfo.updatedLabel}</time> · Questions:{' '}
          <a href={`mailto:${legalInfo.contactEmail}`} className="text-ever underline underline-offset-2">{legalInfo.contactEmail}</a>
        </p>
        <div className="legal-prose mt-6 text-body text-ink-2">{intro}</div>

        {sections.map((section, index) => (
          // scroll-mt leaves space above the heading when an anchor link scrolls to it.
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="mt-10 scroll-mt-8">
            <h2 id={`${section.id}-title`} className="text-section font-semibold text-ink">
              <span className="mr-3 font-mono text-card text-muted">{number(index)}</span>
              {section.title}
            </h2>
            <div className="legal-prose text-body text-ink-2">{section.content}</div>
          </section>
        ))}
      </article>
    </div>
  )
}
