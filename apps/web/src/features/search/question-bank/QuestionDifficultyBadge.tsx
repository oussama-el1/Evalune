import type { Difficulty } from '@evalune/contracts'
import { Chip, type ChipTone } from '@evalune/ui'

const difficulties = {
  easy: { label: 'Easy', tone: 'success' },
  medium: { label: 'Medium', tone: 'warning' },
  hard: { label: 'Hard', tone: 'error' },
} satisfies Record<Difficulty, { label: string; tone: ChipTone }>

export function QuestionDifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const { label, tone } = difficulties[difficulty]
  // The shared oxide foreground is just below 4.5:1 on the soft red background.
  return (
    <Chip tone={tone}>
      {difficulty === 'hard' ? (
        <span className="text-[color:color-mix(in_srgb,var(--oxide)_90%,black)]">{label}</span>
      ) : label}
    </Chip>
  )
}
