import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { FileInfo } from '@evalune/contracts'
import { Button, FileUploader, type UploadItem } from '@evalune/ui'
import { ApiError } from '@/lib/api'
import { acceptFor, checkFile, describeRules, formatBytes, uploadFile } from '@/lib/upload'
import { getQuestionImage } from './api'

const purpose = 'question_image'
const unavailable = 'This image is unavailable.'
export type UploadAttempt = { file: File; item: UploadItem }

export function useQuestionImageUpload(
  onUploaded: (file: FileInfo) => void,
  readOnly: boolean,
  initialFailure: UploadAttempt | null,
) {
  const [attempt, setAttempt] = useState(initialFailure)
  const active = useRef<AbortController | null>(null)

  const cancel = useCallback(() => {
    const controller = active.current
    active.current = null
    controller?.abort()
    setAttempt(null)
  }, [])

  useEffect(() => () => {
    const controller = active.current
    active.current = null
    controller?.abort()
  }, [])

  useEffect(() => {
    if (readOnly) cancel()
  }, [cancel, readOnly])

  async function start(file: File) {
    if (readOnly || active.current) return
    const item = { name: file.name, size: formatBytes(file.size) }
    const problem = checkFile(file, purpose)
    if (problem) {
      setAttempt({ file, item: { ...item, status: 'error', error: problem } })
      return
    }

    const controller = new AbortController()
    active.current = controller
    setAttempt({ file, item: { ...item, status: 'uploading', progress: 0 } })
    try {
      const info = await uploadFile(file, purpose, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (active.current === controller) setAttempt({ file, item: { ...item, status: 'uploading', progress } })
        },
      })
      if (active.current !== controller) return
      if (info?.purpose !== purpose) throw new Error('Unexpected image upload response')
      onUploaded(info)
      setAttempt(null)
    } catch (error) {
      if (active.current !== controller) return
      if (error instanceof ApiError && error.status === 401) {
        setAttempt(null)
      } else {
        setAttempt({
          file,
          item: {
            ...item,
            status: 'error',
            error: error instanceof ApiError ? error.message : "Couldn't upload the image.",
            canRetry: !(error instanceof ApiError) || error.status === 0 || error.status >= 500 || error.status === 429,
          },
        })
      }
    } finally {
      if (active.current === controller) active.current = null
    }
  }

  return {
    item: attempt?.item ?? null,
    failure: attempt?.item.status === 'error' ? attempt : null,
    uploading: attempt?.item.status === 'uploading',
    isPending: () => active.current !== null,
    select: (file: File) => void start(file),
    retry: () => {
      if (attempt?.item.canRetry) void start(attempt.file)
    },
    cancel,
  }
}

type ImageEntry =
  | { status: 'ready'; file: FileInfo }
  | { status: 'loading' | 'failed'; file: FileInfo | null }

export type QuestionImageCache = ReadonlyMap<string, ImageEntry>

export function useQuestionImages(
  savedId: string | null,
  stagedId: string | null,
  initialImages?: QuestionImageCache,
) {
  const [entries, setEntries] = useState<QuestionImageCache>(() => initialImages ?? new Map())
  const latest = useRef(entries)
  const requests = useRef(new Map<string, object>())

  const update = useCallback((id: string, entry: ImageEntry) => {
    const next = new Map(latest.current).set(id, entry)
    latest.current = next
    setEntries(next)
  }, [])

  const resolve = useCallback(async (id: string) => {
    if (requests.current.has(id)) return
    const token = {}
    const previous = latest.current.get(id)?.file ?? null
    requests.current.set(id, token)
    update(id, { status: 'loading', file: previous })

    try {
      const file = await getQuestionImage(id)
      if (requests.current.get(id) !== token) return
      update(id, file?.id === id && file.purpose === purpose
        ? { status: 'ready', file }
        : { status: 'failed', file: previous })
    } catch {
      if (requests.current.get(id) === token) update(id, { status: 'failed', file: previous })
    } finally {
      if (requests.current.get(id) === token) requests.current.delete(id)
    }
  }, [update])

  useEffect(() => {
    const pending = requests.current
    return () => pending.clear()
  }, [])

  useEffect(() => {
    for (const id of [savedId, stagedId]) {
      if (!id) continue
      const entry = latest.current.get(id)
      if (!entry || entry.status === 'loading') void resolve(id)
    }
  }, [savedId, stagedId, resolve])

  function remember(file: FileInfo) {
    requests.current.delete(file.id)
    update(file.id, { status: 'ready', file })
  }

  function reportError(file: FileInfo) {
    const entry = latest.current.get(file.id)
    // A refreshed response may carry the same URL, so also compare its metadata instance.
    if (entry?.status === 'ready' && entry.file === file) update(file.id, { status: 'failed', file })
  }

  function display(id: string | null) {
    const entry = id ? entries.get(id) : undefined
    const file = entry?.status === 'ready' ? entry.file : null
    return {
      file,
      failed: entry?.status === 'failed',
      loading: Boolean(id && (!entry || entry.status === 'loading')),
      reportError: () => { if (file) reportError(file) },
      retry: () => {
        if (id && latest.current.get(id)?.status === 'failed') void resolve(id)
      },
    }
  }

  const snapshot = useCallback(() => {
    const images = new Map(latest.current)
    // In-flight requests belong to this editor. A cancelled refresh remains manually retryable.
    for (const [id, entry] of images) {
      if (entry.status !== 'loading') continue
      if (entry.file) images.set(id, { status: 'failed', file: entry.file })
      else images.delete(id)
    }
    return images
  }, [])

  return { display, remember, reportError, snapshot }
}

