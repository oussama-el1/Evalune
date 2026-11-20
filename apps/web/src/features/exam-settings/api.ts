import { api } from '@/lib/api'
import type {
  IntegrityPolicyResponse,
  UpdateIntegrityPolicyDto,
  LocationRuleResponse,
  UpdateLocationRule,
} from '@evalune/contracts'
import { resolve } from 'path'

export async function getIntegrityPolicy(examId: string): Promise<IntegrityPolicyResponse>
{
  return api(`/exams/${examId}/integrity-policy`)
}

export async function updateIntegrityPolicy(examId: string, body: UpdateIntegrityPolicyDto,): Promise<IntegrityPolicyResponse>
{
  return api(`/exams/${examId}/integrity-policy`,
    {
        method: 'PUT',
        body,
    })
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
