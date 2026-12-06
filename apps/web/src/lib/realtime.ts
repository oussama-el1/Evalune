import { io, type Socket } from 'socket.io-client'
import type { ServerToClientEvents } from '@evalune/contracts'

export type RealtimeSocket = Socket<ServerToClientEvents>
export type SocketRefusal = 'ORIGIN_NOT_ALLOWED' | 'UNAUTHENTICATED' | 'SESSION_EXPIRED' | 'SESSION_REVOKED'

export function connectRealtime(): RealtimeSocket {
  return io({ path: '/socket.io', withCredentials: true })
}

export function refusalOf(error: Error): SocketRefusal | undefined {
  const code = (error as Error & { data?: { code?: unknown } }).data?.code
  return typeof code === 'string' ? (code as SocketRefusal) : undefined
}
