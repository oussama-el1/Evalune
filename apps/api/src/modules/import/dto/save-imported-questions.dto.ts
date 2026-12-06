import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsUUID } from 'class-validator'
import { MAX_IMPORT_SAVE_QUESTIONS, type CreateQuestionRequest, type SaveImportedQuestionsRequest } from '@evalune/contracts'

/** Only the envelope is checked here. Each question is checked by QuestionsService.bulkCreate, like manual creation. */
export class SaveImportedQuestionsDto implements SaveImportedQuestionsRequest {
  @IsUUID('all', { message: 'Save id must be a UUID.' })
  saveId!: string

  @IsArray({ message: 'Questions must be an array.' })
  @ArrayMinSize(1, { message: 'Add at least one question.' })
  @ArrayMaxSize(MAX_IMPORT_SAVE_QUESTIONS, { message: `Save at most ${MAX_IMPORT_SAVE_QUESTIONS} questions at once.` })
  @IsObject({ each: true, message: 'Every question must be an object.' })
  questions!: CreateQuestionRequest[]
}
