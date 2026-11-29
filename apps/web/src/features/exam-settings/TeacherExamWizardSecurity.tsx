import { useEffect, useState } from 'react'
import type { SecurityLevel, ViolationRule } from '@evalune/contracts'
import { Button, Field, Icon, Input, Notice, Panel, Radio, cx } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { getIntegrityPolicy, updateIntegrityPolicy } from './api'
import { useParams } from 'react-router'

export interface TeacherExamWizardSecurityProps {
    examId: string
    onNext?: () => void
    onBack?: () => void
    readOnly?: boolean
}

interface LevelPreset {
    key: SecurityLevel
    title: string
    subtitle: string
    items: string[]
}

const PRESET_LEVELS: LevelPreset[] = [
    {
        key: 'standard',
        title: 'Standard',
        subtitle: 'Detect and warn',
        items: ['Fullscreen required', 'Tab and focus changes logged', 'Copy and paste blocked'],
    },
    {
        key: 'strict',
        title: 'Strict',
        subtitle: 'Recommended for graded exams',
        items: ['Everything in Standard', 'Single screen required', 'Lock after repeated violations'],
    },
    {
        key: 'maximum',
        title: 'Maximum',
        subtitle: 'High-stakes, supervised rooms',
        items: ['Everything in Strict', 'Auto-submit after violations', 'Second session refused immediately'],
    },
]

export function TeacherExamSecurityPage()
{
    const { examId } = useParams()
    if (!examId) return null

    return <TeacherExamWizardSecurity examId={examId} />
}

