import { Link } from 'react-router'
import { cx } from '@evalune/ui'

const LINK = 'underline-offset-2 hover:text-ink hover:underline'

/** US-43: the legal pages stay one click away on every signed-in page (A47). */
export function AppFooter({ className }: { className?: string }) {
  return (
    <footer className={cx('border-t border-line', className)}>
      <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2 py-4 text-meta text-muted">
        <Link to="/privacy" className={LINK}>Privacy Policy</Link>
        <Link to="/terms" className={LINK}>Terms of Service</Link>
        <Link to="/help" className={LINK}>Help</Link>
      </nav>
    </footer>
  )
}
