import { Link, Outlet, ScrollRestoration } from 'react-router'
import { EvaluneLogo, EvaluneMark } from '@evalune/ui'

/* The frame around every public page (welcome, legal, help, system pages), from
   reference/figma-make/src/components/shells.tsx. Owner of app shells: Member 4. */

/** First focusable element: lets keyboard users jump past the header straight to the content. */
function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-[14px] focus:font-medium focus:text-ink focus:shadow"
    >
      Skip to main content
    </a>
  )
}

export function PublicHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5">
        <Link to="/" aria-label="Evalune home">
          <EvaluneLogo />
        </Link>
        <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
          <Link to="/privacy" className="hidden h-10 items-center px-3 text-[14px] text-ink-2 hover:text-ink sm:inline-flex">
            Privacy
          </Link>
          <Link to="/sign-in" className="inline-flex h-11 items-center px-3 text-[14px] font-medium text-ink hover:text-ever">
            Sign in
          </Link>
          <Link to="/sign-up" className="inline-flex h-10 items-center rounded-lg bg-ever px-4 text-[14px] font-medium text-white hover:bg-ever-700">
            Create account
          </Link>
        </nav>
      </div>
    </header>
  )
}

/** US-43: the Privacy Policy and Terms of Service links. In the design, this footer is on the public
    and sign-in pages only; the dashboards (teacher, student, admin) have none and link to Help. */
export function PublicFooter() {
  const link = 'text-ink-2 underline-offset-2 hover:text-ink hover:underline'
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 text-meta text-muted">
          <EvaluneMark size={20} tone="mono" />
          <span>© 2026 Evalune. Exam integrity without cameras.</span>
        </div>
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2 text-meta">
          <Link to="/privacy" className={link}>Privacy Policy</Link>
          <Link to="/terms" className={link}>Terms of Service</Link>
          <Link to="/help" className={link}>Help</Link>
          <Link to="/status" className={link}>System status</Link>
        </nav>
      </div>
    </footer>
  )
}

/**
 * A layout route: the router renders the matched child page in place of <Outlet />, so header and
 * footer are written once. tabIndex={-1} lets the skip link move focus into <main>.
 */
export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SkipLink />
      <PublicHeader />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-10 outline-none">
        <Outlet />
      </main>
      <PublicFooter />
      <ScrollRestoration />
    </div>
  )
}
