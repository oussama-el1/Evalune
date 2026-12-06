import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { Button, Dialog, Field, Notice, Textarea } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { ApiError } from '@/lib/api'
import { AnswerDistributionTable } from '../components/AnswerDistributionTable'
import { QuestionCorrectRateChart } from '../components/QuestionCorrectRateChart'
import { correctAnswerKey, getQcmSummary, regradeQcm } from '../grading-api'
import { optionLetter } from '../option-letter'
import type { LiveChoiceQuestionAnalysis, QcmSummaryResponse } from '../grading-types'
import '../styles/grading.css'

const REASON_MIN = 3
const REASON_MAX = 1000

/**
 * TeacherQcmSummary (US-34): the possible answer-key error, the correct rate by question and one question's
 * answer distribution, as in the design. Clicking a bar shows that question. "Regrade all QCM" is in the
 * exam's "···" menu.
 */
export function ChoiceQuestionReviewPage() {
    const { examId } = useParams<{ examId: string }>()
    const [data, setData] = useState<QcmSummaryResponse | null>(null)
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [loadError, setLoadError] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [refreshRequired, setRefreshRequired] = useState(false)
    const [keyChange, setKeyChange] = useState<{ question: LiveChoiceQuestionAnalysis; optionId: string } | null>(null)

    const load = useCallback(async (id: string) => {
        const result = await getQcmSummary(id)
        setData(result)
        setRefreshRequired(false)
        // Keep the shown question; otherwise the possible key error, otherwise the first question.
        setSelectedId((current) => current && result.questions.some((question) => question.id === current)
            ? current
            : (result.questions.find((question) => question.suggestedOptionId) ?? result.questions[0])?.id ?? null)
    }, [])

    useEffect(() => {
        if (!examId) return
        load(examId).catch(() => setLoadError(true))
    }, [examId, load])

    async function regrade() {
        if (!examId) return
        setError('')
        setSuccess('')
        try {
            const { regradedCount } = await regradeQcm(examId)
            await load(examId)
            setSuccess(`${regradedCount} submitted ${regradedCount === 1 ? 'answer was' : 'answers were'} regraded.`)
        } catch (cause) {
            setError(cause instanceof ApiError && cause.status === 409 ? cause.message : 'Could not regrade QCM answers.')
        }
    }

    if (loadError) return <p role="alert">Could not load QCM grading.</p>
    if (!data) return <p>Loading QCM grading...</p>

    const question = data.questions.find((item) => item.id === selectedId)
    const flagged = data.questions.find((item) => item.suggestedOptionId) ?? null

    return (
        <>
            <ExamHeader
                exam={data.exam}
                active="grading"
                menuItems={[{ label: 'Regrade all QCM', icon: 'grading', onSelect: () => void regrade(), disabled: data.questions.length === 0 }]}
            />
            <div className="choice-question-review-page">
                {error && <Notice tone="error" title="Action failed">{error}</Notice>}
                {success && <Notice tone="success" title="Grading updated">{success}</Notice>}
                {refreshRequired && examId && (
                    <Button onClick={() => {
                        setError('')
                        void load(examId).catch(() => setError('Could not refresh grading. Try refreshing again.'))
                    }}>Refresh grading</Button>
                )}
                {flagged && !refreshRequired && (
                    <KeyErrorBanner
                        question={flagged}
                        onChangeKey={(optionId) => setKeyChange({ question: flagged, optionId })}
                    />
                )}

                {data.questions.length === 0 ? (
                    <Notice tone="info" title="No choice questions">This exam has no QCM questions to grade.</Notice>
                ) : (
                    <>
                        <QuestionCorrectRateChart questions={data.questions} selectedId={selectedId} onSelect={setSelectedId} />
                        {question && <AnswerDistributionTable question={question} />}
                    </>
                )}
            </div>

            {keyChange && examId && (
                <ChangeKeyDialog
                    question={keyChange.question}
                    optionId={keyChange.optionId}
                    onClose={() => setKeyChange(null)}
                    onSave={async (reason) => {
                        setError('')
                        setSuccess('')
                        try {
                            await correctAnswerKey(keyChange.question.id, examId, [keyChange.optionId], reason)
                        } catch (cause) {
                            if (cause instanceof ApiError && cause.status > 0 && cause.status < 500 && cause.status !== 408) throw cause
                            setRefreshRequired(true)
                            setError('The correction may have been saved. Refresh grading before trying again.')
                            return
                        }
                        setSuccess(`Q${keyChange.question.questionNumber}: the key was changed and automatic scores were recalculated. Confirmed final scores were kept.`)
                        try {
                            await load(examId)
                        } catch {
                            setRefreshRequired(true)
                            setError('The correction was saved, but grading could not be refreshed.')
                        }
                    }}
                />
            )}
        </>
    )
}