type ImageDisplay = ReturnType<ReturnType<typeof useQuestionImages>['display']>
type ImageUpload = ReturnType<typeof useQuestionImageUpload>

export function QuestionImageField({
  savedId, draftId, saved, staged, upload, readOnly, errors, onChange,
}: {
  savedId: string | null
  draftId: string | null
  saved: ImageDisplay
  staged: ImageDisplay
  upload: ImageUpload
  readOnly: boolean
  errors?: string[]
  onChange: (id: string | null) => void
}) {
  const [replace, setReplace] = useState(false)
  const pickerId = useId()
  const hasImage = Boolean(draftId)
  const hasStagedImage = Boolean(draftId && draftId !== savedId)
  const removing = Boolean(savedId && !draftId)
  const showPicker = !readOnly && (!hasImage || replace || Boolean(upload.item))
  if (readOnly && !hasImage && !removing && !errors?.length) return null

  return (
    <fieldset className="min-w-0 space-y-2" aria-describedby={errors?.length ? `${pickerId}-errors` : undefined}>
      <legend className="mb-1.5 text-[14px] font-medium text-ink">
        Image <span className="font-normal text-muted">Optional</span>
      </legend>

      {hasImage && (
        <ImageCard
          image={hasStagedImage ? staged : saved}
          label={hasStagedImage ? 'Staged question image' : 'Saved question image'}
        />
      )}

      {hasStagedImage && <p role="status" className="text-meta text-muted">Image uploaded. Save the question to attach it.</p>}
      {removing && (
        <div className="flex flex-wrap items-center gap-x-2">
          <p role="status" className="text-meta text-muted">Image removed from draft. Save question to apply.</p>
          {!readOnly && (
            <Button variant="tertiary" size="sm" disabled={upload.uploading} onClick={() => onChange(savedId)}>
              Undo removal
            </Button>
          )}
        </div>
      )}

      {!readOnly && hasImage && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="tertiary"
            size="sm"
            disabled={upload.uploading}
            aria-expanded={showPicker}
            aria-controls={pickerId}
            onClick={() => {
              if (showPicker) upload.cancel()
              setReplace(!showPicker)
            }}
          >
            {showPicker ? 'Close image picker' : 'Replace image'}
          </Button>
          <Button variant="tertiary" size="sm" disabled={upload.uploading} onClick={() => onChange(null)}>Remove image</Button>
          {savedId && hasStagedImage && (
            <Button variant="tertiary" size="sm" disabled={upload.uploading} onClick={() => onChange(savedId)}>
              Keep saved image
            </Button>
          )}
        </div>
      )}

      {!readOnly && (
        <div id={pickerId} hidden={!showPicker}>
          {showPicker && (
            <FileUploader
              label="question image"
              accept={acceptFor(purpose)}
              hint={describeRules(purpose)}
              item={upload.item}
              onSelect={(file) => {
                setReplace(true)
                upload.select(file)
              }}
              onCancel={upload.cancel}
              onRetry={upload.retry}
              onDelete={upload.cancel}
              compact
              disabled={upload.uploading}
            />
          )}
        </div>
      )}
      {Boolean(errors?.length) && (
        <div id={`${pickerId}-errors`} role="alert" className="text-meta text-oxide">
          {errors?.map((message) => <p key={message}>{message}</p>)}
        </div>
      )}
    </fieldset>
  )
}

function ImageCard({ image, label }: { image: ImageDisplay; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3">
      {image.file && (
        <img
          key={image.file.url}
          src={image.file.url}
          referrerPolicy="no-referrer"
          alt={label}
          onError={image.reportError}
          className="max-h-32 max-w-full rounded-md border border-line object-contain"
        />
      )}
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-ink">{label}</p>
        {image.file && <p className="text-meta text-muted wrap-anywhere">{image.file.originalName}</p>}
        {image.loading && <p role="status" className="text-meta text-muted">Loading image…</p>}
        {image.failed && (
          <>
            <p role="status" className="text-meta text-muted">{unavailable}</p>
            <Button variant="tertiary" size="sm" onClick={image.retry}>Refresh image</Button>
          </>
        )}
      </div>
    </div>
  )
}
