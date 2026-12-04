export const EARTH_RADIUS_METERS = 6_371_000

const toRad = (deg : number) => (deg * Math.PI) / 180

export function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number
{
    let dLat = toRad(lat2 - lat1)
    let dlon = toRad(lon2  - lon1)

    let a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dlon / 2) ** 2
    let c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

    return Math.round(EARTH_RADIUS_METERS * c)
}


export function evaluateGeofence(
  studentLat: number | null,
  studentLng: number | null,
  accuracyM: number | null,
  centerLat: number,
  centerLng: number,
  radiusM: number,
) : { passed: boolean; distanceM: number | null; failureReason: string | null }
{
    if (studentLat == null || studentLng == null)
     return  {passed : false , distanceM : null , failureReason : "GPS coordinates are required for map verification but were not provided." }


    const dis = calculateDistanceMeters(studentLat , studentLng , centerLat , centerLng); // this is the distance between the student and the center of the geofence, in meters

    accuracyM = Math.min(accuracyM ?? 0, 50)

    const maxAllowed = radiusM + accuracyM

    if (dis <= maxAllowed)
            return {passed : true , distanceM : dis , failureReason : null}

    return  {passed : false , distanceM : dis , failureReason : `Reported distance (${dis}m) exceeds the ` + `allowed threshold (${maxAllowed}m).` }
}


export function isConfirmedOutside(distanceM: number | null , accuracyM: number | null, radiusM: number): boolean
{

    if (distanceM === null || accuracyM === null)
        return false
    const maxAllowed = radiusM + accuracyM
    return distanceM > maxAllowed

}