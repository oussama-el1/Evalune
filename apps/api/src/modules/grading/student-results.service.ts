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
import { ExamsService } from '../exams/exams.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import { GradingDataService, notFound } from './grading-data'
import type { ResultReportContext } from './result-report'
import { studentResultState, toStudentQuestion, unpublishedState } from './student-results-view'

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
 * Attempts, received questions and answers come from ExamSessionsService, exam fields from ExamsService,
 * frozen questions from GradingDataService.
 */
@Injectable()
export class StudentResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly data: GradingDataService,
    private readonly sessions: ExamSessionsService,
    private readonly exams: ExamsService,
    private readonly users: UsersService,
    private readonly organizations: OrganizationsService,
  ) {}

  /** GET /students/me/results: every exam this student submitted, newest first; a score only once published. */
  async list(studentId: string): Promise<StudentResultSummary[]> {
    const attempts = await this.sessions.listStudentSubmissions(studentId)
    const [exams, results] = await Promise.all([
      this.exams.getReportInfos(attempts.map((attempt) => attempt.examId)),
      this.resultsOf(attempts.map((attempt) => attempt.id)),
    ])
    return attempts.flatMap((attempt) => {
      const exam = exams.get(attempt.examId)
      if (!exam) return []
      const result = results.get(attempt.id) ?? null
      const state = studentResultState(exam.status, result !== null)
      return [{
        exam: toExam(exam),
        state,
        submittedAt: attempt.submittedAt.toISOString(),
        score: state === 'published' && result ? toScore(result) : null,
      }]
    })
  }

  /** GET /students/me/results/{examId}: the state only, or the published score and per-question correction. */
  async detail(studentId: string, examId: string): Promise<StudentResultDetail> {
    const attempt = await this.sessions.getStudentSubmission(examId, studentId)
    const examRow = attempt ? await this.exams.getReportInfo(examId) : null
    if (!attempt || !examRow) throw notFound('Result not found.')

    const exam = toExam(examRow)
    const submittedAt = attempt.submittedAt.toISOString()
    const result = (await this.resultsOf([attempt.id])).get(attempt.id)
    // Nothing else is read before publication: no grade, no question, no key.
    if (!result) return { state: unpublishedState(examRow.status), exam, submittedAt }

    const score = toScore(result)
    const visibility = examRow.resultsVisibility
    const [teacherName, questions] = await Promise.all([
      this.teacherName(examRow.ownerId),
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
    const exam = await this.exams.getReportInfo(examId)
    const organizationId = exam?.organizationId
    const [[student], organizationNames] = await Promise.all([
      this.users.getSummaries([studentId]),
      this.organizations.getNames(organizationId ? [organizationId] : []),
    ])
    const context: ResultReportContext = {
      studentName: student?.name ?? 'Student',
      studentEmail: student?.email ?? '',
      organizationName: (organizationId && organizationNames.get(organizationId)) || 'Evalune',
      group: exam?.group ?? null,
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
      this.sessions.listReceivedQuestions(attemptId),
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
        ? given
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

  /** The frozen results of these attempts (written once, at publication). */
  private async resultsOf(attemptIds: readonly string[]): Promise<Map<string, ResultRow>> {
    if (attemptIds.length === 0) return new Map()
    const rows = await this.prisma.attemptResult.findMany({
      where: { attemptId: { in: [...attemptIds] } },
      select: { attemptId: true, ...resultSelect },
    })
    return new Map(rows.map(({ attemptId, ...row }) => [attemptId, row]))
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
