/** Builds a query string, leaving out empty values. */
export function query(params) {
  if (!params) return '';
  const search = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
  ).toString();
  return search ? `?${search}` : '';
}
