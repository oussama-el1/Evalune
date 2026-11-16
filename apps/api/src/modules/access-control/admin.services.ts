import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "./audit.service";
import { UsersService } from "../users/users.service";

 function formatAuditTime(iso: string): string {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })
  return `${date} · ${time}`
}





@Injectable()
export class  AdminService
{
    constructor(private readonly prisma : PrismaService , private auditservice : AuditService , private usersservice : UsersService ){}

    async getUserById(userId : string)
    {
        const user = await this.usersservice.adminGet(userId)
        const audit = await this.auditservice.list({ targetId: userId, page: 1, pageSize: 5 })

        return { ...user ,
            activity: audit.items.map((a) => ({ timestamp: a.createdAt, text: a.action })),
        }
    }

    async postUserRestore()
    {

    }
}
