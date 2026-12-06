import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { Button } from './Button'
import { cx } from './cx'
import { Icon } from './Icon'
import { IconButton } from './IconButton'
import { Progress } from './Progress'

export interface UploadItem {
  name: string
  size: string
  status: 'uploading' | 'done' | 'error' | 'deleting'
  progress?: number
  error?: string
  /** Show "Retry" on an error */
  canRetry?: boolean
  previewUrl?: string
}

export function FileUploader({ label, accept, hint, item, onSelect, onCancel, onRetry, onDelete, compact = false, disabled = false }: {
  label: string
  accept: string
  hint: string
  item: UploadItem | null
  onSelect: (file: File) => void
  onCancel: () => void
  onRetry: () => void
  onDelete: () => void
  compact?: boolean
  disabled?: boolean
}) {
  const hintId = useId()
  const input = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  const focusInside = useRef(false)
  const [over, setOver] = useState(false)

  useEffect(() => {
    const active = document.activeElement
    if (focusInside.current && (!active || active === document.body)) chooseButton.current?.focus()
  })

  function pick(files: FileList | null | undefined) {
    const file = files?.[0]
    if (file && !disabled) onSelect(file)
  }

  function onDragOver(event: DragEvent) {
    event.preventDefault()
    if (!disabled) setOver(true)
  }
  function onDragLeave(event: DragEvent) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
  }
  function onDrop(event: DragEvent) {
    event.preventDefault()
    setOver(false)
    pick(event.dataTransfer.files)
  }

  const percent = Math.round((item?.progress ?? 0) * 100)
  const announcement =
    !item ? ''
    : item.status === 'uploading' ? `Uploading ${item.name}`
    : item.status === 'deleting' ? `Deleting ${item.name}`
    : item.status === 'done' && !item.error ? `${item.name} uploaded`
    : ''

  return (
    <div
      ref={wrapper}
      onFocus={() => { focusInside.current = true }}
      onBlur={(event) => { focusInside.current = wrapper.current?.contains(event.relatedTarget as Node | null) ?? false }}
    >
      <div
        onDragEnter={onDragOver}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={cx(
          'rounded-lg border border-dashed text-center transition-colors duration-150',
          compact ? 'p-4' : 'p-8',
          over ? 'border-ever bg-ever-50' : 'border-line-strong bg-surface-2',
          disabled && 'opacity-60',
        )}
      >
        <Icon name="upload" size={22} className="mx-auto text-ever" />
        <p className="mt-2 text-[14px] font-medium text-ink">
          Drag {article(label)} {label} here, or{' '}
          <button
            ref={chooseButton}
            type="button"
            disabled={disabled}
            aria-describedby={hintId}
            onClick={() => input.current?.click()}
            className="rounded text-ever underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ever disabled:cursor-not-allowed"
          >
            choose a file
          </button>
        </p>
        <p id={hintId} className="mt-0.5 text-meta text-muted">{hint}</p>
        <input
          ref={input}
          type="file"
          hidden
          accept={accept}
          onChange={(event) => {
            pick(event.target.files)
            event.target.value = ''
          }}
        />
      </div>

      {item && (
        <div className={cx('mt-3 flex items-center gap-3 rounded-lg border px-3 py-2.5', item.status === 'error' ? 'border-oxide/40 bg-oxide-100/40' : 'border-line bg-surface')}>
          {item.previewUrl ? (
            <img src={item.previewUrl} alt="" className="h-10 w-10 shrink-0 rounded-md border border-line object-cover" />
          ) : (
            <Icon name="file" className={cx('shrink-0', item.status === 'error' ? 'text-oxide' : 'text-ever')} />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-medium text-ink">{item.name}</p>
            {item.status === 'uploading' && (
              <div className="mt-1.5 flex items-center gap-2">
                <Progress value={percent} label={`Uploading ${item.name}`} />
                <span aria-hidden="true" className="tnum w-10 text-meta text-ink-2">{percent}%</span>
              </div>
            )}
            {item.status === 'done' && (
              <p className="flex items-center gap-1 text-meta text-leaf"><Icon name="check" size={13} />Uploaded · {item.size}</p>
            )}
            {item.status === 'deleting' && <p className="text-meta text-muted">Deleting…</p>}
            {item.error && <p role="alert" className="text-meta text-oxide">{item.error}</p>}
          </div>
          {item.status === 'uploading' && <IconButton icon="x" label={`Cancel upload of ${item.name}`} size="sm" onClick={onCancel} />}
          {item.status === 'error' && item.canRetry && <Button size="sm" onClick={onRetry}>Retry</Button>}
          {item.status === 'error' && <IconButton icon="x" label={`Dismiss ${item.name}`} size="sm" onClick={onDelete} />}
          {item.status === 'done' && <IconButton icon="trash" tone="danger" label={`Delete ${item.name}`} size="sm" onClick={onDelete} />}
        </div>
      )}
      <p aria-live="polite" className="sr-only">{announcement}</p>
    </div>
  )
}

function article(word: string): string {
  return /^[aeiou]/i.test(word) ? 'an' : 'a'
}
