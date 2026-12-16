import { useEffect, useState, type ReactNode } from 'react'
import { cx } from '@evalune/ui'
import { scrollToSection } from '@/components/scrollToSection'
import { Biro } from '../landing/pen'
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
 * A long legal text printed on a white sheet laid on the exam paper: title, date, sections numbered
 * by hand, and an "On this page" menu of anchor links.
 */
export function LegalDocument({ title, intro, sections }: { title: string; intro: ReactNode; sections: readonly LegalSection[] }) {
  const active = useActiveSection(sections)

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
      <title>{`${title} · Evalune`}</title>

      <nav aria-labelledby="toc-title" className="lg:sticky lg:top-24 lg:self-start">
        <p id="toc-title" className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">On this page</p>
        <ol className="mt-4 space-y-1 border-l border-dashed border-ink/20 text-[14px]">
          {sections.map((section, index) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                onClick={(event) => scrollToSection(event, `#${section.id}`)}
                aria-current={active === section.id ? 'location' : undefined}
                className={cx(
                  '-ml-px flex items-baseline gap-2.5 border-l-2 py-1.5 pl-3 hover:text-ink',
                  active === section.id ? 'border-oxide font-medium text-ink' : 'border-transparent text-ink-2',
                )}
              >
                <Biro className="w-5 shrink-0 text-[19px] leading-none">{index + 1}.</Biro>
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <article className="relative max-w-[760px] rounded-2xl border border-ink/10 bg-surface p-6 pl-10 shadow-[0_1px_0_rgb(16_40_33/0.04),0_30px_60px_-30px_rgb(16_40_33/0.18)] sm:p-12 sm:pl-16">
        <span className="pointer-events-none absolute bottom-0 left-6 top-0 w-px bg-oxide/30 sm:left-10" aria-hidden="true" />
        <h1 className="text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[42px]">{title}</h1>
        <p className="mt-3 text-meta text-muted">
          Last updated <time dateTime={legalInfo.updatedIso}>{legalInfo.updatedLabel}</time> · Questions:{' '}
          <a href={`mailto:${legalInfo.contactEmail}`} className="text-ever underline underline-offset-2">{legalInfo.contactEmail}</a>
        </p>
        <div className="legal-prose mt-6 text-body text-ink-2">{intro}</div>

        {sections.map((section, index) => (
          // scroll-mt leaves space above the heading when an anchor link scrolls to it.
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="mt-12 scroll-mt-24 border-t border-dashed border-ink/15 pt-8">
            <h2 id={`${section.id}-title`} className="flex items-baseline gap-3 text-section font-semibold text-ink">
              <Biro className="text-[30px] leading-none">{index + 1}.</Biro>
              {section.title}
            </h2>
            <div className="legal-prose text-body text-ink-2">{section.content}</div>
          </section>
        ))}
      </article>
    </div>
  )
}
