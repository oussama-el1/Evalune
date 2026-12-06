import { isRouteErrorResponse, useRouteError } from 'react-router'
import { Button } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { StatusPage } from './StatusPage'

/* SystemForbidden, SystemNotFound, SystemError and SystemMaintenance from the prototype. */

/** 403: signed in, but this page belongs to another role or organization. */
export function ForbiddenPage() {
  return (
    <StatusPage
      tone="error"
      icon="lock"
      code="403"
      title="You don't have access to this page"
      body="This page belongs to a different role or organization. If you think this is a mistake, ask the organization owner."
      actions={<LinkButton to="/" variant="primary">Go to my dashboard</LinkButton>}
    />
  )
}

/** 404: no route matches the URL (the `*` route), or a page reported that its data does not exist. */
export function NotFoundPage() {
  return (
    <StatusPage
      icon="search"
      code="404"
      title="Page not found"
      body="The link may be mistyped, or the exam was archived."
      actions={<LinkButton to="/" variant="primary">Go home</LinkButton>}
    />
  )
}

/** 500: something failed on our side. Also shown at /500. */
export function ServerErrorPage() {
  return (
    <StatusPage
      tone="error"
      icon="alert"
      code="500"
      title="Something went wrong"
      body="The request failed on our side. Your work was not lost. Try again in a moment."
      actions={
        <>
          <Button variant="primary" onClick={() => window.location.reload()}>Try again</Button>
          <LinkButton to="/status">System status</LinkButton>
        </>
      }
    />
  )
}

export function MaintenancePage() {
  return (
    <StatusPage
      icon="settings"
      title="Scheduled maintenance"
      body="Evalune is briefly unavailable while we update it. Your saved work is safe. Try again in a few minutes."
      actions={<LinkButton to="/status">System status</LinkButton>}
    />
  )
}

/**
 * The router's error boundary (`errorElement`). When a page throws while rendering, or a loader
 * throws a Response, the router shows this instead of the page. A thrown 404 or 403 response gets
 * its own page; anything else is a 500.
 */
export function RouteErrorPage() {
  const error = useRouteError()
  if (isRouteErrorResponse(error)) {
    if (error.status === 404) return <NotFoundPage />
    if (error.status === 403) return <ForbiddenPage />
  }
  return <ServerErrorPage />
}
