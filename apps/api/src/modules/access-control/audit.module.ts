import { Global, Module } from "@nestjs/common";
import { AuditService } from "./audit.service";





@Global()
@Module({
    
  controllers: [],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule
{

}
