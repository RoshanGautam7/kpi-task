// Runs on the worker connection, which bypasses Row-Level Security.
export const outboxRepository = {
  /** Claims due email events. Concurrent dispatchers skip each other's rows. */
  claimEmails: (tx, limit) => tx.$queryRaw`
    UPDATE outbox_events SET status = 'PROCESSING', locked_at = now(), attempts = attempts + 1
     WHERE id IN (
       SELECT id FROM outbox_events
        WHERE topic = 'email'
          AND ((status = 'PENDING' AND available_at <= now())
            OR (status = 'PROCESSING' AND locked_at < now() - interval '5 minutes'))
        ORDER BY available_at
        LIMIT ${limit}
          FOR UPDATE SKIP LOCKED)
    RETURNING id, payload, attempts`,
  /** Finished events lose their payload, so no token outlives its delivery. */
  finish: (tx, id, status, lastError = null) =>
    tx.outboxEvent.update({
      where: { id },
      data: { status, lastError, payload: {}, processedAt: new Date() },
    }),
  retryAt: (tx, id, availableAt, lastError) =>
    tx.outboxEvent.update({
      where: { id },
      data: { status: 'PENDING', availableAt, lastError, lockedAt: null },
    }),
};
