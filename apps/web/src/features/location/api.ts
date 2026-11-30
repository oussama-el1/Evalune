import { api } from '@/lib/api'
import { StudentLocationRule, LocationCheckRequest, LocationRecheckRequest, LocationVerificationResult, RoomCodeResponse } from '@evalune/contracts'

export { getLocationRule, updateLocationRule } from '@/features/exam-settings/api'



export function getStudentLocationRule(examId: string): Promise<StudentLocationRule | null> {
  return api(`/exams/${examId}/location-rule`)
}

// teacher asks for an exam room code
export async function getRoomCode(examId: string): Promise<RoomCodeResponse> { 
  return await api(`/exams/${examId}/room-code`)
}


// student submit a location check
export async function verifyLocationCheck(attemptId: string, body: LocationCheckRequest,): Promise<LocationVerificationResult>
{
  return await api(`/attempts/${attemptId}/location-checks`, {
    method: 'POST',
    body,
  })
}


// student location Recheck
export async function recheckLocation(attemptId: string,body: LocationRecheckRequest,): Promise<LocationVerificationResult>
{
  return await api(`/attempts/${attemptId}/location-recheck`, {
    method: 'POST',
    body,
  })
}
































// utils
export function isValidCidr(value: string): boolean
{
  if (typeof value !== 'string') return false

  const parts = value.split('/')

  if (parts.length !== 2) return false

  const [ip, prefixStr] = parts

  if (!/^\d+$/.test(prefixStr)) return false

  if (prefixStr.length > 1 && prefixStr.startsWith('0'))
      return false
  const prefix = Number(prefixStr)
  // Browser-safe version of isIP(ip)
  const isIpv4 =
    /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip.split('.').every((n) => Number(n) >= 0 && Number(n) <= 255)

  if (isIpv4) return prefix >= 0 && prefix <= 32 // IPv4: /0 to /32

  return false
}
export function getCurrentLocation() : Promise<GeolocationPosition>
{
    return new Promise((Resolve , Reject) => {
        if (!navigator.geolocation)
            return Reject(new Error('Geolocation is not supported by your browser.'))
        navigator.geolocation.getCurrentPosition((pos) => Resolve(pos) , (err) => Reject(err) , {enableHighAccuracy : true , timeout : 8000})
    })
}
