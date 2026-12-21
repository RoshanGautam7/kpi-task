// Tokens travel in the URL fragment, which browsers never send to a server.
const templates = {
  verifyEmail: ({ app, url, token }) => ({
    subject: `Verify your email for ${app}`,
    text: `Confirm your email address within 24 hours:\n${url}/verify-email#token=${token}\n\nIf you did not create an account, ignore this message.`,
  }),
  accountExists: ({ app, url }) => ({
    subject: `You already have a ${app} account`,
    text: `Someone tried to register with this address. If it was you, sign in at ${url}/login or reset your password at ${url}/forgot-password.\nIf it was not you, no action is needed.`,
  }),
  invite: ({ app, url, token }) => ({
    subject: `You're invited to join ${app}`,
    text: `You've been invited to join your team on ${app}. Set up your account within 7 days:\n${url}/accept-invite#token=${token}\n\nIf you were not expecting this, you can ignore this message.`,
  }),
  resetPassword: ({ app, url, token }) => ({
    subject: `Reset your ${app} password`,
    text: `Choose a new password within 30 minutes:\n${url}/reset-password#token=${token}\n\nIf you did not ask for this, ignore this message.`,
  }),
  passwordChanged: ({ app }) => ({
    subject: `Your ${app} password was changed`,
    text: 'Your password was changed and your other sessions were signed out. If this was not you, reset your password now.',
  }),
  sessionReuse: ({ app, url }) => ({
    subject: `Security notice from ${app}`,
    text: `An old sign-in token was used again, so that session was ended. If you do not recognise this, reset your password at ${url}/forgot-password.`,
  }),
};

export function renderEmail(env, { to, template, token }) {
  const render = templates[template];
  if (!render) throw new Error(`Unknown email template: ${template}`);
  return { to, ...render({ app: env.APP_NAME, url: env.FRONTEND_URL, token }) };
}
