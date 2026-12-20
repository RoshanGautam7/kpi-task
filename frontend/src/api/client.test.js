import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiRequest } from './client';

const respond = (body, status = 200) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));
const json = (value, status) => respond(JSON.stringify(value), status);

describe('apiRequest', () => {
  it('returns validated data', async () => {
    json({ success: true, message: 'ok', data: { id: 1 } });
    await expect(apiRequest('/x', { schema: z.object({ id: z.number() }) })).resolves.toEqual({
      id: 1,
    });
  });

  it('turns an error envelope into ApiError', async () => {
    json({ success: false, message: 'Nope', code: 'NOT_FOUND', requestId: 'r1' }, 404);
    await expect(apiRequest('/x')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      requestId: 'r1',
    });
  });

  it('rejects a non-JSON response', async () => {
    respond('<html>Bad gateway</html>', 502);
    await expect(apiRequest('/x')).rejects.toMatchObject({ status: 502, code: 'BAD_RESPONSE' });
  });

  it('rejects data of the wrong shape', async () => {
    json({ success: true, message: 'ok', data: { id: 'one' } });
    await expect(apiRequest('/x', { schema: z.object({ id: z.number() }) })).rejects.toMatchObject({
      code: 'BAD_RESPONSE',
    });
  });

  it('reports a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(apiRequest('/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
