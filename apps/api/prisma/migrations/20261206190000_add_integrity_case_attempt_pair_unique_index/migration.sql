-- Allow one case per attempt for each similarity pair.
CREATE UNIQUE INDEX "integrity_cases_attempt_id_similarity_pair_id_key"
ON "integrity_cases" ("attempt_id", "similarity_pair_id");
