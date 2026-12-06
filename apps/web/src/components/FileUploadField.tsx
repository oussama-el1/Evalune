import type { FileInfo, UploadPurpose } from '@evalune/contracts'
import { FileUploader } from '@evalune/ui'
import { acceptFor, describeRules } from '@/lib/upload'
import { useFileUpload } from '@/lib/useFileUpload'

/**
 * Upload one file for a purpose.
 */
export function FileUploadField({ purpose, label, onChange, compact, disabled }: {
  purpose: UploadPurpose
  label: string
  onChange?: (file: FileInfo | null) => void
  compact?: boolean
  disabled?: boolean
}) {
  const upload = useFileUpload(purpose, onChange)
  return (
    <FileUploader
      label={label}
      accept={acceptFor(purpose)}
      hint={describeRules(purpose)}
      item={upload.item}
      onSelect={upload.select}
      onCancel={upload.cancel}
      onRetry={upload.retry}
      onDelete={() => void upload.remove()}
      compact={compact}
      disabled={disabled}
    />
  )
}
