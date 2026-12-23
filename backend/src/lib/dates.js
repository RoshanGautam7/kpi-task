// Calendar dates travel as 'YYYY-MM-DD' and are stored as PostgreSQL `date`, so
// they never shift with a timezone.
// The team works in Nepal (+05:45). Instants are stored in UTC; which day one
// falls on is always decided here, never by the server's own timezone.
export const TIME_ZONE = 'Asia/Kathmandu';
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export const localDay = (instant) => dayFormat.format(instant);

export const toDate = (day) => (day ? new Date(`${day}T00:00:00.000Z`) : null);
export const toDay = (date) => (date ? date.toISOString().slice(0, 10) : null);

export function addDays(day, count) {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + count);
  return toDay(date);
}
