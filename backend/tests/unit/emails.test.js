import { describe, expect, it } from 'vitest';
import { renderEmail } from '../../src/modules/auth/auth.emails.js';
import { testEnv } from '../helpers/testApp.js';

describe('email rendering', () => {
  it('builds a verification email with the token in the URL fragment', () => {
    const mail = renderEmail(testEnv, {
      to: 'a@b.test',
      template: 'verifyEmail',
      token: 'tok_123',
    });
    expect(mail.to).toBe('a@b.test');
    expect(mail.subject).toContain(testEnv.APP_NAME);
    expect(mail.text).toContain(`${testEnv.FRONTEND_URL}/verify-email#token=tok_123`);
  });

  it('builds a reset email pointing at the reset page', () => {
    const mail = renderEmail(testEnv, {
      to: 'a@b.test',
      template: 'resetPassword',
      token: 'tok_456',
    });
    expect(mail.text).toContain(`${testEnv.FRONTEND_URL}/reset-password#token=tok_456`);
  });

  it('renders token-free notices', () => {
    const mail = renderEmail(testEnv, { to: 'a@b.test', template: 'passwordChanged' });
    expect(mail.subject).toContain('password was changed');
    expect(mail.text).not.toContain('token');
  });

  it('throws on an unknown template', () => {
    expect(() => renderEmail(testEnv, { to: 'a@b.test', template: 'nope' })).toThrow(
      /Unknown email template/,
    );
  });
});
