import { HttpStatus, Injectable } from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AppError } from "../../common/errors/app-error";
import { UsersService } from "../users/users.service";
import { AuthContext } from "../access-control/auth-context";
import { UpdateIntegrityPolicyRequestDto } from "./dto/update-integrity-policy.dto";
import { AuditService } from "../access-control/audit.service";
import { ExamsService } from "../exams/exams.service";
import type { IntegrityPolicyResponse } from "@evalune/contracts";





@Injectable()
export class IntegrityService
{
	constructor (private readonly prisma : PrismaService , private readonly examsService : ExamsService , private readonly auditService : AuditService ) {}
	async getPolicy(examId : string , auth : AuthContext) : Promise<IntegrityPolicyResponse>
	{
		   const exam  =  await this.examsService.findExamforPolicy(examId, auth)

			if (!exam)
				throw new AppError(HttpStatus.NOT_FOUND , "NOT_FOUND"  , 'Ressources not found' );

			if (auth.role === 'teacher' && exam.ownerId !== auth.userId)
				throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', "You cannot view another teacher's exam policy.");

			const notStudent = exam.attempts.length === 0 && exam.invitations.length === 0

			if (auth.role === 'student' && notStudent )
				throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN'  , 'Unauthorized Action');

			if (!exam.integrityPolicy)
				return {
						examId : examId ,
						securityLevel : 'standard',
						violationRule : 'warn_only',
						violationThreshold : null
					}
			return {
				id :  exam?.integrityPolicy?.id ,
				examId : exam?.id ,
				securityLevel : exam.integrityPolicy?.securityLevel ,
				violationRule  : exam.integrityPolicy?.violationRule ,
				violationThreshold : exam.integrityPolicy?.violationThreshold,
				createdAt  : exam.integrityPolicy?.createdAt.toISOString(),
				updatedAt : exam.integrityPolicy?.updatedAt.toISOString()

			}
		}

		async updatePolicy(examId : string , dto : UpdateIntegrityPolicyRequestDto , auth : AuthContext) : Promise<IntegrityPolicyResponse>
		{
			if (auth.role !== 'admin' && auth.role !== 'teacher')
				throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN'  , 'Unauthorized Action');

			const exam  =  await this.examsService.findExamforPolicy(examId, auth)
			if (!exam) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found');

			if (auth.role === 'teacher' && exam?.ownerId !== auth.userId)
				throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN'  , 'Unauthorized Action');
			if (exam?.status !== 'draft')
				throw new AppError(HttpStatus.CONFLICT , 'CONFLICT'  , 'Exam is already set');

			const threshold = (dto.violationRule === 'warn_only') ? null : (dto.violationThreshold ?? 3)
			const policy = await this.prisma.integrityPolicy.upsert({
			where: { examId },       // 1. Where to look (must be a @unique field!)
			create: {                // 2. What to insert if it's NOT there yet
				examId,
				securityLevel: dto.securityLevel,
				violationRule: dto.violationRule,
				violationThreshold: threshold,
			},
			update: {                // 3. What to change if it IS already there
				securityLevel: dto.securityLevel,
				violationRule: dto.violationRule,
				violationThreshold: threshold,
			},
			})

			await this.auditService.record(null, {
				actorId: auth.userId,
				action: 'exam.integrity_policy_updated',
				targetType: 'exam',
				targetId: examId,
				details: {
					securityLevel: policy.securityLevel,
					violationRule: policy.violationRule,
					violationThreshold: policy.violationThreshold,
			},
			});

			return {
				id :  policy.id ,
				examId : examId ,
				securityLevel : policy?.securityLevel ,
				violationRule  : policy?.violationRule ,
				violationThreshold : policy?.violationThreshold,
				createdAt  : policy?.createdAt.toISOString(),
				updatedAt : policy?.updatedAt.toISOString()

			}
		}
}
