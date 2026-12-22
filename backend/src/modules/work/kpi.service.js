// Whether project tasks were finished by their due date, per person. Personal
// tasks are private, so they are left out and everyone sees the same figures.
import { addDays, toDate, toDay } from '../../lib/dates.js';
import { workRepository as repo } from './work.repository.js';
import { personView } from './work.views.js';

const DAY_MS = 86_400_000;

/** The first and last due date a period covers; nothing for all time. */
function rangeOf(period, today) {
  if (period === 'all') return null;
  if (period === 'last_90_days') return { from: addDays(today, -89), to: today };

  const first = toDate(`${today.slice(0, 7)}-01`);
  if (period === 'last_month') first.setUTCMonth(first.getUTCMonth() - 1);
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { from: toDay(first), to: addDays(toDay(next), -1) };
}

const emptyTally = () => ({ onTime: 0, late: 0, overdue: 0, pending: 0, noDueDate: 0 });

/** On time out of everything that should have been finished by now. */
const withRate = (tally) => {
  const judged = tally.onTime + tally.late + tally.overdue;
  return { ...tally, rate: judged ? Math.round((tally.onTime / judged) * 100) : null };
};

export function createKpiService({ db, clock = () => new Date() }) {
  return {
    report({ period = 'month', zone = 'UTC', today } = {}) {
      // The day a task was finished depends on where the team is.
      const format = new Intl.DateTimeFormat('en-CA', { timeZone: zone, dateStyle: 'short' });
      const localDay = (instant) => format.format(instant);
      const day = today ?? localDay(clock());
      const range = rangeOf(period, day);
      const within = (value) => !range || (value >= range.from && value <= range.to);

      return db.transaction(async (tx) => {
        const tasks = await repo.listTasks(tx, {
          where: {
            projectId: { not: null },
            status: { not: 'CANCELLED' },
            AND: [
              // Finished work counts even once archived; unfinished work only while live.
              {
                OR: [{ status: 'COMPLETED' }, { archivedAt: null, project: { archivedAt: null } }],
              },
              range
                ? {
                    OR: [
                      { dueDate: { gte: toDate(range.from), lte: toDate(range.to) } },
                      { dueDate: null, status: 'COMPLETED' },
                    ],
                  }
                : {},
            ],
          },
          orderBy: [{ dueDate: 'asc' }, { number: 'asc' }],
        });

        const team = emptyTally();
        const people = new Map(
          (await repo.listActivePeople(tx)).map((user) => [
            user.id,
            { person: personView(user), ...emptyTally(), missed: [] },
          ]),
        );

        for (const task of tasks) {
          const dueDate = toDay(task.dueDate);
          const completedOn =
            task.status === 'COMPLETED' && task.completedAt ? localDay(task.completedAt) : null;

          let outcome;
          if (!dueDate) {
            // Nothing to be late for. Listed by when it was finished.
            if (!completedOn || !within(completedOn)) continue;
            outcome = 'noDueDate';
          } else if (task.status === 'COMPLETED') {
            outcome = completedOn && completedOn > dueDate ? 'late' : 'onTime';
          } else {
            outcome = dueDate < day ? 'overdue' : 'pending';
          }

          team[outcome] += 1;
          for (const { user } of task.assignees) {
            // Someone who has since left still appears for the work they had.
            if (!people.has(user.id)) {
              people.set(user.id, { person: personView(user), ...emptyTally(), missed: [] });
            }
            const entry = people.get(user.id);
            entry[outcome] += 1;
            if (outcome === 'late' || outcome === 'overdue') {
              entry.missed.push({
                id: task.id,
                number: task.number,
                title: task.title,
                projectName: task.project.name,
                dueDate,
                completedOn,
                daysLate: (toDate(completedOn ?? day) - task.dueDate) / DAY_MS,
              });
            }
          }
        }

        return {
          period,
          from: range?.from ?? null,
          to: range?.to ?? null,
          team: withRate(team),
          people: [...people.values()].map(withRate),
        };
      });
    },
  };
}
