import { useEffect } from 'react'
import { RouteProvider, matchPath, usePath } from './lib/router'
import { StoreProvider, useStore } from './lib/store'
import { Toaster } from './components/ui'
import { DemoBar, RoleShell } from './components/shells'
import { screenManifest } from './screenManifest'
import { AuthSignIn, SystemForbidden, SystemNotFound } from './features/public-auth/screens'
import DevScreenBoundary from './components/DevScreenBoundary'

function Routes() {
  const path = usePath(); const { role } = useStore()
  let hit: { entry: (typeof screenManifest)[number]; params: Record<string, string> } | null = null
  for (const entry of screenManifest) { const params = matchPath(entry.path, path); if (params) { hit = { entry, params }; break } }
  useEffect(() => { document.title = hit ? `${hit.entry.id} · Evalune` : 'Evalune' }, [hit?.entry.id])
  if (!hit) return <SystemNotFound />
  const { entry, params } = hit
  const C = entry.component
  let body = <C />
  if (entry.roles !== 'all' && !entry.roles.includes(role)) body = role === 'visitor' ? <AuthSignIn /> : <SystemForbidden />
  else if (entry.shell === 'role') body = <RoleShell><C /></RoleShell>
  if (import.meta.env.DEV && import.meta.env.MODE !== 'production' && entry.area === 'product-map') body = <DevScreenBoundary key={path} screen={entry.id}>{body}</DevScreenBoundary>
  return <RouteProvider value={{ path, params }}><div key={path.split('?')[0]} className="anim-fade">{body}</div></RouteProvider>
}

export default function App() {
  return <StoreProvider><Routes /><Toaster /><DemoBar /></StoreProvider>
}
