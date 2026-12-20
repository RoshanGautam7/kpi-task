import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createMailer } from '../../src/lib/mailer.js';
import { authenticate } from '../../src/middleware/authenticate.js';
import { requirePlatformAdmin, requireVerifiedEmail } from '../../src/middleware/authorize.js';
import { testEnv } from '../helpers/testApp.js';

describe('authorisation middleware', () => {
  const run = (middleware, auth) => {
    const next = vi.fn();
    middleware({ auth }, {}, next);
    return next;
  };

  it.each([requireVerifiedEmail, requirePlatformAdmin])('requires a signed-in user', (guard) => {
    expect(() => run(guard, undefined)).toThrow(expect.objectContaining({ status: 401 }));
  });

  it('requires a verified email', () => {
    expect(() => run(requireVerifiedEmail, { emailVerified: false })).toThrow(
      expect.objectContaining({ status: 403, code: 'EMAIL_NOT_VERIFIED' }),
    );
    expect(run(requireVerifiedEmail, { emailVerified: true })).toHaveBeenCalled();
  });

  it('hides platform routes from everyone else', () => {
    expect(() => run(requirePlatformAdmin, { isPlatformAdmin: false })).toThrow(
      expect.objectContaining({ status: 404 }),
    );
    expect(run(requirePlatformAdmin, { isPlatformAdmin: true })).toHaveBeenCalled();
  });

  it.each([undefined, '', 'Basic abc', 'Bearer', 'Bearer a b'])(
    'does not consult the service for the header "%s"',
    async (header) => {
      const service = { identifyAccess: vi.fn() };
      const handler = authenticate(service);
      await expect(handler({ get: () => header }, {}, vi.fn())).rejects.toMatchObject({
        status: 401,
      });
      expect(service.identifyAccess).not.toHaveBeenCalled();
    },
  );
});

describe('development mailbox', () => {
  it('writes the message to a file instead of the logs', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'wf-mail-'));
    const spy = vi.spyOn(console, 'log');
    try {
      await createMailer(testEnv, { directory }).send({ to: 'a@b.test', subject: 's', text: 't' });
      const [file] = await readdir(directory);
      await expect(readFile(path.join(directory, file), 'utf8')).resolves.toContain('To: a@b.test');
      expect(spy).not.toHaveBeenCalled();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
