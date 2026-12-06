import { api } from '@/lib/api'
import { EXAM_CONNECTION_HEADER, LocationCheckRequest, LocationRecheckRequest, LocationVerificationResult, RoomCodeResponse, StudentLocationRuleResponse } from '@evalune/contracts'

export { getLocationRule, updateLocationRule } from '@/features/exam-settings/api'

export function getStudentLocationRule(examId: string, signal?: AbortSignal): Promise<StudentLocationRuleResponse | null> {
  return api(`/exams/${encodeURIComponent(examId)}/location-rule`, { signal })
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


export function recheckLocation(
  attemptId: string, body: LocationRecheckRequest, credential: string, signal?: AbortSignal,
): Promise<LocationVerificationResult> {
  return api(`/attempts/${encodeURIComponent(attemptId)}/location-recheck`, {
    method: 'POST',
    headers: { [EXAM_CONNECTION_HEADER]: credential },
    body,
    signal,
  })
}

export function getCurrentLocation() : Promise<GeolocationPosition>
{
    return new Promise((Resolve , Reject) => {
        if (!navigator.geolocation)
            return Reject(new Error('Geolocation is not supported by your browser.'))
        navigator.geolocation.getCurrentPosition((pos) => Resolve(pos) , (err) => Reject(err) , {enableHighAccuracy : true , timeout : 8000})
    })
}
