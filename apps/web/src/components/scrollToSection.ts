import type { MouseEvent } from 'react'

/*
 * Scrolls to an in-page section in code. A plain "#section" link changes the URL, which makes the
 * router's ScrollRestoration set the scroll position itself and sometimes cancel the smooth scroll,
 * so a first click could do nothing. The address bar still shows the section, and the router's
 * history state is kept so Back works.
 */
export function scrollToSection(event: MouseEvent<HTMLAnchorElement>, href: string) {
  const target = document.getElementById(href.slice(1))
  if (!target) return
  event.preventDefault()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  window.history.replaceState(window.history.state, '', href)
}
