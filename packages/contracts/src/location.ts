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


