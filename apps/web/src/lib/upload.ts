import { MAX_UPLOAD_BYTES, UploadRules, type FileInfo, type UploadPurpose } from '@evalune/contracts'
import { api, ApiError, errorFromAnswer, getAuthenticationGeneration, networkError, parseJson } from './api'

const UPLOAD_PATH = '/files'

/**
 * Uploads one file for a purpose: `POST /api/v1/files` (multipart: `purpose`, `file`).
 */
export function uploadFile(
  file: File,
  purpose: UploadPurpose,
  { onProgress, signal }: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<FileInfo> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError())

    const requestAuthentication = getAuthenticationGeneration()
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/v1${UPLOAD_PATH}`)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total)
    }
    xhr.onload = () => {
      signal?.removeEventListener('abort', cancel)
      const data = parseJson(xhr.responseText)
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data as FileInfo)
      if (xhr.status === 413 && data === undefined) return reject(tooLarge(MAX_UPLOAD_BYTES)) // nginx 413
      reject(errorFromAnswer(UPLOAD_PATH, xhr.status, data, xhr.getResponseHeader('Retry-After'), requestAuthentication))
    }
    xhr.onerror = () => {
      signal?.removeEventListener('abort', cancel)
      reject(networkError())
    }
    xhr.onabort = () => reject(abortError())

    function cancel() {
      xhr.abort()
    }
    signal?.addEventListener('abort', cancel, { once: true })

    const form = new FormData()
    form.append('purpose', purpose)
    form.append('file', file)
    xhr.send(form)
  })
}

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

function abortError(): DOMException {
  return new DOMException('The upload was cancelled.', 'AbortError')
}

export function checkFile(file: File, purpose: UploadPurpose): string | null {
  const { extensions, maxBytes } = UploadRules[purpose]
  const accepted = extensions.map((extension) => `.${extension}`).join(', ')
  const dot = file.name.lastIndexOf('.')
  const extension = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : ''
  if (!(extensions as readonly string[]).includes(extension)) {
    return extension ? `.${extension} files aren't accepted. Use ${accepted}.` : `Use a ${accepted} file.`
  }
  if (file.size === 0) return 'This file is empty.'
  if (file.size > maxBytes) return `This file is ${formatBytes(file.size)}. The limit is ${formatBytes(maxBytes)}.`
  return null
}

export function acceptFor(purpose: UploadPurpose): string {
  return UploadRules[purpose].extensions.map((extension) => `.${extension}`).join(',')
}

const TYPE_NAMES: Record<string, string> = { png: 'PNG', jpg: 'JPG', jpeg: 'JPG', webp: 'WebP', docx: 'DOCX', csv: 'CSV' }

export function describeRules(purpose: UploadPurpose): string {
  const { extensions, maxBytes } = UploadRules[purpose]
  const names = [...new Set(extensions.map((extension) => TYPE_NAMES[extension] ?? extension.toUpperCase()))]
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0]
  return `${list}, up to ${formatBytes(maxBytes)}`
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1_048_576) return `${trim(bytes / 1_048_576)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function trim(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '')
}

function tooLarge(maxBytes: number): ApiError {
  return new ApiError(413, 'FILE_TOO_LARGE', `This file is too large. The limit is ${formatBytes(maxBytes)}.`)
}

export function deleteFile(fileId: string): Promise<void> {
  return api(`/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' })
}
