import { useEffect, useState } from 'react'
import type { FileInfo } from '@evalune/contracts'
import { Button, FileUploader } from '@evalune/ui'
import { api } from '@/lib/api'
import { acceptFor, describeRules } from '@/lib/upload'
import { useFileUpload } from '@/lib/useFileUpload'

interface ImportQuestionImageFieldProps {
    value: string | null
    onChange: (fileId: string | null) => void
    onUploadingChange: (uploading: boolean) => void
}

export function ImportQuestionImageField({value, onChange, onUploadingChange}: ImportQuestionImageFieldProps) {
    const [existingImage, setExistingImage] = useState<FileInfo | null>(null)
    const [loadFailed, setLoadFailed] = useState(false)
    const upload = useFileUpload('question_image', (file) => {
        if (file) {
            setExistingImage(null)
            setLoadFailed(false)
            onChange(file.id)
        }
    })

    useEffect(() => {
        onUploadingChange(upload.item?.status === 'uploading')
    }, [onUploadingChange, upload.item?.status])

    useEffect(() => {
        if (!value || upload.file?.id === value) {
            setExistingImage(null)
            setLoadFailed(false)
            return
        }

        let active = true
        setLoadFailed(false)

        void api<FileInfo>(`/files/${encodeURIComponent(value)}`)
            .then((file) => {
                if (active) {
                    setExistingImage(file)
                }
            })
            .catch(() => {
                if (active) {
                    setExistingImage(null)
                    setLoadFailed(true)
                }
            })

        return () => {
            active = false
        }
    }, [value, upload.file?.id])

    function handleDeleteUpload() {
        if (!upload.file) {
            void upload.remove()
            return
        }

        void upload.remove().then(() => {
            onChange(null)
        })
    }

    return (
        <div className="import-preview-editor__field">
            <span className="import-preview-editor__label">
                Image <span>Optional</span>
            </span>

            {existingImage && (
                <div className="import-preview-editor__existing-image">
                    <img
                        src={existingImage.url}
                        alt="Current question"
                    />

                    <div>
                        <p>{existingImage.originalName}</p>
                        <Button
                            type="button"
                            variant="tertiary"
                            size="sm"
                            onClick={() => {
                                setExistingImage(null)
                                onChange(null)
                            }}
                        >
                            Remove image
                        </Button>
                    </div>
                </div>
            )}

            {loadFailed && (
                <p className="import-preview-editor__image-error">
                    The current image could not be loaded. You can replace it.
                </p>
            )}

            <FileUploader
                label="question image"
                accept={acceptFor('question_image')}
                hint={describeRules('question_image')}
                item={upload.item}
                onSelect={upload.select}
                onCancel={upload.cancel}
                onRetry={upload.retry}
                onDelete={handleDeleteUpload}
                compact
            />
        </div>
    )
}
