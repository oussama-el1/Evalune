import { cx, IconButton, Menu } from '@evalune/ui'
import type { useQuestionReorder } from './use-question-reorder'

type MoveQuestion = (id: string, anchor: string, edge: 'before' | 'after') => void

export function ExamQuestionReorderHandle({ ids, index, disabled, hint, reorder, move, quiet = false }: {
  ids: readonly string[]
  index: number
  disabled: boolean
  hint: string
  reorder: ReturnType<typeof useQuestionReorder>
  move: MoveQuestion
  quiet?: boolean
}) {
  const id = ids[index]!
  const label = `Reorder question ${index + 1}`
  const canReorder = !disabled && ids.length > 1
  return (
    <Menu label={label} align="left" items={[
      { label: 'Move up', icon: 'chevronU', disabled: !canReorder || index === 0,
        onSelect: () => move(id, ids[index - 1]!, 'before') },
      { label: 'Move down', icon: 'chevronD', disabled: !canReorder || index === ids.length - 1,
        onSelect: () => move(id, ids[index + 1]!, 'after') },
    ]} trigger={(props) => (
      <IconButton {...props} {...reorder.handle(id, !canReorder || props['aria-expanded'])}
        icon="drag" size="sm" label={label} disabled={!canReorder}
        aria-describedby={canReorder ? hint : undefined}
        className={cx('touch-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-ever disabled:cursor-default',
          quiet && 'hover:bg-transparent [&_svg]:text-muted [@media(hover:hover)_and_(pointer:fine)]:[&_svg]:opacity-0',
          quiet && 'group-hover/question-row:[&_svg]:opacity-100 group-focus-within/question-row:[&_svg]:opacity-100 any-pointer-coarse:[&_svg]:opacity-100!')}
        onClick={(event) => { if (!reorder.ignoreClick(event.detail)) props.onClick() }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && reorder.cancelDrag()) event.preventDefault()
          else props.onKeyDown(event)
        }} />
    )} />
  )
}

export function ExamQuestionDropMarker({ edge }: { edge: 'before' | 'after' }) {
  return <span aria-hidden="true" className={cx('pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded bg-ever',
    edge === 'before' ? 'top-0' : 'bottom-0')} />
}
