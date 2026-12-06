-- Existing Attempts remain unaccepted. No historical acknowledgment is inferred.
ALTER TABLE "attempts" ADD COLUMN "rules_accepted_at" TIMESTAMPTZ(3);

-- A preexisting lobby-ready Attempt has no recorded acknowledgment. Return it to invited;
-- preparation can promote it again once all three persisted gates are satisfied.
UPDATE "attempts"
SET "status" = 'invited', "updated_at" = CURRENT_TIMESTAMP
WHERE "status" = 'ready' AND "started_at" IS NULL;
