import { z } from 'zod';

// Frequent choices that satisfy the length rule.
const COMMON = new Set(
  `1234567890 12345678910 123456789a 0987654321 1111111111 0000000000 qwertyuiop
   qwerty12345 qwerty123456 password12 password123 password1234 password12345 passwordpassword
   iloveyou123 adminadmin administrator welcome123 welcome1234 letmein1234 abcdefghij
   1q2w3e4r5t 1qaz2wsx3edc sunshine123 football123 monkey12345 changeme123 trustno1234`
    .split(/\s+/)
    .map((value) => value.toLowerCase()),
);

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

const newPassword = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128, 'Use at most 128 characters')
  .refine((value) => !COMMON.has(value.toLowerCase()), 'This password is too common');

const fullName = z
  .string()
  .transform((value) => value.normalize('NFC').trim())
  .pipe(
    z
      .string()
      .min(1)
      .max(200)
      .regex(/^[^\p{Cc}]+$/u, 'Must not contain control characters'),
  );

const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,30}$/, 'Use 3 to 30 letters, numbers, dots, dashes or underscores');

const memberParams = z.strictObject({ id: z.guid() });

const page = z.strictObject({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const schemas = {
  changePassword: {
    body: z
      .strictObject({ currentPassword: z.string().min(1).max(128), newPassword })
      .refine((value) => value.currentPassword !== value.newPassword, {
        path: ['newPassword'],
        message: 'Choose a different password',
      }),
  },
  list: { query: page },
  sessionId: { params: z.strictObject({ sessionId: z.guid() }), body: z.strictObject({}) },
  // No password policy here: it would reveal the rules of existing accounts.
  login: {
    body: z.strictObject({
      identifier: z.string().trim().toLowerCase().min(1).max(254),
      password: z.string().min(1).max(128),
    }),
  },
  addMember: { body: z.strictObject({ fullName, username, email, password: newPassword }) },
  memberId: { params: memberParams, body: z.strictObject({}) },
  memberPassword: { params: memberParams, body: z.strictObject({ password: newPassword }) },
  empty: { body: z.strictObject({}) },
};
