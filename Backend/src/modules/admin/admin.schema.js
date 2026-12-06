import { z } from 'zod';

export const listUsersQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED']).optional(),
  role: z.enum(['USER', 'ADMIN']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createUserSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Valid email is required')
    .transform((v) => v.toLowerCase()),
  fullName: z.string().trim().min(1, 'Full name is required').max(120),
  studentCode: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  role: z.enum(['USER', 'ADMIN']).default('USER'),
  status: z.enum(['ACTIVE', 'PENDING']).default('ACTIVE'),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED']),
});

export const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const updateSettingsSchema = z
  .object({
    require_user_approval: z.boolean().optional(),
    allow_self_registration: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.require_user_approval !== undefined ||
      data.allow_self_registration !== undefined,
    { message: 'At least one setting must be provided' }
  );
