// Owner: Member 1
import { Module } from '@nestjs/common'
import { OrganizationsService } from './organizations.service'

@Module({
  controllers: [],
  providers: [OrganizationsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