export function TeacherExamWizardSecurity({ examId, onNext, onBack, readOnly = false, }: TeacherExamWizardSecurityProps) {

    const toast = useToast()

    const [securityLevel, setSecurityLevel] = useState<SecurityLevel>('strict')
    const [violationRule, setViolationRule] = useState<ViolationRule>('lock_after')
    const [violationThreshold, setViolationThreshold] = useState<number>(3)

    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [errorMessage, setErrorMessage] = useState<string | null>(null)

    // Fetch initial policy on mount
    useEffect(() => {
        let cancelled = false
        async function loadPolicy() {
            try {
                setIsLoading(true)
                setErrorMessage(null)
                const policy = await getIntegrityPolicy(examId)
                if (!cancelled && policy) {
                    if (policy.securityLevel) {
                        setSecurityLevel(policy.securityLevel)
                    }
                    if (policy.violationRule) {
                        setViolationRule(policy.violationRule)
                    }
                    if (policy.violationThreshold != null) {
                        setViolationThreshold(policy.violationThreshold)
                    }
                }
            }
            catch (err) {
                // If 404 or draft not initialized yet, keep strict defaults
                if (!cancelled && err instanceof ApiError  || err instanceof Error)
                    setErrorMessage(err.message || 'Could not load existing security policy')
                else if (!cancelled)
                    setErrorMessage('Could not load existing security policy')
            }
            finally {
                if (!cancelled)
                    setIsLoading(false)
            }
        }

        if (examId) {
            loadPolicy()
        }
        else {
            setIsLoading(false)
        }

        return () => {
            cancelled = true
        }
    }, [examId])

    // Smart coupled preset selection
    function handleSelectPreset(level: SecurityLevel)
    {
        if (readOnly) return

        setSecurityLevel(level)

        if (level === 'standard') {
            setViolationRule('warn_only')
        } else if (level === 'strict') {
            setViolationRule('lock_after')
        } else if (level === 'maximum') {
            setViolationRule('auto_submit_after')
        }
    }

    // Save handler
    async function handleSave() {
        if (readOnly) {
            onNext?.()
            return
        }

        setIsSaving(true)
        setErrorMessage(null)

        try {
            await updateIntegrityPolicy(examId, {
                securityLevel,
                violationRule,
                violationThreshold: violationRule === 'warn_only' ? null : violationThreshold,
            })

            toast.show({
                tone: 'success',
                title: 'Security policy saved',
                body: `${PRESET_LEVELS.find((l) => l.key === securityLevel)?.title ?? 'Policy'} configuration updated.`,
            })

            onNext?.()
        }
        catch (err) {
            const msg = err instanceof ApiError ? err.message : 'Failed to save security policy'
            setErrorMessage(msg)
            toast.show({ tone: 'error', title: 'Save failed', body: msg })
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div className="max-w-4xl space-y-6">
            {errorMessage && (
                <Notice tone="error" title="Unable to save policy">
                    {errorMessage}
                </Notice>
            )}

            {/* Preset Cards */}
            <div className="grid gap-3 md:grid-cols-3">
                {PRESET_LEVELS.map(({ key, title, subtitle, items }) => {
                    const isSelected = securityLevel === key
                    return (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={isSelected}
                            disabled={readOnly || isLoading}
                            onClick={() => handleSelectPreset(key)}
                            className={cx(
                                'rounded-lg border bg-surface p-5 text-left transition-colors',
                                isSelected ? 'border-ever ring-1 ring-ever' : 'border-line hover:border-line-strong',
                                (readOnly || isLoading) && 'cursor-default',
                            )}
                        >
                            <div className="flex items-center justify-between">
                                <p className="text-card font-semibold text-ink">{title}</p>
                                {isSelected && <Icon name="check" className="text-ever" size={18} />}
                            </div>
                            <p className="text-meta text-muted mt-0.5">{subtitle}</p>
                            <ul className="mt-4 space-y-1.5">
                                {items.map((item) => (
                                    <li key={item} className="flex gap-2 text-[14px] text-ink-2">
                                        <Icon name="check" size={15} className="text-leaf mt-0.5 shrink-0" />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </button>
                    )
                })}
            </div>

            {/* Violation Rule Setting */}
            <Panel title="When a rule is broken">
                <div className="grid gap-5 sm:grid-cols-[1fr_200px]">
                    <div className="space-y-3">
                        <Radio
                            name="violation-rule"
                            checked={violationRule === 'warn_only'}
                            disabled={readOnly || isLoading}
                            onChange={() => setViolationRule('warn_only')}
                            label="Warn only"
                            desc="Student sees a warning; you see an alert."
                        />
                        <Radio
                            name="violation-rule"
                            checked={violationRule === 'lock_after'}
                            disabled={readOnly || isLoading}
                            onChange={() => setViolationRule('lock_after')}
                            label="Lock the attempt after N violations"
                            desc="You can unlock it from the live monitor."
                        />
                        <Radio
                            name="violation-rule"
                            checked={violationRule === 'auto_submit_after'}
                            disabled={readOnly || isLoading}
                            onChange={() => setViolationRule('auto_submit_after')}
                            label="Auto-submit after N violations"
                            desc="The attempt is submitted and marked Flagged."
                        />
                    </div>

                    <Field label="N violations">
                        <Input
                            id="nv"
                            type="number"
                            min={1}
                            max={10}
                            value={violationThreshold}
                            disabled={readOnly || isLoading || violationRule === 'warn_only'}
                            onChange={(e) =>
                                setViolationThreshold(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
                            }
                            className="font-mono"
                        />
                    </Field>
                </div>
            </Panel>

            {/* Transparency Comparison Panels */}
            <div className="grid gap-6 md:grid-cols-2">
                <Panel title="What the browser can block">
                    <ul className="space-y-2 text-[14px]">
                        {[
                            'Copy, cut, paste, right-click',
                            'Print and common shortcuts (Ctrl+P, Ctrl+S)',
                            'Opening the exam in a second tab or device',
                        ].map((item) => (
                            <li key={item} className="flex gap-2 text-ink-2">
                                <Icon name="lock" size={15} className="text-ever mt-0.5 shrink-0" />
                                <span>{item}</span>
                            </li>
                        ))}
                    </ul>
                </Panel>

                <Panel title="What it can only detect">
                    <ul className="space-y-2 text-[14px]">
                        {[
                            'Leaving fullscreen, switching tabs, window blur',
                            'A second screen or a window that is too small',
                            'Missed heartbeats and disconnections',
                        ].map((item) => (
                            <li key={item} className="flex gap-2 text-ink-2">
                                <Icon name="eye" size={15} className="text-ocean mt-0.5 shrink-0" />
                                <span>{item}</span>
                            </li>
                        ))}
                    </ul>
                </Panel>
            </div>

            {/* Privacy Notice */}
            <Notice tone="info" title="Alerts are not proof">
                Detections can have innocent causes, such as a notification stealing focus. You review every alert and decide the outcome. Evalune never uses the camera, microphone, or screen recording.
            </Notice>

            {/* Footer Navigation */}
            <div className="flex items-center justify-between border-t border-line pt-5">
                <Button
                    icon="chevronL"
                    disabled={!onBack || isSaving}
                    onClick={onBack}
                >
                    Back
                </Button>
                <span className="text-meta text-muted tnum font-mono">Step 8 of 11</span>
                <Button
                    variant="primary"
                    iconRight="chevronR"
                    loading={isSaving}
                    disabled={isLoading}
                    onClick={handleSave}
                >
                    Next
                </Button>
            </div>
        </div>
    )
}
