import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { cx, EvaluneLogo, EvaluneMark } from '@evalune/ui'
import { HeaderAccount } from '@/features/auth/HeaderAccount'
import { useLightTheme } from '@/lib/theme'
import { scrollToSection } from './scrollToSection'
import { SkipLink } from './SkipLink'
import { Toaster } from './toast/Toaster'

/* The frame around every public page (welcome, legal, help, system pages). Owner of app shells: Member 4. */

const headerLinkLook = 'h-10 items-center rounded-lg px-3 text-[14px] text-muted transition-colors hover:text-ink'
const headerLink = cx('inline-flex', headerLinkLook)
/* Help and Privacy hide on phones so the account buttons keep their room ("inline-flex" and "hidden" together would conflict). */
const headerLinkFromTablet = cx('hidden sm:inline-flex', headerLinkLook)

/** Section links of the welcome page; other public pages show Help and Privacy instead. */
const landingSections = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#features', label: 'Features' },
  { href: '#privacy', label: 'Privacy' },
]

export function PublicHeader({ landing = false }: { landing?: boolean }) {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-[#FBFCFB]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5">
        <Link to="/" aria-label="Evalune home" className="rounded-lg">
          <EvaluneLogo />
        </Link>

        {landing && (
          <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
            {landingSections.map((section) => (
              <a key={section.href} href={section.href} onClick={(event) => scrollToSection(event, section.href)} className={headerLink}>
                {section.label}
              </a>
            ))}
          </nav>
        )}

        <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
          {!landing && (
            <>
              <Link to="/help" className={headerLinkFromTablet}>Help</Link>
              <Link to="/privacy" className={headerLinkFromTablet}>Privacy</Link>
            </>
          )}
          {/* Sign in / Create account, or the signed-in user and Sign out (Member 1, auth). */}
          <HeaderAccount />
        </nav>
      </div>
    </header>
  )
}

const footerLink = 'text-[14px] text-muted transition-colors hover:text-ink'

/** US-43: the Privacy Policy and Terms of Service links on public and sign-in pages.
    Signed-in pages use the smaller `AppFooter` (A47). */
export function PublicFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <EvaluneLogo />
          <p className="mt-4 max-w-[320px] text-[14px] leading-[1.6] text-muted">
            Online exams for schools and universities: import, secure exam, AI-assisted grading. The teacher always decides.
          </p>
        </div>

        <nav aria-label="Product">
          <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-ink/60">Product</p>
          <ul className="mt-4 space-y-3">
            <li><Link to="/#how-it-works" className={footerLink}>How it works</Link></li>
            <li><Link to="/#features" className={footerLink}>Features</Link></li>
            <li><Link to="/sign-up" className={footerLink}>Create account</Link></li>
          </ul>
        </nav>

        <nav aria-label="Legal">
          <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-ink/60">Legal and help</p>
          <ul className="mt-4 space-y-3">
            <li><Link to="/privacy" className={footerLink}>Privacy Policy</Link></li>
            <li><Link to="/terms" className={footerLink}>Terms of Service</Link></li>
            <li><Link to="/help" className={footerLink}>Help</Link></li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-5 py-6 text-[13px] text-muted">
          <EvaluneMark size={18} tone="mono" />
          <span>© 2026 Evalune. Online exams for schools and universities.</span>
        </div>
      </div>
    </footer>
  )
}

/**
 * A layout route: the router renders the matched child page in place of <Outlet />, so header and
 * footer are written once. tabIndex={-1} lets the skip link move focus into <main>.
 * Every public page sits on the ruled paper (.ev-paper). The welcome page is full width; the other
 * public pages keep the centred content area, written to the right of the red margin line.
 */
export function PublicLayout() {
  const landing = useLocation().pathname === '/'
  useLightTheme()

  return (
    <div className="ev-paper flex min-h-screen flex-col">
      <SkipLink />
      <PublicHeader landing={landing} />
      <main
        id="main"
        tabIndex={-1}
        className={cx('w-full flex-1 outline-none', !landing && 'mx-auto max-w-[1200px] px-5 py-10 sm:py-14 sm:pl-12')}
      >
        <Outlet />
      </main>
      <PublicFooter />
      <Toaster />
      <ScrollRestoration />
    </div>
  )
}
