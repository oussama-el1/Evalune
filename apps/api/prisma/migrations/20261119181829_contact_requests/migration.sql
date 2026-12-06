-- contacts need the other person's consent (request, then accept or decline).
-- A request is one `pending` row; an accepted contact is two `accepted` rows, one per direction.

-- CreateEnum
CREATE TYPE "ContactStatus" AS ENUM ('pending', 'accepted');

-- DropIndex
DROP INDEX "contacts_contact_id_idx";

-- AlterTable: existing rows keep their creation time as their last change.
ALTER TABLE "contacts" ADD COLUMN     "status" "ContactStatus" NOT NULL DEFAULT 'pending',
ADD COLUMN     "updated_at" TIMESTAMPTZ(3);
UPDATE "contacts" SET "updated_at" = "created_at";
ALTER TABLE "contacts" ALTER COLUMN "updated_at" SET NOT NULL;

-- Existing one-way rows: a pair that goes both ways becomes an accepted contact;
-- a single row stays a pending request that the other person can accept.
UPDATE "contacts" AS c
SET "status" = 'accepted'
WHERE EXISTS (
  SELECT 1 FROM "contacts" AS r
  WHERE r."user_id" = c."contact_id" AND r."contact_id" = c."user_id"
);

-- CreateIndex
CREATE INDEX "contacts_contact_id_status_idx" ON "contacts"("contact_id", "status");
