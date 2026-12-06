// Owner: Member 1
import { Module } from '@nestjs/common'
import { FileInspector } from './file-inspector.service'
import { FileLinks } from './file-links.service'
import { FileStorage } from './file-storage.service'
import { FilesController } from './files.controller'
import { FilesService } from './files.service'

@Module({
  controllers: [FilesController],
  providers: [FileStorage, FileInspector, FileLinks, FilesService],
  exports: [FilesService],
})
export class FilesModule {}
