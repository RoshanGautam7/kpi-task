// SMTP delivery against a minimal local server. No mail leaves the machine.
import { createServer } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createMailer } from '../../src/lib/mailer.js';
import { testEnv } from '../helpers/testApp.js';

let server;
afterEach(() => new Promise((resolve) => server.close(resolve)));

async function fakeSmtp() {
  const received = [];
  server = createServer((socket) => {
    let inData = false;
    let buffer = '';
    socket.write('220 test ready\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk;
      let at;
      while ((at = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 2);
        received.push(line);
        if (inData) {
          if (line !== '.') continue;
          inData = false;
          socket.write('250 queued\r\n');
        } else if (line === 'DATA') {
          inData = true;
          socket.write('354 go ahead\r\n');
        } else if (line === 'QUIT') {
          socket.end('221 bye\r\n');
        } else {
          socket.write('250 ok\r\n');
        }
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { port: server.address().port, received };
}

describe('SMTP mailer', () => {
  it('delivers the message from the configured sender', async () => {
    const { port, received } = await fakeSmtp();
    const mailer = createMailer({
      ...testEnv,
      MAIL_TRANSPORT: 'smtp',
      SMTP_URL: `smtp://127.0.0.1:${port}`,
      MAIL_FROM: 'no-reply@app.test',
    });
    await mailer.send({ to: 'person@app.test', subject: 'Hello', text: 'Body text' });

    expect(received).toContain('MAIL FROM:<no-reply@app.test>');
    expect(received).toContain('RCPT TO:<person@app.test>');
    expect(received).toContain('Subject: Hello');
    expect(received).toContain('Body text');
  });
});
