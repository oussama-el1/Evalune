import { createBrowserRouter, RouterProvider } from 'react-router'
import { SessionProvider } from '@/lib/session'
import { routes } from './routes'

// Created once, outside the component, so it is not rebuilt on every render.
// Browser router: real URLs (/privacy), using the browser's History API.
const router = createBrowserRouter(routes)

export function App() {
  return (
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>
  )
}
