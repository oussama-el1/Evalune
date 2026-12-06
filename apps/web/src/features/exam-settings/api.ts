import { api } from '@/lib/api'
import { SecurityLevel, ViolationRule, type GetLocationRuleResponse, type LocationRuleResponse, type UpdateLocationRule } from '@evalune/contracts'
import { isCoordinate, isLocationRadius, roundLocationCoordinate, sameLocationValues, type LocationValues } from './location-rule-draft'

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

const locationKeys = {
  id: true, examId: true, mapEnabled: true, centerLat: true, centerLng: true, radiusM: true,
  networkEnabled: true, ipRanges: true, roomCodeEnabled: true, createdAt: true, updatedAt: true,
} satisfies Record<keyof LocationRuleResponse, true>

function validSavedCidr(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^([0-9a-f:.]+)\/(0|[1-9]\d*)$/i.exec(value)
  if (!match || match[0] !== value) return false
  const address = match[1]!
  const prefix = Number(match[2])
  if (!address.includes(':')) {
    const octets = address.split('.')
    return prefix <= 32 && octets.length === 4 && octets.every((octet) => /^(0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255)
  }
  if (prefix > 128) return false
  // The browser's IPv6 literal parser handles compression and embedded IPv4.
  try {
    new URL(`http://[${address}]/`)
    return true
  } catch {
    return false
  }
}

function isLocationRule(response: unknown, examId: string): response is LocationRuleResponse {
  if (typeof response !== 'object' || !response || Array.isArray(response) ||
    Object.keys(response).length !== Object.keys(locationKeys).length ||
    Object.keys(response).some((key) => !Object.hasOwn(locationKeys, key))) return false
  const rule = response as Record<keyof LocationRuleResponse, unknown>
  return typeof rule.id === 'string' && rule.id.length === 36 && uuid.test(rule.id) &&
    typeof rule.examId === 'string' && uuid.test(rule.examId) && rule.examId.toLowerCase() === examId.toLowerCase() &&
    isPolicyTimestamp(rule.createdAt) && isPolicyTimestamp(rule.updatedAt) && Date.parse(rule.updatedAt) >= Date.parse(rule.createdAt) &&
    typeof rule.mapEnabled === 'boolean' && typeof rule.networkEnabled === 'boolean' && typeof rule.roomCodeEnabled === 'boolean' &&
    (rule.mapEnabled ? isCoordinate(rule.centerLat, 90) && roundLocationCoordinate(rule.centerLat) === rule.centerLat &&
      isCoordinate(rule.centerLng, 180) && roundLocationCoordinate(rule.centerLng) === rule.centerLng && isLocationRadius(rule.radiusM)
      : rule.centerLat === null && rule.centerLng === null && rule.radiusM === null) &&
    Array.isArray(rule.ipRanges) && (rule.networkEnabled ? rule.ipRanges.length > 0 && rule.ipRanges.every(validSavedCidr) : rule.ipRanges.length === 0)
}

function locationPath(examId: string) {
  return `/exams/${encodeURIComponent(examId)}/location-rule`
}

export async function getLocationRule(examId: string, signal?: AbortSignal): Promise<GetLocationRuleResponse> {
  const response = await api<unknown>(locationPath(examId), { signal })
  if (response === null || isLocationRule(response, examId)) return response
  throw new Error('The server returned an invalid Location rule.')
}

export async function updateLocationRule(examId: string, body: UpdateLocationRule, saved?: LocationRuleResponse | null): Promise<LocationRuleResponse> {
  const response = await api<unknown>(locationPath(examId), { method: 'PUT', body })
  const expected: LocationValues = {
    ...body, centerLat: body.mapEnabled ? body.centerLat ?? null : null,
    centerLng: body.mapEnabled ? body.centerLng ?? null : null, radiusM: body.mapEnabled ? body.radiusM ?? null : null,
    ipRanges: body.networkEnabled ? body.ipRanges ?? [] : [],
  }
  if (!isLocationRule(response, examId) || !sameLocationValues(response, expected) ||
    (saved && (response.id !== saved.id || response.createdAt !== saved.createdAt))) {
    throw new Error('The server could not confirm the submitted Location rule.')
  }
  return response
}

export function getCurrentLocation(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'))
      return
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 })
  })
}
