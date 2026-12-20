import { AsyncLocalStorage } from 'node:async_hooks';
import { z } from 'zod';

const context = z
  .strictObject({ userId: z.guid().optional(), workspaceId: z.guid().optional() })
  .refine((value) => value.userId || value.workspaceId, 'A user or workspace is required');

const active = new AsyncLocalStorage();

/**
 * Names the user inside a running transaction, once the server has established who
 * it is (for example after checking a password). Values never come from a request.
 */
export async function identify(tx, userId) {
  await tx.$executeRaw`SELECT set_config('app.user_id', ${z.guid().parse(userId)}, true)`;
}

/**
 * Returns `withContext({ userId, workspaceId }, work)`: runs `work(tx)` in one
 * transaction with the settings the Row-Level Security policies read. Values must
 * come from the verified session and membership, never from request input.
 * Make no network calls inside `work`.
 */
export function createContextRunner(client) {
  return async function withContext(values, work) {
    if (active.getStore()) throw new Error('Database contexts cannot be nested');
    const { userId = '', workspaceId = '' } = context.parse(values);

    return active.run(true, () =>
      client.$transaction(async (tx) => {
        // `true` limits both settings to this transaction, so pooled connections stay clean.
        await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true),
                                    set_config('app.workspace_id', ${workspaceId}, true)`;
        return work(tx);
      }),
    );
  };
}
