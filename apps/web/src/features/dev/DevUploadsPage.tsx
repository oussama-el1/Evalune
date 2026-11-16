import { useState } from 'react'
import type { FileInfo, UploadPurpose } from '@evalune/contracts'
import { Checkbox, Notice, PageHeader, Panel } from '@evalune/ui'
import { FileUploadField } from '@/components/FileUploadField'
import { formatBytes } from '@/lib/upload'
import { useSession } from '@/lib/session'

/**
 * /dev/uploads: DEVELOPMENT ONLY (registered in routes.tsx under `import.meta.env.DEV`, so the
 * production build doesn't contain it). A place to try FileUploadField against the real API and see
 * exactly what a form would receive through `onChange`.
 */
export function DevUploadsPage() {
  const { state } = useSession()
  const role = state.status === 'signed-in' ? state.session.user.role : null
  const [disabled, setDisabled] = useState(false)

  return (
    <>
      <title>Upload test · Evalune</title>
      <PageHeader
        eyebrow="Development only"
        title="Upload test"
        description="Try the file uploader against the real API. This page doesn't exist in the production build."
      />
      <div className="max-w-5xl space-y-6">
        <Notice tone="info" title={`You are signed in as: ${role ?? '…'}`}>
          Question images and import files are for teachers only (the server answers 403 to other roles). Avatars are
          for everyone; an avatar uploaded here is only stored, not set as your profile picture.
        </Notice>
        <Checkbox checked={disabled} onChange={setDisabled} label="Disable the uploaders (as a form does while it saves)" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Tryout purpose="import_file" label="exam file" disabled={disabled} />
          <Tryout purpose="question_image" label="question image" disabled={disabled} compact />
          <Tryout purpose="avatar" label="avatar" disabled={disabled} />
          <Checklist />
        </div>
      </div>
    </>
  )
}

interface LogLine {
  at: string
  text: string
}

/** One uploader + what its parent form receives. */
function Tryout({ purpose, label, disabled, compact }: { purpose: UploadPurpose; label: string; disabled: boolean; compact?: boolean }) {
  const [file, setFile] = useState<FileInfo | null>(null)
  const [log, setLog] = useState<LogLine[]>([])

  function onChange(next: FileInfo | null) {
    setFile(next)
    const at = new Date().toLocaleTimeString()
    const text = next ? `onChange(file) → ${next.originalName} · id ${next.id.slice(0, 8)}…` : 'onChange(null)'
    setLog((lines) => [{ at, text }, ...lines].slice(0, 8))
  }

  return (
    <Panel title={`purpose: ${purpose}`} sub={compact ? 'compact' : undefined}>
      <FileUploadField purpose={purpose} label={label} onChange={onChange} disabled={disabled} compact={compact} />

      <h3 className="mt-5 text-meta font-semibold uppercase tracking-[0.08em] text-muted">What the form receives</h3>
      {file ? (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-meta">
          <dt className="text-muted">id</dt><dd className="font-mono [overflow-wrap:anywhere]">{file.id}</dd>
          <dt className="text-muted">name</dt><dd>{file.originalName}</dd>
          <dt className="text-muted">stored as</dt><dd>{file.mimeType} · {formatBytes(file.sizeBytes)}</dd>
          <dt className="text-muted">link</dt>
          <dd>
            <a href={file.url} target="_blank" rel="noreferrer" className="text-ever underline underline-offset-2">Open the stored file</a>
            <span className="text-muted"> (signed, valid 10-20 min)</span>
          </dd>
        </dl>
      ) : (
        <p className="mt-2 text-meta text-muted">null (no stored file)</p>
      )}

      <h3 className="mt-5 text-meta font-semibold uppercase tracking-[0.08em] text-muted">onChange calls (newest first)</h3>
      {log.length === 0 ? (
        <p className="mt-2 text-meta text-muted">None yet.</p>
      ) : (
        <ol className="mt-2 space-y-1 font-mono text-[12px] text-ink-2">
          {log.map((line, index) => (
            <li key={`${line.at}-${index}`}><span className="text-muted">{line.at}</span> {line.text}</li>
          ))}
        </ol>
      )}
    </Panel>
  )
}

/** What to try, and how, with the browser's developer tools. */
function Checklist() {
  const steps: [string, string][] = [
    ['Happy path', 'Choose or drag a valid file: progress, then "Uploaded", one onChange(file).'],
    ['Wrong type / too big', 'Choose a .pdf, or a file over the limit: refused at once, nothing sent (Network tab stays empty).'],
    ['Fake file', 'Rename a .txt to .docx: the server answers "This file isn\'t a real .docx file.", no Retry.'],
    ['Too-small avatar', 'An image under 256 × 256 px as avatar: the server refuses it.'],
    ['Slow upload + Cancel', 'DevTools → Network → throttling "3G" (or a custom upload speed), choose a file, press ✕ (or Tab to it + Enter).'],
    ['Offline + Retry', 'DevTools → Network → "Offline", choose a file: "Can\'t reach Evalune…" + Retry. Go back online, press Retry.'],
    ['Replace', 'With a stored file, choose another one: onChange(null), then onChange(new file); the old one is deleted.'],
    ['Delete', 'Press the bin: onChange(null), the row goes, the focus returns to "choose a file".'],
    ['Keyboard only', 'Do everything with Tab, Enter and Space: the focus never jumps to the top of the page.'],
    ['Other roles', 'Sign in as a student: exam file and question image are refused (403), avatar works.'],
  ]
  return (
    <Panel title="What to try">
      <ol className="list-decimal space-y-2 pl-5 text-meta text-ink-2">
        {steps.map(([title, how]) => (
          <li key={title}><span className="font-medium text-ink">{title}.</span> {how}</li>
        ))}
      </ol>
    </Panel>
  )
}
