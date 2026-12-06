import { useEffect, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { MonitorClientEvents, ServerToClientEvents } from '@evalune/contracts'
import { getAuthenticationGeneration } from '@/lib/api'

export function useMonitorRealtime(examId: string, online: boolean, refresh: () => void) {
  const [subscribed, setSubscribed] = useState(false)
  useEffect(() => {
    setSubscribed(false)
    if (!online) return
    const auth = getAuthenticationGeneration()
    const socket: Socket<ServerToClientEvents, MonitorClientEvents> = io({
      path: '/socket.io', withCredentials: true, forceNew: true, autoConnect: false, reconnectionAttempts: 8,
    })
    let retired = false
    let epoch = 0
    let connectedOnce = false
    let scheduled: ReturnType<typeof setTimeout> | undefined
    let lastUpdate = -Infinity
    const current = () => !retired && auth === getAuthenticationGeneration() && !auth.ended
    const disconnected = () => {
      epoch++
      clearTimeout(scheduled)
      scheduled = undefined
      if (current()) setSubscribed(false)
    }
    socket.on('disconnect', disconnected)
    socket.on('connect_error', disconnected)
    socket.on('connect', () => {
      if (!current()) return
      const generation = ++epoch
      if (connectedOnce) refresh()
      connectedOnce = true
      socket.timeout(4000).emit('monitor:subscribe', { examId }, (error, reply) => {
        if (current() && socket.connected && generation === epoch) {
          setSubscribed(!error && reply?.ok === true)
        }
      })
    })
    socket.on('monitor:update', update => {
      if (!current() || update.examId !== examId.toLowerCase() || scheduled !== undefined) return
      const invalidate = () => {
        scheduled = undefined
        if (!current() || !socket.connected) return
        lastUpdate = performance.now()
        refresh()
      }
      const wait = 500 - (performance.now() - lastUpdate)
      if (wait > 0) scheduled = setTimeout(invalidate, wait)
      else invalidate()
    })
    socket.connect()
    return () => {
      retired = true
      clearTimeout(scheduled)
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [examId, online, refresh])
  return subscribed && online ? 'ready' : 'polling'
}