/** "Possible answer-key error on Q4": what the key says, what most students chose, and the fix. */
function KeyErrorBanner({ question, onChangeKey }: {
    question: LiveChoiceQuestionAnalysis
    onChangeKey: (optionId: string) => void
}) {
    const options = question.answerDistribution
    const describe = (index: number) => `${optionLetter(index)} (${options[index]!.optionText})`
    const keyed = options.flatMap((option, index) => option.isAnswerKey ? [describe(index)] : [])
    const suggestedIndex = options.findIndex((option) => option.optionId === question.suggestedOptionId)
    if (suggestedIndex < 0) return null
    const suggested = options[suggestedIndex]!

    return (
        <Notice
            tone="warning"
            title={`Possible answer-key error on Q${question.questionNumber}`}
            action={question.type === 'qcm_single' ? (
                <Button type="button" size="sm" onClick={() => onChangeKey(suggested.optionId)}>
                    Change key to {optionLetter(suggestedIndex)}
                </Button>
            ) : undefined}
        >
            “{question.questionText}” is keyed {keyed.join(' and ')}. {suggested.chosenPercentage}% of students
            chose {describe(suggestedIndex)}.
        </Notice>
    )
}

/** The API needs a reason for every key change (kept in the audit log), so the confirmation asks for it. */
function ChangeKeyDialog({ question, optionId, onClose, onSave }: {
    question: LiveChoiceQuestionAnalysis
    optionId: string
    onClose: () => void
    onSave: (reason: string) => Promise<void>
}) {
    const [reason, setReason] = useState('')
    const [busy, setBusy] = useState(false)
    const saving = useRef(false)
    const [error, setError] = useState('')
    const index = question.answerDistribution.findIndex((option) => option.optionId === optionId)
    const letter = optionLetter(index)
    const trimmed = reason.trim()

    async function save() {
        if (saving.current || trimmed.length < REASON_MIN) return
        saving.current = true
        setBusy(true)
        setError('')
        try {
            await onSave(trimmed)
            onClose()
        } catch (cause) {
            setError(answerKeyErrorMessage(cause))
        } finally {
            saving.current = false
            setBusy(false)
        }
    }

    return (
        <Dialog
            open
            onClose={busy ? () => {} : onClose}
            title={`Change the key of Q${question.questionNumber} to ${letter}?`}
            description="Automatic scores for this question will be recalculated. Teacher-confirmed final scores will stay as saved."
            size="sm"
            footer={(
                <>
                    <Button type="button" onClick={onClose} disabled={busy}>Cancel</Button>
                    <Button type="button" variant="primary" loading={busy} disabled={trimmed.length < REASON_MIN} onClick={() => void save()}>
                        Change key and regrade
                    </Button>
                </>
            )}
        >
            <Field label="Reason" hint="Kept in the audit log." error={error || undefined}>
                <Textarea rows={3} maxLength={REASON_MAX} value={reason} onChange={(event) => setReason(event.target.value)} />
            </Field>
        </Dialog>
    )
}

function answerKeyErrorMessage(cause: unknown): string {
    if (!(cause instanceof ApiError)) return 'Could not change the answer key. Try again.'
    const fieldMessage = Object.values(cause.fieldErrors).flat()[0]
    if (cause.status === 422 && fieldMessage) return fieldMessage
    if (cause.status === 409) return cause.message
    return 'Could not change the answer key. Check the selection and try again.'
}
