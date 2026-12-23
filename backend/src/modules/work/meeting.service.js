// Meetings are recorded, not held, here: someone presses start and end, then ticks
// who was there. Anyone who cannot make a day says so, with a reason.
import { localDay, toDate, toDay } from '../../lib/dates.js';
import { AppError, ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors.js';
import { meetingRepository as repo } from './meeting.repository.js';
import { workRepository } from './work.repository.js';
import { personView } from './work.views.js';

const inProgress = () =>
  new AppError(409, 'MEETING_IN_PROGRESS', 'A meeting is already in progress');
const unknownAttendee = () =>
  new ValidationError([{ field: 'body.attendeeIds', message: 'Choose team members' }]);

const noticeKey = (userId, day) => `${userId} ${day}`;

/** Notices for the days the meetings fell on, found by person and day. */
async function noticesFor(tx, startTimes) {
  const days = [...new Set(startTimes.map(localDay))];
  const notices = await repo.noticesOn(tx, days.map(toDate));
  return new Map(notices.map((n) => [noticeKey(n.userId, toDay(n.day)), n]));
}

function meetingView(meeting, notices) {
  const day = localDay(meeting.startedAt);
  return {
    id: meeting.id,
    day,
    startedAt: meeting.startedAt,
    endedAt: meeting.endedAt,
    notes: meeting.notes,
    startedBy: personView(meeting.startedBy),
    attended: meeting.attendees.filter((a) => a.present).map((a) => personView(a.user)),
    missed: meeting.attendees
      .filter((a) => !a.present)
      .map((a) => {
        const notice = notices.get(noticeKey(a.userId, day));
        return {
          person: personView(a.user),
          reason: notice?.reason ?? null,
          toldAfterwards: Boolean(notice) && notice.updatedAt > meeting.endedAt,
        };
      }),
  };
}

export function createMeetingService({ db, clock = () => new Date() }) {
  const view = async (tx, id) => {
    const meeting = await repo.find(tx, id);
    return meetingView(meeting, await noticesFor(tx, [meeting.startedAt]));
  };

  async function lockExisting(tx, id) {
    await repo.lock(tx, id);
    const meeting = await repo.find(tx, id);
    if (!meeting) throw new NotFoundError('Meeting not found');
    return meeting;
  }

  return {
    overview() {
      const today = localDay(clock());
      return db.transaction(async (tx) => {
        const ongoing = await repo.findOngoing(tx);
        const upcoming = await repo.noticesFrom(tx, toDate(today));
        const rows = await repo.allAttendance(tx);
        const notices = await noticesFor(
          tx,
          rows.map((row) => row.meeting.startedAt),
        );
        const people = await workRepository.listActivePeople(tx);

        return {
          ongoing: ongoing && {
            id: ongoing.id,
            day: localDay(ongoing.startedAt),
            startedAt: ongoing.startedAt,
            startedBy: personView(ongoing.startedBy),
          },
          upcoming: upcoming.map((notice) => ({
            id: notice.id,
            day: toDay(notice.day),
            reason: notice.reason,
            person: personView(notice.user),
          })),
          summary: people.map((user) => {
            const mine = rows.filter((row) => row.userId === user.id);
            const missed = mine.filter((row) => !row.present);
            return {
              person: personView(user),
              attended: mine.length - missed.length,
              missed: missed.length,
              missedWithReason: missed.filter((row) =>
                notices.has(noticeKey(user.id, localDay(row.meeting.startedAt))),
              ).length,
            };
          }),
        };
      });
    },

    history({ page, pageSize }) {
      return db.transaction(async (tx) => {
        const meetings = await repo.listEnded(tx, {
          skip: (page - 1) * pageSize,
          take: pageSize,
        });
        const notices = await noticesFor(
          tx,
          meetings.map((meeting) => meeting.startedAt),
        );
        const total = await repo.countEnded(tx);
        return { items: meetings.map((m) => meetingView(m, notices)), page, pageSize, total };
      });
    },

    async start(userId) {
      try {
        return await db.transaction(async (tx) => {
          if (await repo.findOngoing(tx)) throw inProgress();
          const { id } = await repo.create(tx, { startedById: userId, startedAt: clock() });
          return view(tx, id);
        });
      } catch (error) {
        // Two people pressing start at once: the unique index keeps one.
        if (error.code === 'P2002') throw inProgress();
        throw error;
      }
    },

    /** Ends the meeting and records, for everyone on the team then, whether they came. */
    end(userId, id, { attendeeIds, notes }) {
      return db.transaction(async (tx) => {
        const meeting = await lockExisting(tx, id);
        if (meeting.endedAt) {
          throw new AppError(409, 'MEETING_ENDED', 'This meeting has already ended');
        }
        const team = (await workRepository.listActivePeople(tx)).map((user) => user.id);
        if (!attendeeIds.every((attendee) => team.includes(attendee))) throw unknownAttendee();
        await repo.addAttendance(
          tx,
          team.map((member) => ({
            meetingId: id,
            userId: member,
            present: attendeeIds.includes(member),
          })),
        );
        await repo.update(tx, id, { endedAt: clock(), notes });
        return view(tx, id);
      });
    },

    /** Corrects a finished meeting. */
    update(userId, id, { attendeeIds, notes }) {
      return db.transaction(async (tx) => {
        const meeting = await lockExisting(tx, id);
        if (!meeting.endedAt) {
          throw new AppError(409, 'MEETING_IN_PROGRESS', 'End the meeting first');
        }
        const roster = meeting.attendees.map((a) => a.userId);
        if (!attendeeIds.every((attendee) => roster.includes(attendee))) throw unknownAttendee();
        await repo.setPresent(tx, id, attendeeIds);
        await repo.update(tx, id, { notes });
        return view(tx, id);
      });
    },

    /** For meetings started by mistake or while trying things out. */
    remove(userId, id, meta) {
      return db.transaction(async (tx) => {
        const meeting = await lockExisting(tx, id);
        await workRepository.audit(tx, {
          actorId: userId,
          action: 'meeting.deleted',
          targetType: 'meeting',
          targetId: id,
          metadata: { startedAt: meeting.startedAt },
          meta,
        });
        await repo.remove(tx, id);
      });
    },

    /** One notice per person per day; saying it again replaces the reason. */
    saveAbsence(userId, { day, reason }) {
      return db.transaction(async (tx) => {
        await repo.saveNotice(tx, { userId, day: toDate(day), reason, now: clock() });
      });
    },

    removeAbsence(userId, id) {
      return db.transaction(async (tx) => {
        const notice = await repo.findNotice(tx, id);
        if (!notice) throw new NotFoundError('Notice not found');
        if (notice.userId !== userId) {
          throw new ForbiddenError('You can only remove your own notice', 'NOT_YOUR_NOTICE');
        }
        if (toDay(notice.day) < localDay(clock())) {
          throw new AppError(409, 'PAST_NOTICE', 'Past notices stay on the record');
        }
        await repo.removeNotice(tx, id);
      });
    },
  };
}
