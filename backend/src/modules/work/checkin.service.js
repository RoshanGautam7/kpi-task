// Automatic check-ins: when each person had the app open and how long they used
// it. The app signals about once a minute while it is in use; the time between
// signals is added up here, so a browser cannot claim more than really passed.
import { addDays, localDay, toDate, toDay } from '../../lib/dates.js';
import { workRepository as repo } from './work.repository.js';
import { personView } from './work.views.js';

/** A longer silence than this is a break, and is not counted. */
const MAX_GAP_SECONDS = 150;
const PERIOD_DAYS = { today: 1, week: 7, month: 30 };

export function createCheckinService({ db, clock = () => new Date() }) {
  return {
    heartbeat(userId) {
      const now = clock();
      return db.transaction(async (tx) => {
        await repo.recordActivity(tx, {
          userId,
          day: localDay(now),
          now,
          maxGapSeconds: MAX_GAP_SECONDS,
        });
      });
    },

    report({ period = 'week' } = {}) {
      const now = clock();
      const to = localDay(now);
      const from = addDays(to, 1 - PERIOD_DAYS[period]);

      return db.transaction(async (tx) => {
        const people = await repo.listCheckinPeople(tx);
        const rows = await repo.listActivityDays(tx, toDate(from), toDate(to));
        const seen = await repo.lastSeenByUser(tx);
        const lastSeen = new Map(seen.map((row) => [row.userId, row._max.lastSeenAt]));

        return {
          period,
          from,
          to,
          people: people.map((user) => {
            const days = rows
              .filter((row) => row.userId === user.id)
              .map((row) => ({
                day: toDay(row.day),
                firstSeenAt: row.firstSeenAt,
                lastSeenAt: row.lastSeenAt,
                activeSeconds: row.activeSeconds,
              }));
            const last = lastSeen.get(user.id) ?? null;
            return {
              person: personView(user),
              online: Boolean(last) && now - last <= MAX_GAP_SECONDS * 1000,
              lastSeenAt: last,
              lastLoginAt: user.lastLoginAt,
              activeSeconds: days.reduce((sum, row) => sum + row.activeSeconds, 0),
              days,
            };
          }),
        };
      });
    },
  };
}
