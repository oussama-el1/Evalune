// Import (Member 3). The browser reads the file; this is the save contract.
import type { CreateQuestionRequest } from './exams'

/** Most questions one import save can add. */
export const MAX_IMPORT_SAVE_QUESTIONS = 200

/** Body of POST /exams/{examId}/import-questions: the previewed rows the teacher saves. */
export interface SaveImportedQuestionsRequest {
  /** A new UUID per Save click. Sending the same one again returns the first result instead of saving twice. */
  saveId: string
  /** Same shape as manual creation; checked again by the server. */
  questions: CreateQuestionRequest[]
}

export interface SaveImportedQuestionsResponse {
  examId: string
  /** The new question ids, in the order of the request; they were added at the end of the exam. */
  questionIds: string[]
}
