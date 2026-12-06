// Owner: Member 3
// US-39: a student reads their own results (decisions E12, G2, G12). Read-only: nothing is written here.
import { Injectable } from '@nestjs/common'
import type {
  ExamStatus,
  ExamType,
  ResultsVisibility,
  StudentResultDetail,
  StudentResultExam,
  StudentResultPublished,
  StudentResultScore,
  StudentResultSummary,
} from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import { GradingDataService, notFound } from './grading-data'
import type { ResultReportContext } from './result-report'
import { studentResultState, toStudentQuestion, unpublishedState } from './student-results-view'

const examSelect = {
  id: true,
  title: true,
  type: true,
  status: true,
  ownerId: true,
  windowStartsAt: true,
  windowEndsAt: true,
  resultsVisibility: true,
} as const

const resultSelect = {
  totalScore: true,
  maxScore: true,
  penaltyPoints: true,
  finalScore: true,
  cancelled: true,
  publishedAt: true,
} as const

interface ExamRow {
  id: string
  title: string
  type: ExamType
  status: ExamStatus
  ownerId: string
  windowStartsAt: Date | null
  windowEndsAt: Date | null
  resultsVisibility: ResultsVisibility
}

interface ResultRow {
  totalScore: { toNumber(): number }
  maxScore: { toNumber(): number }
  penaltyPoints: { toNumber(): number }
  finalScore: { toNumber(): number }
  cancelled: boolean
  publishedAt: Date
}

/**
 * The only rule that matters: scores and corrections come from the frozen AttemptResult (written by the
 * US-38 publish) and, per question, from AnswerGrade.finalScore/comment, and only once that row exists.
 * Before it, the student gets a state and nothing else. Another student's attempt, or an exam never
 * submitted, is a 404 (the same answer as an unknown exam, so it reveals nothing).
 *
 * The frozen questions come through GradingDataService (ExamsService.frozenSelection).
 * Answers come through ExamSessionsService.listAnswers.
 * TODO(Member 2, C7): attempts and attempt_questions are still read here, because ExamSessionsService
 * has no method for them yet. Needed:
 *   - listStudentSubmissions(studentId) → { attemptId, examId, submittedAt, exam: { title, type, window, status,
 *     ownerId, resultsVisibility } }[] (with the exam fields from ExamsService if it must)
 *   - getAttemptQuestions(attemptId) → the questions received (order, optionOrder)
 * When they exist, use them and drop PrismaService for everything but AttemptResult and AnswerGrade.
 */
