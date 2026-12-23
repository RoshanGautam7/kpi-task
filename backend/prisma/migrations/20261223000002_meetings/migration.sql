-- CreateTable
CREATE TABLE "meetings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "ended_at" TIMESTAMPTZ(3),
    "notes" TEXT NOT NULL DEFAULT '',
    "started_by_id" UUID NOT NULL,

    CONSTRAINT "meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_attendees" (
    "meeting_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "present" BOOLEAN NOT NULL,

    CONSTRAINT "meeting_attendees_pkey" PRIMARY KEY ("meeting_id","user_id")
);

-- CreateTable
CREATE TABLE "absence_notices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "reason" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "absence_notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meetings_started_at_idx" ON "meetings"("started_at");

-- CreateIndex
CREATE INDEX "meeting_attendees_user_id_idx" ON "meeting_attendees"("user_id");

-- CreateIndex
CREATE INDEX "absence_notices_day_idx" ON "absence_notices"("day");

-- CreateIndex
CREATE UNIQUE INDEX "absence_notices_user_id_day_key" ON "absence_notices"("user_id", "day");

-- AddForeignKey
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_started_by_id_fkey" FOREIGN KEY ("started_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_attendees" ADD CONSTRAINT "meeting_attendees_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_attendees" ADD CONSTRAINT "meeting_attendees_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "absence_notices" ADD CONSTRAINT "absence_notices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Only one meeting can be in progress.
CREATE UNIQUE INDEX uq_meetings_in_progress ON meetings ((ended_at IS NULL)) WHERE ended_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON meetings, absence_notices TO wf_app;
-- Attendance rows go only with their meeting.
GRANT SELECT, INSERT, UPDATE ON meeting_attendees TO wf_app;

ALTER TABLE absence_notices ADD CONSTRAINT ck_absence_reason CHECK (char_length(btrim(reason)) BETWEEN 1 AND 200);
ALTER TABLE meetings ADD CONSTRAINT ck_meeting_times CHECK (ended_at IS NULL OR ended_at >= started_at);
