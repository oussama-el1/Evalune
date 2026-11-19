// Owner: Member 2
import { Injectable } from '@nestjs/common'
import type { ExamStatus, ExamType } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import { AuthContext } from '../access-control/auth-context'

export interface ExamAccessInfo {
  id: string
  organizationId: string
  ownerId: string
  status: ExamStatus
  type: ExamType
  code: string | null
  windowStartsAt: Date | null
  windowEndsAt: Date | null
  durationMinutes: number | null
  lateJoinMinutes: number | null
}

@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}







  // added By Delyassss

  
  async getAccessInfo(examId: string): Promise<ExamAccessInfo | null> {
    return await this.prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        organizationId: true,
        ownerId: true,
        status: true,
        type: true,
        code: true,
        windowStartsAt: true,
        windowEndsAt: true,
        durationMinutes: true,
        lateJoinMinutes: true,
      },
    })
  }
  async findExamforPolicy(examId : string , auth : AuthContext)
  {
     const data  =  await this.prisma.exam.findUnique({
				where : { id : examId},
				select : {
					id : true ,
					title : true,
					integrityPolicy : true ,
					ownerId : true ,
					attempts : {
						where : { studentId : auth.userId}
					},
					invitations : {where : { userId : auth.userId}},
          status : true

				}
			})
      if (!data)
          return null
      return data
  }
}
