-- Exports are PDF and CSV only (G13), and platform settings were never used: both are dropped.

-- AlterEnum
BEGIN;
CREATE TYPE "ExportFormat_new" AS ENUM ('pdf', 'csv');
ALTER TABLE "export_jobs" ALTER COLUMN "format" TYPE "ExportFormat_new" USING ("format"::text::"ExportFormat_new");
ALTER TYPE "ExportFormat" RENAME TO "ExportFormat_old";
ALTER TYPE "ExportFormat_new" RENAME TO "ExportFormat";
DROP TYPE "ExportFormat_old";
COMMIT;

-- DropTable
DROP TABLE "platform_settings";

