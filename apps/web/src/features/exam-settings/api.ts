import { api } from '@/lib/api'
import { SecurityLevel, ViolationRule, type LocationRuleResponse, type UpdateLocationRule } from '@evalune/contracts'

export type IntegrityPolicyValues = {
  securityLevel: SecurityLevel
  violationRule: ViolationRule
  violationThreshold: number | null
}

type PersistedIntegrityPolicy = IntegrityPolicyValues & {
  examId: string
  id: string
  createdAt: string
  updatedAt: string
}

type DefaultIntegrityPolicy = IntegrityPolicyValues & { examId: string; id?: never }

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const policyKeys = new Set(['examId', 'securityLevel', 'violationRule', 'violationThreshold', 'id', 'createdAt', 'updatedAt'])
// The current persistence layer stores a signed 32-bit integer.
export const maxStoredViolationThreshold = 2_147_483_647

export function isViolationThreshold(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= maxStoredViolationThreshold
}

function isPolicyTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const time = new Date(value)
  return Number.isFinite(time.getTime()) && time.toISOString() === value
}

export function sameIntegrityPolicy(a: IntegrityPolicyValues, b: IntegrityPolicyValues) {
  return a.securityLevel === b.securityLevel && a.violationRule === b.violationRule &&
    a.violationThreshold === b.violationThreshold
}

function confirmIntegrityPolicy(response: unknown, examId: string): DefaultIntegrityPolicy | PersistedIntegrityPolicy {
  if (typeof response !== 'object' || !response || Array.isArray(response) ||
    Object.keys(response).some((key) => !policyKeys.has(key)) ||
    !('examId' in response) || typeof response.examId !== 'string' || !uuid.test(response.examId) ||
    response.examId.toLowerCase() !== examId.toLowerCase() ||
    !('securityLevel' in response) || !Object.values(SecurityLevel).some((level) => level === response.securityLevel) ||
    !('violationRule' in response) || !Object.values(ViolationRule).some((rule) => rule === response.violationRule) ||
    !('violationThreshold' in response) ||
    (response.violationRule === 'warn_only' ? response.violationThreshold !== null : !isViolationThreshold(response.violationThreshold))) {
    throw new Error('The server returned an invalid security policy.')
  }
  const values = response as IntegrityPolicyValues & { examId: string }
  if (!('id' in response || 'createdAt' in response || 'updatedAt' in response) &&
    values.securityLevel === 'standard' && values.violationRule === 'warn_only') return values

  if ('id' in response && typeof response.id === 'string' && uuid.test(response.id) &&
    'createdAt' in response && isPolicyTimestamp(response.createdAt) &&
    'updatedAt' in response && isPolicyTimestamp(response.updatedAt)) {
    return { ...values, id: response.id, createdAt: response.createdAt, updatedAt: response.updatedAt }
  }
  throw new Error('The server returned incomplete security policy metadata.')
}

function integrityPolicyPath(examId: string) {
  return `/exams/${encodeURIComponent(examId)}/integrity-policy`
}

export async function getIntegrityPolicy(examId: string, signal: AbortSignal) {
  return confirmIntegrityPolicy(await api<unknown>(integrityPolicyPath(examId), { signal }), examId)
}

export async function updateIntegrityPolicy(examId: string, body: IntegrityPolicyValues) {
  const confirmed = confirmIntegrityPolicy(await api<unknown>(integrityPolicyPath(examId), { method: 'PUT', body }), examId)
  if (confirmed.id === undefined || !sameIntegrityPolicy(confirmed, body)) {
    throw new Error('The server could not confirm the submitted security policy.')
  }
  return confirmed
}

export async function getLocationRule(examId: string): Promise<LocationRuleResponse>
{
  return api(`/exams/${examId}/location-rule`)
}

export async function updateLocationRule(examId: string, body: UpdateLocationRule,): Promise<LocationRuleResponse>
{

  return api(`/exams/${examId}/location-rule`,
    {
        method: 'PUT',
        body,
  })
}

export function getCurrentLocation() : Promise<GeolocationPosition>
{
    return new Promise((t , f) => {
        if (!navigator.geolocation)
            return f(new Error('Geolocation is not supported by your browser.'))
        navigator.geolocation.getCurrentPosition((pos) => t(pos) , (err) => f(err) , {enableHighAccuracy : true , timeout : 8000})
    })
}
