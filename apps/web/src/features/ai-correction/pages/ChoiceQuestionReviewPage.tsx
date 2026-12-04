import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Button, ConfirmDialog, Notice } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { ApiError } from '@/lib/api'
import { AnswerDistributionTable } from '../components/AnswerDistributionTable'
import { QuestionCorrectRateChart } from '../components/QuestionCorrectRateChart'
import { correctAnswerKey, getQcmSummary, regradeQcm } from '../grading-api'
import type { LiveChoiceQuestionAnalysis, QcmSummaryResponse } from '../grading-types'
import '../styles/grading.css'

export function ChoiceQuestionReviewPage() {
    const { examId } = useParams<{ examId: string }>()
    const [data, setData] = useState<QcmSummaryResponse | null>(null)
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [keyIds, setKeyIds] = useState<string[]>([])
    const [reason, setReason] = useState('')
    const [confirm, setConfirm] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    useEffect(() => {
        if (!examId) return
        let cancelled = false
        getQcmSummary(examId).then((result) => {
            if (cancelled) return
            setData(result)
            const first = result.questions.find((question) => question.suggestedOptionId) ?? result.questions[0]
            setSelectedId(first?.id ?? null)
            setKeyIds(first?.answerDistribution.filter((option) => option.isAnswerKey).map((option) => option.optionId) ?? [])
        }).catch(() => { if (!cancelled) setError('Could not load QCM grading.') })
        return () => { cancelled = true }
    }, [examId])

    const question = data?.questions.find((item) => item.id === selectedId)

    function selectQuestion(item: LiveChoiceQuestionAnalysis) {
        setSelectedId(item.id)
        setKeyIds(item.answerDistribution.filter((option) => option.isAnswerKey).map((option) => option.optionId))
        setReason('')
        setSuccess('')
        setError('')
    }

    async function reload() {
        if (!examId) return
        const result = await getQcmSummary(examId)
        setData(result)
        const current = result.questions.find((item) => item.id === selectedId)
        setKeyIds(current?.answerDistribution.filter((option) => option.isAnswerKey).map((option) => option.optionId) ?? [])
    }

    async function saveKey() {
        if (!question || !examId) return
        setError('')
        try {
            await correctAnswerKey(question.id, examId, keyIds, reason.trim())
            await reload()
            setReason('')
            setSuccess('Answer key saved and submitted answers regraded.')
        } catch (cause) {
            setError(answerKeyErrorMessage(cause))
            throw new Error('Answer key update failed')
        }
    }

    async function regrade() {
        if (!examId) return
        setBusy(true)
        setError('')
        try {
            await regradeQcm(examId)
            await reload()
            setSuccess('Submitted QCM answers regraded.')
        } catch (cause) {
            setError(cause instanceof ApiError && cause.status === 409
                ? cause.message
                : 'Could not regrade QCM answers.')
        } finally {
            setBusy(false)
        }
    }

    if (error && !data) return <p role="alert">{error}</p>
    if (!data) return <p>Loading QCM grading...</p>

    const currentKey = question?.answerDistribution.filter((option) => option.isAnswerKey).map((option) => option.optionId) ?? []
    const changed = keyIds.length !== currentKey.length || keyIds.some((id) => !currentKey.includes(id))

    return (
        <>
            <ExamHeader exam={data.exam} active="grading" />
            <div className="choice-question-review-page">
                {error && <Notice tone="error" title="Action failed">{error}</Notice>}
                {success && <Notice tone="success" title="Grading updated">{success}</Notice>}
                <div className="flex flex-wrap items-center gap-3">
                    <label htmlFor="qcm-question">Question</label>
                    <select id="qcm-question" value={selectedId ?? ''} onChange={(event) => {
                        const next = data.questions.find((item) => item.id === event.target.value)
                        if (next) selectQuestion(next)
                    }} className="rounded-lg border border-[var(--line-strong)] bg-white px-3 py-2">
                        {data.questions.map((item) => <option key={item.id} value={item.id}>Q{item.questionNumber}</option>)}
                    </select>
                    <Button size="sm" onClick={() => void regrade()} loading={busy} disabled={data.questions.length === 0}>
                        Regrade all QCM
                    </Button>
                </div>
                {data.questions.length === 0 && <p>This exam has no choice questions.</p>}
                {question && (
                    <>
                        {question.suggestedOptionId && <Notice tone="warning" title={`Possible answer-key error on Q${question.questionNumber}`}>
                            Many students chose option {question.suggestedOptionId}. Review the key before changing it.
                        </Notice>}
                        <p>{question.questionText}</p>
                        <p>{question.correctRate}% received full points · {question.submittedCount} submitted answers</p>
                        <fieldset className="space-y-2">
                            <legend className="font-semibold">Correct {question.type === 'qcm_single' ? 'option' : 'options'}</legend>
                            {question.answerDistribution.map((option) => (
                                <label key={option.optionId} className="flex items-center gap-2">
                                    <input type={question.type === 'qcm_single' ? 'radio' : 'checkbox'} name="answer-key"
                                        checked={keyIds.includes(option.optionId)} onChange={() => {
                                            setKeyIds((ids) => question.type === 'qcm_single'
                                                ? [option.optionId]
                                                : ids.includes(option.optionId)
                                                    ? ids.filter((id) => id !== option.optionId)
                                                    : [...ids, option.optionId])
                                        }} />
                                    {option.optionId}: {option.optionText}
                                </label>
                            ))}
                        </fieldset>
                        <label className="block space-y-1">
                            <span>Reason for changing the key</span>
                            <textarea value={reason} onChange={(event) => setReason(event.target.value)}
                                rows={2} maxLength={1000} className="block w-full rounded-lg border border-[var(--line-strong)] p-2" />
                        </label>
                        <Button variant="primary" disabled={!changed || keyIds.length === 0 || reason.trim().length < 3}
                            onClick={() => setConfirm(true)}>Change key and regrade</Button>
                        <QuestionCorrectRateChart questions={data.questions} />
                        <AnswerDistributionTable question={question} />
                    </>
                )}
            </div>
            <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={saveKey}
                title="Change answer key?" body="All submitted answers to this question will be regraded. Students see results only after publication."
                confirmLabel="Change and regrade" />
        </>
    )
}

function answerKeyErrorMessage(cause: unknown): string {
    if (!(cause instanceof ApiError)) return 'Could not change the answer key. Try again.'
    if (cause.status === 501) return 'Answer-key correction is not available yet. Change the key in the question bank, then use "Regrade all QCM".'
    const fieldMessage = Object.values(cause.fieldErrors).flat()[0]
    if (cause.status === 422 && fieldMessage) return fieldMessage
    if (cause.status === 409) return cause.message
    return 'Could not change the answer key. Check the selection and try again.'
}
