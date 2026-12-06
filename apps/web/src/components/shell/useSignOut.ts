import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useToast } from '@/components/toast/ToastProvider'
import { useSession } from '@/lib/session'

export function useSignOut() {
  const { signOut } = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  const [signingOut, setSigningOut] = useState(false)

  async function run() {
    setSigningOut(true)
    try {
      const result = await signOut()
      if (result.status === 'signed-out' && result.isCurrent()) navigate('/signed-out', { replace: true })
    } catch {
      toast.show({ tone: 'error', title: "You're still signed in", body: "We couldn't reach Evalune to sign you out. Check your connection and try again." })
    } finally {
      setSigningOut(false)
    }
  }

  return { signOut: run, signingOut }
}

export type SignOutControls = ReturnType<typeof useSignOut>
