import type { ButtonHTMLAttributes, Ref } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { Tooltip } from './Tooltip'

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: IconName
  label: string
  tone?: 'default' | 'danger'
  size?: 'sm' | 'md'
  tooltip?: boolean
  ref?: Ref<HTMLButtonElement>
}

/** A square button with only an icon */
export function IconButton({ icon, label, tone = 'default', size = 'md', tooltip = true, className, type = 'button', ref, ...rest }: IconButtonProps) {
  const button = (
    <button
      {...rest}
      ref={ref}
      type={type}
      aria-label={label}
      className={cx(
        'inline-flex items-center justify-center rounded-lg text-ink-2 transition-colors duration-150 hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' ? 'h-8 w-8' : 'h-10 w-10',
        tone === 'danger' && 'hover:bg-oxide-100/60 hover:text-oxide',
        className,
      )}
    >
      <Icon name={icon} size={size === 'sm' ? 16 : 20} />
    </button>
  )
  return tooltip ? <Tooltip label={label}>{button}</Tooltip> : button
}
