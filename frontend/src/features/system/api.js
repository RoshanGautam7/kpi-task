import { z } from 'zod';
import { apiRequest } from '@/api/client';

const liveness = z.object({ status: z.literal('ok'), app: z.string() });
const readiness = z.object({
  status: z.literal('ready'),
  checks: z.object({ database: z.literal('up') }),
});

export const getLiveness = ({ signal }) => apiRequest('/healthz', { signal, schema: liveness });
export const getReadiness = ({ signal }) => apiRequest('/readyz', { signal, schema: readiness });
