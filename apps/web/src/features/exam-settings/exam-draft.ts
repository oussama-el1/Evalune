import type { CreateDraftExamRequest, CreateDraftExamResponse, PatchDraftExamRequest } from '@evalune/contracts'

export type BasicsDraft = Pick<CreateDraftExamResponse, 'title' | 'description' | 'group' | 'type'>
export type BasicsPatch = Pick<PatchDraftExamRequest, keyof BasicsDraft>
export type BasicsErrors = Partial<Record<keyof BasicsDraft, string[]>>

export const emptyBasics: BasicsDraft = { title: '', description: null, group: null, type: 'remote' }

function normalizedTitle(title: string): string {
  return title.trim()
}

export function examBasics({ title, description, group, type }: BasicsDraft): BasicsDraft {
  return { title, description, group, type }
}

export function validateBasics(draft: BasicsDraft): BasicsErrors {
  return normalizedTitle(draft.title) ? {} : { title: ['Title is required.'] }
}

export function createExamRequest(draft: BasicsDraft): CreateDraftExamRequest {
  return {
    title: normalizedTitle(draft.title),
    ...(draft.description !== null && { description: draft.description }),
    ...(draft.group !== null && { group: draft.group }),
    ...(draft.type !== 'remote' && { type: draft.type }),
  }
}

export function patchExamRequest(draft: BasicsDraft, baseline: BasicsDraft): BasicsPatch {
  const title = normalizedTitle(draft.title)
  return {
    ...(title !== normalizedTitle(baseline.title) && { title }),
    ...(draft.description !== baseline.description && { description: draft.description }),
    ...(draft.group !== baseline.group && { group: draft.group }),
    ...(draft.type !== baseline.type && { type: draft.type }),
  }
}

export function rebaseBasics(server: BasicsDraft, submitted: BasicsDraft, current: BasicsDraft): BasicsDraft {
  return {
    title: normalizedTitle(current.title) === normalizedTitle(submitted.title) ? server.title : current.title,
    description: current.description === submitted.description ? server.description : current.description,
    group: current.group === submitted.group ? server.group : current.group,
    type: current.type === submitted.type ? server.type : current.type,
  }
}

export function currentBasicsErrors(errors: Record<string, string[]>, submitted: BasicsDraft, current: BasicsDraft): BasicsErrors {
  const fields = ['title', 'description', 'group', 'type'] as const
  return Object.fromEntries(fields.flatMap((field) => {
    const matches = field === 'title' ? normalizedTitle(current.title) === normalizedTitle(submitted.title) : current[field] === submitted[field]
    return matches && errors[field]?.length ? [[field, errors[field]]] : []
  }))
}
