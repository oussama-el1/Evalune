import { api } from '@/lib/api'
import type {
  GetIntegrityPolicyResponse,
  IntegrityPolicyResponse,
  UpdateIntegrityPolicyDto,
  TeacherLocationRule,
  LocationRuleResponse,
  UpdateLocationRule,
} from '@evalune/contracts'

export async function getIntegrityPolicy(examId: string): Promise<GetIntegrityPolicyResponse>
{
  return api(`/exams/${examId}/integrity-policy`)
}

export async function updateIntegrityPolicy(examId: string, body: UpdateIntegrityPolicyDto,): Promise<IntegrityPolicyResponse>
{
  return await api(`/exams/${examId}/integrity-policy`,
    {
        method: 'PUT',
        body,
    })
}

export async function getLocationRule(examId: string): Promise<TeacherLocationRule | null>
{
  return await api(`/exams/${examId}/location-rule`)
}

export async function updateLocationRule(examId: string, body: UpdateLocationRule,): Promise<LocationRuleResponse>
{

  return await api(`/exams/${examId}/location-rule`,
    {
        method: 'PUT',
        body,
  })
}


