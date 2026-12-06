import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().email('Invalid email address').transform((v) => v.toLowerCase()),
  fullName: z.string().trim().min(1, 'Full name is required').max(120),
  studentCode: z
    .string()
    .trim()
    .max(50)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or student code is required'),
  password: z.string().min(1, 'Password is required'),
});

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .optional()
  .default({});

export const heartbeatSchema = z
  .object({
    currentPath: z.string().trim().min(1).max(255).optional().default('/'),
  })
  .optional()
  .default({ currentPath: '/' });
