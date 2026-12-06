// Owner: Member 2
import { Injectable } from '@nestjs/common'
import { examEntryAvailability, lobbyOpensAt } from '../../common/exam-entry-window'
import type { StudentExam, StudentExamList } from '@evalune/contracts'
import { ExamsService, type StudentExamRow } from '../exams/exams.service'
import { InvitationsService, type StudentInvitation } from '../invitations/invitations.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import { ExamSessionsService } from './exam-sessions.service'

/** A join request only matters while the exam can still be taken. */
const STATUSES_WHILE_PENDING = new Set<StudentExamRow['status']>(['published', 'open'])

/**
 * The student's dashboard (US-21): every exam they joined, or asked to join while it can still be
 * taken. Each module's data comes from that module's service (C7).
 */
@Injectable()
export class StudentExamsService {
  constructor(
    private readonly invitations: InvitationsService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly sessions: ExamSessionsService,
  ) {}

  async list(studentId: string): Promise<StudentExamList> {
    const invitations = await this.invitations.listForStudent(studentId)
    const myStatus = new Map(invitations.map((invitation) => [invitation.examId, invitation.status]))

    const rows = await this.exams.listForStudent([...myStatus.keys()])
    const visible = rows.filter((row) => isVisible(row, myStatus.get(row.id)))

    const organizationIds = unique(visible.map(row => row.organizationId))
    const now = await this.sessions.studentEntryTime()
    const [organizationNames, teacherNames, attempts, activeOrganizations] = await Promise.all([
      this.organizations.getNames(organizationIds),
      this.teacherNames(unique(visible.map((row) => row.ownerId))),
      this.sessions.listStudentAttempts(studentId, visible.filter((row) => myStatus.get(row.id) === 'joined').map((row) => row.id), now),
      this.organizations.activeIds(organizationIds),
    ])

    const exams = visible.map((row) =>
      toStudentExam(row, {
        entryAvailability: row.archivedAt !== null || !activeOrganizations.has(row.organizationId) || myStatus.get(row.id) !== 'joined'
          ? 'unavailable' : examEntryAvailability(row, now),
        myStatus: myStatus.get(row.id)!,
        myAttempt: attempts.get(row.id) ?? null,
        organizationName: organizationNames.get(row.organizationId) ?? '',
        teacherName: teacherNames.get(row.ownerId) ?? '',
      }),
    )
    return { exams, serverTime: now.toISOString() }
  }

  /** Names only: a student never sees a teacher's email. */
  private async teacherNames(teacherIds: string[]): Promise<Map<string, string>> {
    const summaries = await this.users.getSummaries(teacherIds)
    return new Map(summaries.map((summary) => [summary.id, summary.name]))
  }
}

function isVisible(row: StudentExamRow, status: StudentInvitation['status'] | undefined): boolean {
  if (status === 'joined') return true
  return status === 'pending_approval' && STATUSES_WHILE_PENDING.has(row.status)
}

function toStudentExam(
  row: StudentExamRow,
  extra: Pick<StudentExam, 'myStatus' | 'myAttempt' | 'organizationName' | 'teacherName' | 'entryAvailability'>,
): StudentExam {
  return {
    id: row.id,
    title: row.title,
    organizationName: extra.organizationName,
    teacherName: extra.teacherName,
    type: row.type,
    status: row.status,
    lobbyOpensAt: lobbyOpensAt(row.windowStartsAt).toISOString(),
    entryAvailability: extra.entryAvailability,
    windowStartsAt: row.windowStartsAt.toISOString(),
    windowEndsAt: row.windowEndsAt.toISOString(),
    durationMinutes: row.durationMinutes,
    questionCount: row.questionCount,
    myStatus: extra.myStatus,
    myAttempt: extra.myAttempt,
    cancelReason: row.cancelReason,
  }
}

function unique(ids: string[]): string[] {
  return [...new Set(ids)]
}
