// The team works in Nepal (+05:45), so every time and "today" is shown in Nepal
// time, whatever the device is set to. Calendar dates are 'YYYY-MM-DD' strings.
export const TIME_ZONE = 'Asia/Kathmandu';

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const today = (now = new Date()) => dayFormat.format(now);

export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: TIME_ZONE,
  });
}

export const formatTime = (value) =>
  new Date(value).toLocaleTimeString(undefined, { timeStyle: 'short', timeZone: TIME_ZONE });

export function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export function formatDay(day) {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(year !== Number(today().slice(0, 4)) && { year: 'numeric' }),
  });
}
