import { z } from 'zod';

export const PASSWORD_MIN_LENGTH = 8;

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email('Please enter a valid email address.'));

export const signUpSchema = z.object({
  name: z.string().trim().min(1, 'Please enter your name.').max(100),
  email: emailSchema,
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`)
    .max(200),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Please enter your password.').max(200),
});

export const AUTH_REDIRECT_ERRORS: Record<string, string> = {
  google_unavailable: 'Google sign-in is not configured yet. Use your email and password instead.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_unverified: 'Your Google account email is not verified.',
  google_failed: 'Google sign-in failed. Please try again.',
};

// Only same-site paths are allowed as post-login destinations ("//host" and "/\host" leave the site).
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw || raw[0] !== '/' || raw[1] === '/' || raw[1] === '\\') return null;
  return raw;
}

// The admin console has no self-service registration, so sign-up is hidden on the way to it.
export function isAdminPath(path: string | null | undefined): boolean {
  return path === '/admin' || Boolean(path?.startsWith('/admin/'));
}
