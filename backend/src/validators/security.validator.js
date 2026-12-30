import { z } from 'zod'

export const revokeBanParamsSchema = z
  .object({
    id: z.string().trim().min(5).max(64),
  })
  .strict()

export const revokeBanBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(240).default('Revoked by Studio Admin'),
  })
  .strict()

export const auditLogsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict()

export const listBansQuerySchema = z
  .object({
    includeInactive: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
  })
  .strict()
