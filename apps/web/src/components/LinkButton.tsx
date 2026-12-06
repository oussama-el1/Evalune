import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { buttonClasses, cx, Icon, type ButtonSize, type ButtonVariant, type IconName } from '@evalune/ui'

/**
 * A link that looks like a button. It navigates, so it must be an <a> (a real link: middle-click,
 * "open in new tab" and screen readers all work), not a <button> with an onClick.
 * It lives in the web app, not in @evalune/ui, because it depends on the router.
 */
export function LinkButton({ to, state, variant, size, icon, children, className, 'aria-label': ariaLabel }: {
  to: string
  state?: unknown
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  children: ReactNode
  className?: string
  'aria-label'?: string
}) {
  return (
    <Link to={to} state={state} aria-label={ariaLabel} className={cx(buttonClasses({ variant, size }), className)}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </Link>
  )
}
