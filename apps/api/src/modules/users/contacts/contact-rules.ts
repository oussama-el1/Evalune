import type {
  CONTACTS_PAGE_SIZE as ContractPageSize,
  UserSearchPolicy as ContractSearchPolicy,
} from '@evalune/contracts'

export const UserSearchPolicy = { minLength: 3, maxLength: 254, maxResults: 20 } as const satisfies typeof ContractSearchPolicy

export const CONTACTS_PAGE_SIZE = 25 satisfies typeof ContractPageSize
