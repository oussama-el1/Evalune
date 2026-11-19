// Owner: Member 1
import { Module } from '@nestjs/common'
import { OrganizationsService } from './organizations.service'
import { AdminOrganizationsService } from './organizations-admin.service'

@Module({
  controllers: [],
  providers: [AdminOrganizationsService, OrganizationsService],
  exports: [AdminOrganizationsService, OrganizationsService],
})
export class OrganizationsModule {}
