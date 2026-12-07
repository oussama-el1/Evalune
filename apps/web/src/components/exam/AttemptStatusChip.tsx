import type { AttemptStatus } from '@evalune/contracts'
import { Chip, type ChipTone, type IconName } from '@evalune/ui'

const LOOK: Record<AttemptStatus, { label: string; tone: ChipTone; icon: IconName }> = {
  invited: { label: 'Invited', tone: 'neutral', icon: 'invite' },
  ready: { label: 'Ready', tone: 'info', icon: 'check' },
  in_progress: { label: 'In progress', tone: 'success', icon: 'play' },
  disconnected: { label: 'Disconnected', tone: 'warning', icon: 'wifiOff' },
  locked: { label: 'Locked', tone: 'error', icon: 'lock' },
  submitted: { label: 'Submitted', tone: 'brand', icon: 'send' },
  flagged: { label: 'Flagged', tone: 'error', icon: 'flag' },
  graded: { label: 'Graded', tone: 'neutral', icon: 'grading' },
}

export function attemptStatusLabel(status: AttemptStatus): string {
  return LOOK[status].label
}

export function AttemptStatusChip({ status }: { status: AttemptStatus }) {
  const look = LOOK[status]
  return <Chip tone={look.tone} icon={look.icon}>{look.label}</Chip>
}
