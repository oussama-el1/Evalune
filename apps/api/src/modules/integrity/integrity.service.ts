import { HttpStatus, Injectable } from "@nestjs/common";
import { Session } from "inspector";
import { SessionUser } from "../auth/session/session.types";
import { IntegrityPolicyResponse } from "@evalune/contracts";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AppError } from "../../common/errors/app-error";
import { UsersService } from "../users/users.service";





@Injectable()
class IntegrityService
{
    constructor (private readonly prisma : PrismaService , private readonly userService : UsersService ) {}
    async getPolicy(examId : string , user : SessionUser) : Promise<IntegrityPolicyResponse>
    {
        try
        {
            const actor = await this.userService.getCurrentUser(user.userId)
           const data  =  await this.prisma.exam.findUnique({
                where : { id : examId},
                select : {
                    id : true ,
                    title : true,
                    integrityPolicy : true ,
                    ownerId : true ,
                    attempts : {
                        where : { studentId : user.userId}
                    },
                    invitations : {where : { userId : user.userId}},

                }
            })

            if (!data)
                throw new AppError(HttpStatus.NOT_FOUND , "NOT_FOUND"  , 'Ressources not found' );

            const studentAccess = data.attempts.length === 0 && data.invitations.length === 0
            if (data.ownerId !== user.userId  && actor?.role !== 'admin' && studentAccess )
                throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN'  , 'Unauthorized Action');

            if (!data.integrityPolicy)
                return {
                        examId : examId ,
                        securityLevel : 'standard',
                        violationRule : 'warn_only',
                        violationThreshold : null
                    }
            return {
                id :  data?.integrityPolicy?.id ,
                examId : data?.id ,
                securityLevel : data.integrityPolicy?.securityLevel ,
                violationRule  : data.integrityPolicy?.violationRule ,
                violationThreshold : data.integrityPolicy?.violationThreshold,
                createdAt  : data.integrityPolicy?.createdAt.toISOString(),
                updatedAt : data.integrityPolicy?.updatedAt.toISOString()

            }
        }
        catch (error)
        {
              if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025')
                    throw new AppError(HttpStatus.NOT_FOUND , "NOT_FOUND"  , 'Exam Policy not found' );
            throw error;
        }
    }
}

export default IntegrityService;
