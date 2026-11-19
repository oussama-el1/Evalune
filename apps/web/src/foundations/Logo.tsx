/* Evalune mark: two interlocking forms — an open page/doorway arch and a checking stroke that passes through it. */
export function EvaluneMark({
  size = 28,
  tone = 'brand',
  className = '',
}: {
  size?: number;
  tone?: 'brand' | 'mono' | 'inverse';
  className?: string;
}) {
  const a = tone === 'inverse' ? '#FFFFFF' : tone === 'mono' ? 'currentColor' : 'var(--evergreen)';
  const b = tone === 'inverse' ? '#F2B705' : tone === 'mono' ? 'currentColor' : 'var(--evergreen-700)';

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <g id="mark-doorway">
        <path d="M6 28V13a10 10 0 0 1 20 0v3" stroke={a} strokeWidth="3.25" strokeLinecap="square" />
      </g>
      <g id="mark-check">
        <path d="M12 20.5l4.5 4.5L28 13.5" stroke={b} strokeWidth="3.25" strokeLinecap="square" strokeLinejoin="miter" />
      </g>
    </svg>
  );
}

export function EvaluneLogo({
  size = 26,
  tone = 'brand',
  className = '',
}: {
  size?: number;
  tone?: 'brand' | 'mono' | 'inverse';
  className?: string;
}) {
  return (
    <span className={'inline-flex items-center gap-2 ' + className} aria-label="Evalune">
      <EvaluneMark size={size} tone={tone} />
      <span
        className={'font-semibold tracking-[-0.01em] text-[19px] leading-none ' + (tone === 'inverse' ? 'text-white' : 'text-ink')}
        style={{ wordSpacing: 0, letterSpacing: '-0.012em' }}
      >
        Eval<span style={{ letterSpacing: '0.01em' }}>une</span>
      </span>
    </span>
  );
}

export function AppIcon({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Evalune app mark">
      <rect width="64" height="64" rx="14" fill="#123F36" />
      <g transform="translate(16 15)">
        <path d="M6 28V13a10 10 0 0 1 20 0v3" stroke="#fff" strokeWidth="3.25" strokeLinecap="square" fill="none" />
        <path d="M12 20.5l4.5 4.5L28 13.5" stroke="#F2B705" strokeWidth="3.25" strokeLinecap="square" fill="none" />
      </g>
    </svg>
  );
}

/* Small diagram used by empty states, derived from mark geometry. */
export function EmptyArt({ variant = 'page' }: { variant?: 'page' | 'search' | 'lock' | 'upload' }) {
  return (
    <svg width="112" height="80" viewBox="0 0 112 80" fill="none" aria-hidden="true">
      <rect x="20" y="10" width="72" height="62" rx="6" stroke="var(--line-strong)" strokeWidth="1.5" />
      <path d="M38 62V36a18 18 0 0 1 36 0v6" stroke="var(--evergreen)" strokeWidth="2" strokeLinecap="square" />
      {variant === 'page' && <path d="M48 50l6 6 16-16" stroke="var(--signal)" strokeWidth="2" strokeLinecap="square" />}
      {variant === 'search' && (
        <>
          <circle cx="74" cy="50" r="9" stroke="var(--ocean)" strokeWidth="2" />
          <path d="M81 57l8 8" stroke="var(--ocean)" strokeWidth="2" strokeLinecap="square" />
        </>
      )}
      {variant === 'lock' && (
        <>
          <rect x="46" y="46" width="20" height="16" rx="2" stroke="var(--oxide)" strokeWidth="2" />
          <path d="M56 52v4" stroke="var(--oxide)" strokeWidth="2" />
        </>
      )}
      {variant === 'upload' && <path d="M56 62V44m-7 7l7-7 7 7" stroke="var(--signal-ink)" strokeWidth="2" strokeLinecap="square" />}
    </svg>
  );
}

export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function FortyTwoMark() {
  return (
    <svg width="20" height="14" viewBox="0 0 57 40" aria-hidden="true" fill="currentColor">
      <path d="M0 23.6h21.2V40h10.6V20.4H10.6L31.8 0H21.2L0 20.4z" />
      <path d="M36.4 10.2L46.8 0H36.4zM46.8 10.2L36.4 20.4v10.2h10.4V20.4L57 10.2V0H46.8zM57 20.4L46.8 30.6H57z" />
    </svg>
  );
}
