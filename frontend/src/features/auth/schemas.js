// Mirrors the API rules for quick feedback. The API remains the authority.
import { z } from 'zod';

const email = z.string().trim().pipe(z.email('Enter a valid email address'));
const newPassword = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128, 'Use at most 128 characters');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(128),
});
export const registerSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter your name').max(200),
  email,
  password: newPassword,
});
export const emailSchema = z.object({ email });
export const resetSchema = z.object({ password: newPassword });
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword,
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    path: ['newPassword'],
    message: 'Choose a different password',
  });
