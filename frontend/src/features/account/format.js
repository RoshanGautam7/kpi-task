export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** A friendly label from a user-agent string; falls back gracefully. */
export function deviceLabel(userAgent) {
  if (!userAgent) return 'Unknown device';
  const browser = /Edg/.test(userAgent)
    ? 'Edge'
    : /OPR|Opera/.test(userAgent)
      ? 'Opera'
      : /Chrome/.test(userAgent)
        ? 'Chrome'
        : /Firefox/.test(userAgent)
          ? 'Firefox'
          : /Safari/.test(userAgent)
            ? 'Safari'
            : 'Browser';
  const os = /Windows/.test(userAgent)
    ? 'Windows'
    : /Mac OS X|Macintosh/.test(userAgent)
      ? 'macOS'
      : /Android/.test(userAgent)
        ? 'Android'
        : /iPhone|iPad|iOS/.test(userAgent)
          ? 'iOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : '';
  return os ? `${browser} · ${os}` : browser;
}
