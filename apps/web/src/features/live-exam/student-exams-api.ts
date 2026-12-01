import { useCallback, useEffect, useState } from 'react'
import type { StudentExam, StudentExamList } from '@evalune/contracts'
import { api, ApiError } from '@/lib/api'

export const studentExamsApi = {
  /** 200 · 401 · 403 for teachers and admins */
  list: () => api<StudentExamList>('/students/me/exams'),
}

export type StudentExamsLoad =
  | { kind: 'loading' }
  | { kind: 'ready'; exams: StudentExam[] }
  | { kind: 'error' }

/** My exams, loaded once, with a retry for the error state. */
export function useStudentExams(): { load: StudentExamsLoad; retry: () => void } {
  const [load, setLoad] = useState<StudentExamsLoad>({ kind: 'loading' })

  const fetchExams = useCallback(async () => {
    setLoad({ kind: 'loading' })
    try {
      const { exams } = await studentExamsApi.list()
      setLoad({ kind: 'ready', exams })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setLoad({ kind: 'error' })
    }
  }, [])

  useEffect(() => {
    void fetchExams()
  }, [fetchExams])

  return { load, retry: () => void fetchExams() }
}
