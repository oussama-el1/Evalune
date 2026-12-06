import { OrganizationNamePolicy } from '@evalune/contracts'

export const { minLength: NAME_MIN_LENGTH, maxLength: NAME_MAX_LENGTH } = OrganizationNamePolicy

export function checkOrganizationName(name: string): string | null {
  const length = name.trim().length
  if (length === 0) return 'Enter a name for the organization.'
  if (length < NAME_MIN_LENGTH || length > NAME_MAX_LENGTH) return `Use ${NAME_MIN_LENGTH} to ${NAME_MAX_LENGTH} characters.`
  return null
}
