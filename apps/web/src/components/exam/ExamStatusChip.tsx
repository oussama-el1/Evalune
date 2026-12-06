import type { ExamStatus } from '@evalune/contracts'
import { Chip, type ChipTone, type IconName } from '@evalune/ui'

const LOOK: Record<ExamStatus, { label: string; tone: ChipTone; icon: IconName }> = {
  draft: { label: 'Draft', tone: 'neutral', icon: 'edit' },
  published: { label: 'Published', tone: 'info', icon: 'calendar' },
  open: { label: 'Open', tone: 'success', icon: 'play' },
  closed: { label: 'Closed', tone: 'neutral', icon: 'stop' },
  in_review: { label: 'In review', tone: 'warning', icon: 'grading' },
  results_published: { label: 'Results published', tone: 'brand', icon: 'check' },
  cancelled: { label: 'Cancelled', tone: 'neutral', icon: 'x' },
}

export function examStatusLabel(status: ExamStatus): string {
  return LOOK[status].label
}

export function ExamStatusChip({ status }: { status: ExamStatus }) {
  const look = LOOK[status]
  return <Chip tone={look.tone} icon={look.icon}>{look.label}</Chip>
}
