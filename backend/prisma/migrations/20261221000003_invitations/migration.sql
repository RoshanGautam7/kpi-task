-- Team invitations: any active member may invite; the invitee accepts to create
-- their account. Hashed, expiring, single-use tokens.

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(254) NOT NULL,
    "token_hash" TEXT NOT NULL,
    "invited_by_user_id" UUID,
    "accepted_user_id" UUID,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "invitations_token_hash_idx" ON "invitations"("token_hash");

-- CreateIndex
CREATE INDEX "invitations_email_idx" ON "invitations"("email");

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_user_id_fkey" FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_accepted_user_id_fkey" FOREIGN KEY ("accepted_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Least-privilege grant for the application role (tables are owned by wf_migrator).
GRANT SELECT, INSERT, UPDATE, DELETE ON "invitations" TO wf_app;

-- Integrity: lowercased email; at most one pending invitation per address.
ALTER TABLE "invitations" ADD CONSTRAINT ck_invite_email CHECK (email = lower(email));
ALTER TABLE "invitations" ADD CONSTRAINT ck_invite_not_both CHECK (NOT (accepted_at IS NOT NULL AND revoked_at IS NOT NULL));
CREATE UNIQUE INDEX uq_pending_invite ON "invitations" (email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
