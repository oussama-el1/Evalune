import { useEffect, useRef, useState } from 'react'
import type { FileInfo, UploadPurpose } from '@evalune/contracts'
import type { UploadItem } from '@evalune/ui'
import { ApiError } from './api'
import { checkFile, deleteFile, formatBytes, isAbort, uploadFile } from './upload'

type Upload =
  | { kind: 'empty' }
  | { kind: 'uploading'; file: File; progress: number; preview?: string }
  | { kind: 'done'; file: File; info: FileInfo; preview?: string; problem?: string }
  | { kind: 'deleting'; file: File; info: FileInfo; preview?: string }
  | { kind: 'error'; file: File; message: string; canRetry: boolean; preview?: string }

export function useFileUpload(purpose: UploadPurpose, onChange?: (file: FileInfo | null) => void) {
  const [upload, setUpload] = useState<Upload>({ kind: 'empty' })
  const controller = useRef<AbortController | null>(null)
  const run = useRef(0)
  const notify = useRef(onChange)
  notify.current = onChange

  useEffect(() => () => controller.current?.abort(), [])

  const preview = upload.kind === 'empty' ? undefined : upload.preview
  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  async function start(file: File, previewUrl?: string) {
    controller.current?.abort()
    const current = ++run.current
    const abort = new AbortController()
    controller.current = abort
    const preview = previewUrl ?? (file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined)
    setUpload({ kind: 'uploading', file, progress: 0, preview })
    try {
      const info = await uploadFile(file, purpose, {
        signal: abort.signal,
        onProgress: (progress) => {
          if (current === run.current) setUpload({ kind: 'uploading', file, progress, preview })
        },
      })
      if (current !== run.current) return void deleteFile(info.id).catch(() => {})
      setUpload({ kind: 'done', file, info, preview })
      notify.current?.(info)
    } catch (e) {
      if (current !== run.current) return
      if (isAbort(e)) return setUpload({ kind: 'empty' })
      if (!(e instanceof ApiError)) throw e
      if (e.status === 401) return setUpload({ kind: 'empty' })
      setUpload({ kind: 'error', file, message: e.message, canRetry: e.status === 0 || e.status >= 500, preview })
    } finally {
      if (current === run.current) controller.current = null
    }
  }

  function select(file: File) {
    if (upload.kind === 'done') void deleteFile(upload.info.id).catch(() => {})
    const problem = checkFile(file, purpose)
    if (problem) {
      controller.current?.abort()
      run.current++
      setUpload({ kind: 'error', file, message: problem, canRetry: false })
      notify.current?.(null)
      return
    }
    if (upload.kind === 'done') notify.current?.(null)
    void start(file)
  }

  function cancel() {
    controller.current?.abort()
  }

  function retry() {
    if (upload.kind === 'error') void start(upload.file, upload.preview)
  }

  async function remove() {
    if (upload.kind === 'error') return setUpload({ kind: 'empty' })
    if (upload.kind !== 'done') return
    const done = upload
    setUpload({ kind: 'deleting', file: done.file, info: done.info, preview: done.preview })
    try {
      await deleteFile(done.info.id)
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.status === 401) return
      if (e.status !== 404) return setUpload({ ...done, problem: e.message })
    }
    setUpload({ kind: 'empty' })
    notify.current?.(null)
  }

  const item: UploadItem | null =
    upload.kind === 'empty' ? null
    : {
        name: upload.file.name,
        size: formatBytes(upload.file.size),
        status: upload.kind,
        progress: upload.kind === 'uploading' ? upload.progress : undefined,
        error: upload.kind === 'error' ? upload.message : upload.kind === 'done' ? upload.problem : undefined,
        canRetry: upload.kind === 'error' && upload.canRetry,
        previewUrl: upload.preview,
      }

  return { item, file: upload.kind === 'done' ? upload.info : null, select, cancel, retry, remove }
}
