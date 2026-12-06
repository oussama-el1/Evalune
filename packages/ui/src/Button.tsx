import type { ButtonHTMLAttributes } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger' | 'success'
export type ButtonSize = 'sm' | 'md' | 'lg'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-ever text-white hover:bg-ever-700 active:translate-y-px border border-ever',
  secondary: 'bg-surface text-ink border border-line-strong hover:bg-surface-2 hover:border-ink-2/40',
  tertiary: 'text-ever hover:bg-ever-50 border border-transparent',
  danger: 'bg-oxide text-white border border-oxide hover:brightness-95',
  success: 'bg-leaf-100 text-leaf border border-leaf/30',
}
const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-meta gap-1.5',
  md: 'h-10 px-4 text-[14px] gap-2',
  lg: 'h-12 px-5 text-body gap-2',
}

/**
 * The look of a button as a class string. Used by <Button> and by anything that must look like a
 * button but is a link (the web app's <LinkButton>), so both stay identical.
 */
export function buttonClasses({ variant = 'secondary', size = 'md' }: { variant?: ButtonVariant; size?: ButtonSize } = {}) {
  return cx(
    'inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[background,border,transform,color] duration-150 ease-out disabled:opacity-50 disabled:cursor-not-allowed',
    variants[variant],
    sizes[size],
  )
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className="animate-spin" aria-hidden="true">
      <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="2" />
      <path d="M17 10a7 7 0 0 0-7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  iconRight?: IconName
  /** Shows a spinner and disables the button while an action runs. */
  loading?: boolean
}

export function Button({ variant, size = 'md', icon, iconRight, loading, children, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={rest.disabled || loading}
      aria-busy={loading || undefined}
      className={cx(buttonClasses({ variant, size }), className)}
    >
      {loading ? <Spinner /> : icon && <Icon name={icon} size={size === 'sm' ? 16 : 18} />}
      {children}
      {iconRight && !loading && <Icon name={iconRight} size={16} />}
    </button>
  )
}
