-- No AI reading of imported files (decision IM5): server import jobs and their preview rows are dropped.

-- DropForeignKey
ALTER TABLE "import_jobs" DROP CONSTRAINT "import_jobs_exam_id_fkey";

-- DropForeignKey
ALTER TABLE "import_jobs" DROP CONSTRAINT "import_jobs_file_id_fkey";

-- DropForeignKey
ALTER TABLE "import_jobs" DROP CONSTRAINT "import_jobs_created_by_id_fkey";

-- DropForeignKey
ALTER TABLE "import_rows" DROP CONSTRAINT "import_rows_import_job_id_fkey";

-- DropTable
DROP TABLE "import_jobs";

-- DropTable
DROP TABLE "import_rows";

-- DropEnum
DROP TYPE "ImportFormat";

-- DropEnum
DROP TYPE "ImportStatus";

-- DropEnum
DROP TYPE "ImportParser";

-- DropEnum
DROP TYPE "ImportRowStatus";

