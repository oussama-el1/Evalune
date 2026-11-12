// Owner: Member 1
import { Module } from '@nestjs/common'
import { FileStorage } from './file-storage.service'

@Module({
  controllers: [],
  providers: [FileStorage],
  exports: [],
})
export class FilesModule {}
