import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '@/app/routes'
import { SessionProvider } from '@/lib/session'

/**
 * Renders the real app routes at a given URL, inside the SessionProvider like the real App (pages
 * read the session). A memory router keeps the URL in memory instead of the address bar, which is
 * what tests need. Tests stub `fetch` for the API calls (GET /auth/session first).
 */
export function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  return { router, ...render(<SessionProvider><RouterProvider router={router} /></SessionProvider>) }
}
