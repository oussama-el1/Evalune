import { createContext, useContext, useEffect, useState, type ReactNode, type MouseEvent } from 'react'

export type Params = Record<string, string>
function current() { return window.location.hash.replace(/^#/, '') || '/' }

export function navigate(to: string) {
  if (current() === to) return
  window.location.hash = to
  window.scrollTo({ top: 0 })
}

export function matchPath(pattern: string, path: string): Params | null {
  const p = pattern.split('/').filter(Boolean)
  const s = path.split('?')[0].split('/').filter(Boolean)
  if (p.length !== s.length) return null
  const params: Params = {}
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i])
    else if (p[i] !== s[i]) return null
  }
  return params
}

const RouteCtx = createContext<{ path: string; params: Params }>({ path: '/', params: {} })
export const RouteProvider = RouteCtx.Provider
export function useRoute() { return useContext(RouteCtx) }

export function usePath() {
  const [path, setPath] = useState(current())
  useEffect(() => {
    const on = () => setPath(current())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return path
}

export default function Link({ to, className, children, onClick, ...rest }: { to: string; className?: string; children: ReactNode; onClick?: () => void; 'aria-label'?: string; title?: string; 'aria-current'?: 'page' | undefined }) {
  return (
    <a href={'#' + to} className={className} {...rest}
      onClick={(e: MouseEvent) => { e.preventDefault(); onClick?.(); navigate(to) }}>
      {children}
    </a>
  )
}
