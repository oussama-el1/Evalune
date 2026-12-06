// Location check (Member 4). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const LocationMethod = {
  map_area: 'map_area',
  school_network: 'school_network',
  room_code: 'room_code',
  manual: 'manual',
} as const
export type LocationMethod = (typeof LocationMethod)[keyof typeof LocationMethod]

export const LocationCheckKind = {
  initial: 'initial',
  recheck: 'recheck',
} as const
export type LocationCheckKind = (typeof LocationCheckKind)[keyof typeof LocationCheckKind]


export interface LocationRuleResponse {
  id: string
  examId: string
  mapEnabled: boolean
  centerLat: number | null
  centerLng: number | null
  radiusM: number | null
  networkEnabled: boolean
  ipRanges: string[]
  roomCodeEnabled: boolean
  createdAt: string
  updatedAt: string
}

/** An authorized read returns JSON null when no rule has been saved. */
export type GetLocationRuleResponse = LocationRuleResponse | null

export interface StudentLocationRuleResponse extends Omit<LocationRuleResponse, 'centerLat' | 'centerLng' | 'ipRanges'> {
  centerLat: null
  centerLng: null
  ipRanges: []
  examTitle: string
}

/** An all-disabled rule is valid. The server clears fields for disabled methods. */
export interface UpdateLocationRule {
  mapEnabled: boolean
  centerLat?: number | null
  centerLng?: number | null
  radiusM?: number | null
  networkEnabled: boolean
  ipRanges?: string[]
  roomCodeEnabled: boolean
}

export interface LocationCheckRequest
{
  // we excluded client ip cuz we cant trust it so we had stript it from the socket
  lat ?: number | null
  lng ?: number | null
  accuracyM ?: number | null
  roomCode ?: string | null
}
export interface LocationRecheckRequest
{
  lat?: number | null
  lng?: number | null
  accuracyM?: number | null
}

export interface LocationCheckResponse
{
  id : string
  attemptId : string
  examId : string
  method  : LocationMethod
  kind: LocationCheckKind
  passed: boolean
  distanceM: number | null
  accuracyM: number | null
  failureReason: string | null
  checkedAt: string

}

export interface LocationVerificationResult
{

  passed: boolean
  checks: LocationCheckResponse[]

  errorMessage?: string | null
}

export interface RoomCodeStats {
    checkedIn: number
    waiting: number
    invited: number
    durationMinutes ?: number | null,
    windowStartsAt ?: string | null,
    group ?: string | null,
    windowEndsAt ?: string | null,
}
export interface RoomCodeResponse {
  code: string
  expiresInSeconds: number
  periodSeconds: number
  validUntil: string
  examTitle?: string
  stats?: RoomCodeStats
}
