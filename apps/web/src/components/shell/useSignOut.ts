import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useSession } from '@/lib/session'

export function useSignOut() {
  const { signOut } = useSession()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [failed, setFailed] = useState(false)

  async function run() {
    setSigningOut(true)
    setFailed(false)
    try {
      await signOut()
      navigate('/signed-out', { replace: true })
    } catch {
      setFailed(true)
    } finally {
      setSigningOut(false)
    }
  }

  return { signOut: run, signingOut, failed, dismiss: () => setFailed(false) }
}

export type SignOutControls = ReturnType<typeof useSignOut>
