import { renderEmail } from '../modules/auth/auth.emails.js';
import { outboxRepository as repo } from './outbox.repository.js';

export const MAX_ATTEMPTS = 5;
const BATCH = 10;
const BACKOFF_MS = 30_000;

/**
 * Sends queued email. Delivery is at least once: a crash between sending and
 * marking can repeat a message.
 */
export function createOutboxDispatcher({ db, mailer, tokens, env, logger }) {
  let timer;
  let running = null;

  async function deliver(event) {
    try {
      await mailer.send(renderEmail(env, tokens.open(event.payload.sealed)));
      await db.transaction((tx) => repo.finish(tx, event.id, 'DONE'));
    } catch (error) {
      // Error text can contain addresses, so only its code is kept and logged.
      const reason = String(error.code ?? error.name).slice(0, 100);
      logger.error({ eventId: event.id, reason }, 'Email delivery failed');
      await db.transaction((tx) =>
        event.attempts >= MAX_ATTEMPTS
          ? repo.finish(tx, event.id, 'DEAD', reason)
          : repo.retryAt(
              tx,
              event.id,
              new Date(Date.now() + BACKOFF_MS * 2 ** (event.attempts - 1)),
              reason,
            ),
      );
    }
  }

  async function runOnce() {
    const events = await db.transaction((tx) => repo.claimEmails(tx, BATCH));
    for (const event of events) await deliver(event);
    return events.length;
  }

  function tick() {
    running ??= runOnce()
      .catch((error) => logger.error({ err: error }, 'Outbox dispatch failed'))
      .finally(() => {
        running = null;
      });
  }

  return {
    runOnce,
    start(intervalMs = 3000) {
      timer = setInterval(tick, intervalMs);
    },
    async stop() {
      clearInterval(timer);
      await running;
    },
  };
}
