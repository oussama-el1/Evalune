/* Evalune logo (owner: Member 1), copied from reference/figma-make/src/foundations/Logo.tsx.
 * The mark: an open doorway arch and a checking stroke that passes through it. */

type Tone = 'brand' | 'mono' | 'inverse'

export function EvaluneMark({ size = 28, tone = 'brand', className = '' }: { size?: number; tone?: Tone; className?: string }) {
  const arch = tone === 'inverse' ? '#FFFFFF' : tone === 'mono' ? 'currentColor' : 'var(--evergreen)'
  const check = tone === 'inverse' ? '#F2B705' : tone === 'mono' ? 'currentColor' : 'var(--evergreen-700)'
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <path d="M6 28V13a10 10 0 0 1 20 0v3" stroke={arch} strokeWidth="3.25" strokeLinecap="square" />
      <path d="M12 20.5l4.5 4.5L28 13.5" stroke={check} strokeWidth="3.25" strokeLinecap="square" strokeLinejoin="miter" />
    </svg>
  )
}

/** Mark + wordmark. Decorative: when it is a link, put the accessible name on the link ("Evalune home"). */
export function EvaluneLogo({ size = 26, tone = 'brand', className = '' }: { size?: number; tone?: Tone; className?: string }) {
  return (
    <span className={'inline-flex items-center gap-2 ' + className}>
      <EvaluneMark size={size} tone={tone} />
      <span className={'font-semibold text-[19px] leading-none tracking-[-0.012em] ' + (tone === 'inverse' ? 'text-white' : 'text-ink')}>
        Evalune
      </span>
    </span>
  )
}
