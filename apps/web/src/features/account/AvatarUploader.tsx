import { useEffect, useId, useRef, useState } from 'react'
import { AVATAR_MIN_PIXELS, UploadRules, type CurrentUser } from '@evalune/contracts'
import { Avatar, Button, ConfirmDialog, cx, Icon, Panel } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { acceptFor, checkFile, deleteFile, formatBytes, isAbort, uploadFile } from '@/lib/upload'
import { accountApi } from './account-api'

const SIZE = 112

/** idle → uploading → saving (PUT /users/me/avatar) → idle */
type Phase =
  | { kind: 'idle' }
  | { kind: 'uploading'; preview: string; progress: number }
  | { kind: 'saving'; preview: string }

/**
 * AvatarUploader: The avatar panel of /profile .
 */
export function AvatarUploader({ user, onSaved }: { user: CurrentUser; onSaved: (user: CurrentUser) => void }) {
  const toast = useToast()
  const uploadButtonId = useId()
  const input = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController | null>(null)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)

  // Leaving the page during an upload stops it.
  useEffect(() => () => controller.current?.abort(), [])

  const preview = phase.kind === 'idle' ? null : phase.preview
  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  useEffect(() => {
    if (focusRequest > 0) document.getElementById(uploadButtonId)?.focus()
  }, [focusRequest, uploadButtonId])

  async function upload(file: File) {
    setError(null)
    const problem = checkFile(file, 'avatar')
    if (problem) return setError(problem)

    const preview = URL.createObjectURL(file)
    const abort = new AbortController()
    controller.current = abort
    setPhase({ kind: 'uploading', preview, progress: 0 })
    let fileId: string | null = null
    try {
      const info = await uploadFile(file, 'avatar', {
        signal: abort.signal,
        onProgress: (progress) => setPhase({ kind: 'uploading', preview, progress }),
      })
      fileId = info.id
      setPhase({ kind: 'saving', preview })
      onSaved(await accountApi.setAvatar(info.id))
      fileId = null
      toast.show({ tone: 'success', title: 'Avatar updated' })
    } catch (e) {
      if (isAbort(e)) return
      if (!(e instanceof ApiError)) throw e
      if (e.status !== 401) setError(e.message)
    } finally {
      if (fileId) void deleteFile(fileId).catch(() => {})
      controller.current = null
      setPhase({ kind: 'idle' })
    }
  }

  async function remove() {
    try {
      onSaved(await accountApi.removeAvatar())
      setFocusRequest((n) => n + 1)
      toast.show({ tone: 'success', title: 'Avatar removed', body: 'Your initials are shown instead.' })
    } catch (e) {
      if (e instanceof ApiError && e.status !== 401) {
        toast.show({ tone: 'error', title: "Your avatar wasn't removed", body: e.message })
      }
      throw e
    }
  }

  function onMainButton() {
    if (phase.kind === 'idle') input.current?.click()
    else if (phase.kind === 'uploading') controller.current?.abort()
  }
  const percent = phase.kind === 'uploading' ? Math.round(phase.progress * 100) : 100
  const status =
    phase.kind === 'uploading' ? 'Uploading…'
    : phase.kind === 'saving' ? 'Saving…'
    : user.avatarUrl ? 'Your photo' : 'Default avatar from your initials'

  return (
    <Panel title="Avatar">
      <div className="flex flex-col items-center text-center">
        <div className="relative p-1">
          <Avatar name={user.name} src={preview ?? user.avatarUrl} size={SIZE} label="Your avatar" className={cx(preview && 'opacity-80')} />
          {phase.kind !== 'idle' && <ProgressRing percent={percent} />}
        </div>
        <p className="mt-3 text-meta text-muted">
          <span aria-live="polite">{status}</span>
          {phase.kind === 'uploading' && <span aria-hidden="true" className="tnum"> {percent}%</span>}
        </p>

        <input
          ref={input}
          type="file"
          hidden
          accept={acceptFor('avatar')}
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void upload(file)
          }}
        />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button
            id={uploadButtonId}
            size="sm"
            icon={phase.kind === 'idle' ? 'upload' : undefined}
            aria-disabled={phase.kind === 'saving' || undefined}
            className={cx(phase.kind === 'saving' && 'cursor-wait opacity-60')}
            onClick={onMainButton}
          >
            {phase.kind === 'uploading' ? 'Cancel upload' : phase.kind === 'saving' ? 'Saving…' : user.avatarUrl ? 'Replace image' : 'Upload image'}
          </Button>
          {user.avatarUrl && phase.kind === 'idle' && (
            <Button size="sm" variant="tertiary" onClick={() => setConfirming(true)}>Remove</Button>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-3 flex items-start gap-1.5 text-left text-meta text-oxide">
            <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
            {error}
          </p>
        )}
        <p className="mt-3 text-meta text-muted">
          PNG, JPG or WebP, at least {AVATAR_MIN_PIXELS} × {AVATAR_MIN_PIXELS} px, up to {formatBytes(UploadRules.avatar.maxBytes)}.
          It is cropped to a square.
        </p>
      </div>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={remove}
        title="Remove avatar?"
        body="Your initials will be shown instead."
        confirmLabel="Remove"
        danger
      />
    </Panel>
  )
}

function ProgressRing({ percent }: { percent: number }) {
  const box = SIZE + 8
  const radius = box / 2 - 2
  const circumference = 2 * Math.PI * radius
  return (
    <svg
      role="progressbar"
      aria-label="Avatar upload"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      viewBox={`0 0 ${box} ${box}`}
      className="absolute inset-0 h-full w-full -rotate-90"
    >
      <circle cx={box / 2} cy={box / 2} r={radius} fill="none" strokeWidth={3} className="stroke-line" />
      <circle
        cx={box / 2}
        cy={box / 2}
        r={radius}
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - percent / 100)}
        className="stroke-ever transition-[stroke-dashoffset] duration-200"
      />
    </svg>
  )
}
