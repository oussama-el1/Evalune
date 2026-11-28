import { useEffect, useRef } from 'react'

interface DeleteQuestionDialogProps {
    onCancel: () => void
    onConfirm: () => void
}

export function DeleteQuestionDialog({onCancel, onConfirm}: DeleteQuestionDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null)

    useEffect(() => {
        const dialog = dialogRef.current

        if (!dialog) {
            return
        }

        dialog.showModal()

        return () => {
            if (dialog.open) {
                dialog.close()
            }
        }
    }, [])

    return (
        <dialog
            ref={dialogRef}
            className="import-preview-delete-dialog"
            onCancel={(event) => {
                event.preventDefault()
                onCancel()
            }}
        >
            <div className="import-preview-delete-dialog__content">
                <h2>Delete question?</h2>

                <p>
                    Are you sure you want to delete this question?
                </p>

                <div className="import-preview-delete-dialog__actions">
                    <button type="button" onClick={onCancel}>
                        Cancel
                    </button>

                    <button type="button" onClick={onConfirm}>
                        Delete
                    </button>
                </div>
            </div>
        </dialog>
    )
}
