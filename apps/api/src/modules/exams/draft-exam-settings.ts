import { HttpStatus } from '@nestjs/common'
import type { PatchDraftExamRequest, PatchDraftExamResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'

type ScheduleTimestamp = 'windowStartsAt' | 'windowEndsAt'
export type DraftSettings = Omit<Required<PatchDraftExamRequest>, ScheduleTimestamp> & {
  [Field in ScheduleTimestamp]: Date | null
}

const DEFAULT_LATE_JOIN_MINUTES = 15
const MINUTES_TO_MS = 60_000
const MAX_PRISMA_INT = 2_147_483_647

export function buildDraftSettingsUpdate(
  current: DraftSettings,
  patch: PatchDraftExamRequest,
): { changes: Partial<DraftSettings>; changedFields: (keyof DraftSettings)[] } {
  const merged: DraftSettings = {
    title: patch.title?.trim() ?? current.title,
    description: patch.description === undefined ? current.description : patch.description,
    group: patch.group === undefined ? current.group : patch.group,
    type: patch.type ?? current.type,
    windowStartsAt: mergeTimestamp('windowStartsAt', current.windowStartsAt, patch.windowStartsAt),
    windowEndsAt: current.windowEndsAt,
    durationMinutes: patch.durationMinutes === undefined ? current.durationMinutes : patch.durationMinutes,
    lateJoinMinutes: patch.lateJoinMinutes === undefined ? current.lateJoinMinutes : patch.lateJoinMinutes,
    shuffleQuestions: patch.shuffleQuestions ?? current.shuffleQuestions,
    shuffleOptions: patch.shuffleOptions ?? current.shuffleOptions,
    drawCount: patch.drawCount === undefined ? current.drawCount : patch.drawCount,
    resultsVisibility: patch.resultsVisibility ?? current.resultsVisibility,
  }

  if (!merged.title.trim()) invalidSetting('title', 'Title is required.')
  for (const field of ['durationMinutes', 'lateJoinMinutes', 'drawCount'] as const) {
    const value = merged[field]
    // A transition to remote discards an inherited on-site allowance.
    if (field === 'lateJoinMinutes' && merged.type === 'remote') continue
    if (value !== null && (!Number.isInteger(value) || value < 1 || value > MAX_PRISMA_INT)) {
      invalidSetting(field, 'Must be a positive integer within the supported range.')
    }
  }

  if (merged.type === 'on_site') {
    const allowance = merged.lateJoinMinutes ?? DEFAULT_LATE_JOIN_MINUTES
    if (merged.durationMinutes !== null && allowance > merged.durationMinutes) {
      if (current.type === 'remote' && merged.lateJoinMinutes === null) {
        invalidSetting('type', 'The default on-site late-entry allowance is 15 minutes. Set the duration to at least 15 minutes before switching, then set a shorter duration and allowance together in Schedule.')
      }
      invalidSetting('lateJoinMinutes', 'Late joining cannot exceed the exam duration.')
    }
    if (patch.windowEndsAt !== undefined) invalidSetting('windowEndsAt', 'On-site entry closing is set by the server.')
    merged.windowEndsAt = merged.windowStartsAt === null
      ? null
      : checkedTimestamp('windowEndsAt', new Date(
        merged.windowStartsAt.getTime() + allowance * MINUTES_TO_MS,
      ))
  } else {
    if (patch.lateJoinMinutes != null || (current.type === 'remote' && merged.lateJoinMinutes !== null)) {
      invalidSetting('lateJoinMinutes', 'Late joining is only configurable for on-site exams.')
    }
    merged.lateJoinMinutes = null
    merged.windowEndsAt = mergeTimestamp(
      'windowEndsAt', current.type === 'on_site' ? null : current.windowEndsAt, patch.windowEndsAt,
    )
    if (merged.windowStartsAt && merged.windowEndsAt && merged.windowEndsAt <= merged.windowStartsAt) {
      invalidSetting('windowEndsAt', 'End must follow start.')
    }
  }

  const changedFields = (Object.keys(merged) as (keyof DraftSettings)[]).filter(
    (field) => comparable(current[field]) !== comparable(merged[field]),
  )
  const changes: Partial<DraftSettings> = Object.fromEntries(changedFields.map((field) => [field, merged[field]]))
  return { changes, changedFields }
}

export function toPatchDraftExamResponse(
  exam: DraftSettings & Pick<PatchDraftExamResponse, 'id' | 'organizationId'> & {
    status: string
    updatedAt: Date
  },
): PatchDraftExamResponse {
  if (exam.status !== 'draft') throw new Error('Expected a draft exam.')
  return {
    id: exam.id,
    organizationId: exam.organizationId,
    title: exam.title,
    description: exam.description,
    group: exam.group,
    type: exam.type,
    status: exam.status,
    updatedAt: exam.updatedAt.toISOString(),
    windowStartsAt: exam.windowStartsAt?.toISOString() ?? null,
    windowEndsAt: exam.windowEndsAt?.toISOString() ?? null,
    durationMinutes: exam.durationMinutes,
    lateJoinMinutes: exam.lateJoinMinutes,
    shuffleQuestions: exam.shuffleQuestions,
    shuffleOptions: exam.shuffleOptions,
    drawCount: exam.drawCount,
    resultsVisibility: exam.resultsVisibility,
  }
}

function mergeTimestamp(field: ScheduleTimestamp, current: Date | null, patch: string | null | undefined): Date | null {
  if (patch === undefined) return current
  return patch === null ? null : checkedTimestamp(field, new Date(patch))
}

function checkedTimestamp(field: ScheduleTimestamp, date: Date): Date {
  const year = date.getUTCFullYear()
  // Keep normalized and derived dates in the four-digit ISO range used by the contract.
  if (!Number.isFinite(year) || year < 1 || year > 9999) invalidSetting(field, 'Timestamp is outside the supported range.')
  return date
}

function comparable(value: DraftSettings[keyof DraftSettings]) {
  return value instanceof Date ? value.getTime() : value
}

function invalidSetting(field: keyof DraftSettings, message: string): never {
  throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
    fieldErrors: { [field]: [message] },
  })
}
