import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { OAuthProviderSegment } from '@evalune/contracts'
import { isSafeNext } from './landing'

export function oauthStartHref(segment: OAuthProviderSegment, next?: string | null): string {
  const path = `/api/v1/auth/oauth/${segment}/start`
  return next && isSafeNext(next) ? `${path}?next=${encodeURIComponent(next)}` : path
}

export function oauthLinkStartHref(segment: OAuthProviderSegment): string {
  return `/api/v1/auth/oauth/${segment}/link/start`
}

export function OAuthButtons({ verb = 'Continue', next }: { verb?: 'Continue' | 'Sign up'; next?: string | null }) {
  const base = 'flex h-12 items-center justify-center gap-3 rounded-lg text-[15px] font-medium transition-colors'
  return (
    <div className="grid gap-2.5">
      <a href={oauthStartHref('google', next)} className={`${base} border border-line-strong bg-white text-[#1F1F1F] hover:bg-[#F8F9FA]`}>
        <GoogleMark />
        {verb} with Google
      </a>
      <a href={oauthStartHref('42', next)} className={`${base} bg-[#000] text-white hover:bg-[#222]`}>
        <FortyTwoMark />
        {verb} with 42
      </a>
      <p className="text-center text-meta text-muted">
        By continuing with Google or 42 you accept the{' '}
        <Link to="/terms" className="font-medium text-ever hover:underline">Terms of Service</Link> and the{' '}
        <Link to="/privacy" className="font-medium text-ever hover:underline">Privacy Policy</Link>.
      </p>
    </div>
  )
}

export function OrDivider({ children = 'or with email' }: { children?: ReactNode }) {
  return (
    <div className="my-6 flex items-center gap-3 text-meta text-muted">
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
      {children}
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
    </div>
  )
}

export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

export function FortyTwoMark() {
  return (
    <svg width="20" height="14" viewBox="0 0 57 40" aria-hidden="true" fill="currentColor">
      <path d="M0 23.6h21.2V40h10.6V20.4H10.6L31.8 0H21.2L0 20.4z" />
      <path d="M36.4 10.2L46.8 0H36.4zM46.8 10.2L36.4 20.4v10.2h10.4V20.4L57 10.2V0H46.8zM57 20.4L46.8 30.6H57z" />
    </svg>
  )
}
