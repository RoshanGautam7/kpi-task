import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';

const LOCAL_MAILBOX = path.resolve(import.meta.dirname, '../../.mail');

/**
 * `smtp` sends real mail. `file` (development only, refused in production) writes
 * each message to backend/.mail, so links never reach the logs.
 */
export function createMailer(env, { directory = LOCAL_MAILBOX } = {}) {
  if (env.MAIL_TRANSPORT === 'smtp') {
    const transport = nodemailer.createTransport(env.SMTP_URL, { from: env.MAIL_FROM });
    return { send: (message) => transport.sendMail(message) };
  }
  return {
    async send(message) {
      await mkdir(directory, { recursive: true });
      const file = path.join(directory, `${Date.now()}-${randomUUID()}.txt`);
      const text = `To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`;
      await writeFile(file, text, { mode: 0o600 });
    },
  };
}
