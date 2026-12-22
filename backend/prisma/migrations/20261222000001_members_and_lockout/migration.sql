-- Members are added directly (no invitations or email), sign in with a username
-- or email, and are locked after repeated wrong passwords.

ALTER TABLE "users"
  ADD COLUMN "username" VARCHAR(30),
  ADD COLUMN "failed_login_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "locked_at" TIMESTAMPTZ(3);

-- Existing accounts get a username from their email address.
WITH named AS (
  SELECT id, rpad(left(regexp_replace(split_part(email, '@', 1), '[^a-z0-9._-]', '', 'g'), 24), 3, '0') AS base
  FROM "users"
), numbered AS (
  SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY id) AS n FROM named
)
UPDATE "users" u
SET "username" = CASE WHEN numbered.n = 1 THEN numbered.base ELSE numbered.base || '-' || numbered.n END
FROM numbered
WHERE u.id = numbered.id;

ALTER TABLE "users" ALTER COLUMN "username" SET NOT NULL;
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
-- No "@" is allowed, so a username can never be mistaken for an email address.
ALTER TABLE "users" ADD CONSTRAINT ck_username CHECK (username ~ '^[a-z0-9._-]{3,30}$');

ALTER TABLE "users" DROP COLUMN "email_verified_at";

DROP TABLE "invitations";
DROP TABLE "email_verification_tokens";
DROP TABLE "password_reset_tokens";

ALTER TABLE "login_events" DROP CONSTRAINT ck_login_outcome;
ALTER TABLE "login_events" ADD CONSTRAINT ck_login_outcome
  CHECK (outcome IN ('SUCCESS', 'BAD_CREDENTIALS', 'DEACTIVATED', 'RATE_LIMITED', 'LOCKED'));
