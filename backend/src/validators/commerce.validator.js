import { z } from 'zod'

export const validateCouponBodySchema = z
  .object({
    code: z.string().trim().min(2).max(32),
    website: z.string().max(256).optional().default(''),
  })
  .strict()

export const couponCodeParamsSchema = z
  .object({
    code: z.string().trim().min(2).max(32),
  })
  .strict()

export const analyticsOverviewQuerySchema = z
  .object({
    days: z.coerce.number().int().min(1).max(365).optional().default(30),
  })
  .strict()

export const uploadFilenameParamsSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .regex(/^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/i, 'Invalid file identifier'),
  })
  .strict()
