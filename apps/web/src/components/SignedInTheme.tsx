import type { ReactNode } from 'react'
import { useApplyTheme } from '@/lib/theme'

/** Wraps every signed-in page: they follow the user's light or dark choice. */
export function SignedInTheme({ children }: { children: ReactNode }) {
  useApplyTheme()
  return children
}
