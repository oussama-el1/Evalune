import { useEffect, useState } from 'react'
import { cx } from './cx'

const BACKGROUNDS = ['#E3EEEA', '#E2ECF1', '#F0EDE4', '#E8E6EE', '#E1F0E9']

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((word) => word && !word.endsWith('.'))
  return words.slice(0, 2).map((word) => [...word][0]!.toUpperCase()).join('') || '?'
}

function backgroundFor(name: string): string {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) | 0
  return BACKGROUNDS[Math.abs(hash) % BACKGROUNDS.length]!
}

/**
 * A round avatar: the image when there is one, the initials otherwise.
 */
export function Avatar({ name, src, size = 32, label, className }: {
  name: string
  src?: string | null
  size?: number
  label?: string
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src]) // a new link deserves a new try
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }
  const box = { width: size, height: size }

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={label ?? ''}
        aria-hidden={label ? undefined : true}
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className={cx('shrink-0 rounded-full object-cover', className)}
        style={box}
      />
    )
  }
  return (
    <span
      {...a11y}
      className={cx('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-ink-2', className)}
      style={{ ...box, background: backgroundFor(name), fontSize: Math.round(size * 0.38) }}
    >
      {initials(name)}
    </span>
  )
}
