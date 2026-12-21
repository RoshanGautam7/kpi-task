// Email links carry their one-time token in the URL fragment (e.g. #token=abc),
// so it never reaches the server in a request line or a log.
export function tokenFromHash(hash = window.location.hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return params.get('token') ?? '';
}
