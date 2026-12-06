import type { LocationRuleResponse, UpdateLocationRule } from '@evalune/contracts'

export type LocationValues = Required<UpdateLocationRule>
export type LocationDraft = Omit<LocationValues, 'centerLat' | 'centerLng' | 'radiusM' | 'ipRanges'> & {
  centerLat: string
  centerLng: string
  radiusM: string
  ipRanges: string
}
export type LocationField = keyof LocationDraft

export function locationDraftFromRule(rule: LocationRuleResponse | null): LocationDraft {
  return {
    mapEnabled: rule?.mapEnabled ?? false,
    centerLat: rule?.centerLat?.toString() ?? '',
    centerLng: rule?.centerLng?.toString() ?? '',
    radiusM: rule?.radiusM?.toString() ?? '150',
    networkEnabled: rule?.networkEnabled ?? false,
    ipRanges: rule?.ipRanges.join('\n') ?? '',
    roomCodeEnabled: rule?.roomCodeEnabled ?? false,
  }
}

export function isCoordinate(value: unknown, limit: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit
}

export function isLocationRadius(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 50 && value <= 500
}

export function prepareLocation(draft: LocationDraft): { values: LocationValues; errors: Partial<Record<LocationField, string>> } {
  const errors: Partial<Record<LocationField, string>> = {}
  const centerLat = draft.mapEnabled && draft.centerLat.trim() ? Number(draft.centerLat) : null
  const centerLng = draft.mapEnabled && draft.centerLng.trim() ? Number(draft.centerLng) : null
  const radiusM = draft.mapEnabled && draft.radiusM.trim() ? Number(draft.radiusM) : null
  const ipRanges = draft.networkEnabled ? draft.ipRanges.split(/[\s,]+/).filter(Boolean) : []
  if (draft.mapEnabled && !isCoordinate(centerLat, 90)) errors.centerLat = 'Enter a latitude from −90 to 90.'
  if (draft.mapEnabled && !isCoordinate(centerLng, 180)) errors.centerLng = 'Enter a longitude from −180 to 180.'
  if (draft.mapEnabled && !isLocationRadius(radiusM)) errors.radiusM = 'Enter a whole radius from 50 to 500 metres.'
  if (draft.networkEnabled && ipRanges.length === 0) errors.ipRanges = 'Enter at least one IPv4 or IPv6 CIDR range.'
  return { values: { mapEnabled: draft.mapEnabled, centerLat, centerLng, radiusM,
    networkEnabled: draft.networkEnabled, ipRanges, roomCodeEnabled: draft.roomCodeEnabled }, errors }
}

/** Match Decimal's rounding of the decimal representation sent in JSON. */
export function roundLocationCoordinate(value: number) {
  const [significand, exponent = '0'] = Math.abs(value).toString().split('e')
  const [whole, fraction = ''] = significand!.split('.')
  const digits = whole + fraction
  const boundary = whole!.length + Number(exponent) + 6
  if (boundary < 0) return 0
  const micros = Number(digits.slice(0, boundary).padEnd(boundary, '0'))
  const rounded = micros + (Number(digits[boundary]) >= 5 ? 1 : 0)
  return Math.sign(value) * rounded / 1_000_000
}

export function sameLocationValues(a: LocationValues, b: LocationValues) {
  const rounded = (coordinate: number | null) => coordinate === null ? null : roundLocationCoordinate(coordinate)
  return a.mapEnabled === b.mapEnabled && rounded(a.centerLat) === rounded(b.centerLat) &&
    rounded(a.centerLng) === rounded(b.centerLng) && a.radiusM === b.radiusM &&
    a.networkEnabled === b.networkEnabled && a.ipRanges.length === b.ipRanges.length &&
    a.ipRanges.every((range, index) => range === b.ipRanges[index]) && a.roomCodeEnabled === b.roomCodeEnabled
}

export function rebaseLocationDraft(saved: LocationDraft, submitted: LocationDraft, current: LocationDraft): LocationDraft {
  const mapChanged = current.mapEnabled !== submitted.mapEnabled || current.centerLat !== submitted.centerLat ||
    current.centerLng !== submitted.centerLng || current.radiusM !== submitted.radiusM
  const networkChanged = current.networkEnabled !== submitted.networkEnabled || current.ipRanges !== submitted.ipRanges
  const map = mapChanged ? current : saved
  const network = networkChanged ? current : saved
  return {
    mapEnabled: map.mapEnabled, centerLat: map.centerLat, centerLng: map.centerLng, radiusM: map.radiusM,
    networkEnabled: network.networkEnabled, ipRanges: network.ipRanges,
    roomCodeEnabled: current.roomCodeEnabled === submitted.roomCodeEnabled ? saved.roomCodeEnabled : current.roomCodeEnabled,
  }
}
