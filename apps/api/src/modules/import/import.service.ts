import { HttpStatus, Inject, Injectable } from '@nestjs/common'
import type { CreateQuestionRequest, SaveImportedQuestionsResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { PrismaService } from '../../prisma/prisma.service'
import { REDIS_CLIENT, RedisClient } from '../../redis/redis.constants'
import { ExamsService } from '../exams/exams.service'
import { QuestionsService } from '../questions/questions.service'

const SAVE_MEMORY_SECONDS = 24 * 60 * 60
const SAVE_RUNNING = 'running'

const saveKey = (ownerId: string, examId: string, saveId: string) => `import-save:${ownerId}:${examId}:${saveId}`

@Injectable()
export class ImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly questions: QuestionsService,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
  ) {}

  /**
   * One transaction: every question is checked before the first write, then created and appended.
   * The save id makes a repeated click or a retry after a lost answer return the first result.
   */
  async saveQuestions(
    examId: string,
    ownerId: string,
    saveId: string,
    drafts: readonly CreateQuestionRequest[],
  ): Promise<SaveImportedQuestionsResponse> {
    const key = saveKey(ownerId, examId, saveId)
    const claimed = await this.redis.set(key, SAVE_RUNNING, { NX: true, EX: SAVE_MEMORY_SECONDS })
    if (!claimed) return this.earlierResult(key)

    try {
      const questionIds = await this.prisma.$transaction(async (tx) => {
        const exam = await this.exams.findOwnedDraftSettings(examId, ownerId, tx)
        if (!exam) throw examNotFound()
        const ids = await this.questions.bulkCreate(tx, exam.organizationId, ownerId, drafts)
        await this.exams.appendQuestions(tx, examId, ownerId, ids)
        return ids
      })
      const result: SaveImportedQuestionsResponse = { examId, questionIds }
      await this.redis.set(key, JSON.stringify(result), { EX: SAVE_MEMORY_SECONDS })
      return result
    } catch (error) {
      await this.redis.del(key)
      throw error
    }
  }

  private async earlierResult(key: string): Promise<SaveImportedQuestionsResponse> {
    const stored = await this.redis.get(key)
    if (!stored || stored === SAVE_RUNNING) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This save is still running. Wait a moment and check the exam.')
    }
    return JSON.parse(stored) as SaveImportedQuestionsResponse
  }
}

function examNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
}
