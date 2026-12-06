import { io, type Socket } from 'socket.io-client'
import type { ServerToClientEvents, ExamClientEvents } from '@evalune/contracts'

/** Independent exam transport on the existing authenticated namespace. */
export function connectExamRealtime(): Socket<ServerToClientEvents, ExamClientEvents> {
  return io({ path: '/socket.io', withCredentials: true, forceNew: true, autoConnect: false })
}