@Injectable()
export class StudentResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly data: GradingDataService,
    private readonly sessions: ExamSessionsService,
    private readonly users: UsersService,
    private readonly organizations: OrganizationsService,
  ) {}

  /** GET /students/me/results: every exam this student submitted, newest first; a score only once published. */
  async list(studentId: string): Promise<StudentResultSummary[]> {
    const attempts = await this.prisma.attempt.findMany({
      where: { studentId, submittedAt: { not: null } },
      orderBy: [{ submittedAt: 'desc' }, { id: 'asc' }],
      select: { submittedAt: true, exam: { select: examSelect }, result: { select: resultSelect } },
    })
    return attempts.map((attempt) => {
      const state = studentResultState(attempt.exam.status, attempt.result !== null)
      return {
        exam: toExam(attempt.exam),
        state,
        submittedAt: attempt.submittedAt!.toISOString(),
        score: state === 'published' && attempt.result ? toScore(attempt.result) : null,
      }
    })
  }

  /** GET /students/me/results/{examId}: the state only, or the published score and per-question correction. */
  async detail(studentId: string, examId: string): Promise<StudentResultDetail> {
    const attempt = await this.prisma.attempt.findUnique({
      where: { examId_studentId: { examId, studentId } },
      select: {
        id: true,
        submittedAt: true,
        exam: { select: examSelect },
        result: { select: resultSelect },
      },
    })
    if (!attempt || attempt.submittedAt === null) throw notFound('Result not found.')

    const exam = toExam(attempt.exam)
    const submittedAt = attempt.submittedAt.toISOString()
    // Nothing else is read before publication: no grade, no question, no key.
    if (!attempt.result) return { state: unpublishedState(attempt.exam.status), exam, submittedAt }

    const score = toScore(attempt.result)
    const visibility = attempt.exam.resultsVisibility
    const [teacherName, questions] = await Promise.all([
      this.teacherName(attempt.exam.ownerId),
      score.cancelled ? Promise.resolve([]) : this.questions(attempt.id, examId, visibility),
    ])
    return { state: 'published', exam, submittedAt, visibility, teacherName, score, questions }
  }

  /** The published detail, or 404 when there is none (the PDF route). */
  async publishedDetail(studentId: string, examId: string): Promise<StudentResultPublished> {
    const detail = await this.detail(studentId, examId)
    if (detail.state !== 'published') throw notFound('Result not found.')
    return detail
  }

  /** The PDF route: the published detail, plus the student, organization and group for the report header. */
  async report(studentId: string, examId: string): Promise<{ detail: StudentResultPublished; context: ResultReportContext }> {
    const detail = await this.publishedDetail(studentId, examId)
    const attempt = await this.prisma.attempt.findUnique({
      where: { examId_studentId: { examId, studentId } },
      select: { exam: { select: { organizationId: true, group: true } } },
    })
    const organizationId = attempt?.exam.organizationId
    const [[student], organizationNames] = await Promise.all([
      this.users.getSummaries([studentId]),
      this.organizations.getNames(organizationId ? [organizationId] : []),
    ])
    const context: ResultReportContext = {
      studentName: student?.name ?? 'Student',
      studentEmail: student?.email ?? '',
      organizationName: (organizationId && organizationNames.get(organizationId)) || 'Evalune',
      group: attempt?.exam.group ?? null,
      generatedAt: new Date(),
    }
    return { detail, context }
  }

  /**
   * The questions this attempt got (question pools, E6), in the order the student saw them, from the frozen
   * copy (E1). Grades: only finalScore and comment are selected, never the AI fields or the automatic score.
   */
  private async questions(attemptId: string, examId: string, visibility: ResultsVisibility) {
    const examQuestions = await this.data.examQuestions(examId)
    const [given, examAnswers, grades] = await Promise.all([
      this.prisma.attemptQuestion.findMany({
        where: { attemptId },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { optionOrder: true, examQuestion: { select: { questionId: true } } },
      }),
      this.sessions.listAnswers(examId, examQuestions.map((row) => row.questionId)),
      this.prisma.answerGrade.findMany({
        where: { attemptId },
        select: { questionId: true, finalScore: true, comment: true },
      }),
    ])
    const answers = examAnswers.filter((answer) => answer.attemptId === attemptId)
    const byId = new Map(examQuestions.map((row) => [row.questionId, row]))
    const answerOf = new Map(answers.map((row) => [row.questionId, row]))
    const gradeOf = new Map(grades.map((row) => [row.questionId, row]))

    // Same rule as the published maxScore: the drawn questions, or every exam question when none were recorded.
    const order =
      given.length > 0
        ? given.map((row) => ({ questionId: row.examQuestion.questionId, optionOrder: row.optionOrder }))
        : examQuestions.map((row) => ({ questionId: row.questionId, optionOrder: [] as string[] }))

    const inputs = order.flatMap(({ questionId, optionOrder }) => {
      const row = byId.get(questionId)
      if (!row) return []
      const grade = gradeOf.get(questionId)
      return [
        {
          questionId,
          question: row.question,
          optionOrder,
          answer: answerOf.get(questionId) ?? null,
          grade: grade ? { finalScore: grade.finalScore?.toNumber() ?? null, comment: grade.comment } : null,
        },
      ]
    })
    return inputs.map((input, index) => toStudentQuestion(input, index + 1, visibility))
  }

  private async teacherName(ownerId: string): Promise<string> {
    const [owner] = await this.users.getSummaries([ownerId])
    return owner?.name ?? 'Your teacher'
  }
}

function toExam(exam: ExamRow): StudentResultExam {
  return {
    id: exam.id,
    title: exam.title,
    type: exam.type,
    windowStartsAt: exam.windowStartsAt?.toISOString() ?? null,
    windowEndsAt: exam.windowEndsAt?.toISOString() ?? null,
  }
}

function toScore(row: ResultRow): StudentResultScore {
  return {
    totalScore: row.totalScore.toNumber(),
    maxScore: row.maxScore.toNumber(),
    penaltyPoints: row.penaltyPoints.toNumber(),
    finalScore: row.finalScore.toNumber(),
    cancelled: row.cancelled,
    publishedAt: row.publishedAt.toISOString(),
  }
}
