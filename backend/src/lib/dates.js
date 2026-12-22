// Calendar dates travel as 'YYYY-MM-DD' and are stored as PostgreSQL `date`, so
// they never shift with a timezone.
export const toDate = (day) => (day ? new Date(`${day}T00:00:00.000Z`) : null);
export const toDay = (date) => (date ? date.toISOString().slice(0, 10) : null);

export function addDays(day, count) {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + count);
  return toDay(date);
}
