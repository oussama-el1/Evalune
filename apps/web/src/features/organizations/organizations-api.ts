import type { CreateOrganizationRequest, Organization } from '@evalune/contracts'
import { api } from '@/lib/api'

export const organizationsApi = {
  create: (body: CreateOrganizationRequest) => api<Organization>('/organizations', { method: 'POST', body }),
}
