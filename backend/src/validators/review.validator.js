import { z } from 'zod'

export const MAX_FEATURED_REVIEWS = 3

export const reviewIdParamsSchema = z
  .object({
    id: z.string().trim().min(4).max(64),
  })
  .strict()

export const listReviewsQuerySchema = z
  .object({
    rating: z.coerce.number().int().min(1).max(5).optional(),
    featured: z.enum(['true', 'false']).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional().default(100),
  })
  .strict()

export const createReviewBodySchema = z
  .object({
    customerName: z
      .string()
      .trim()
      .min(2, 'Please enter your name (at least 2 characters).')
      .max(80, 'Name must be 80 characters or fewer.'),
    customerLocation: z
      .string()
      .trim()
      .max(80, 'City or location must be 80 characters or fewer.')
      .optional()
      .default(''),
    productName: z
      .string()
      .trim()
      .max(120, 'Garment name must be 120 characters or fewer.')
      .optional()
      .default(''),
    rating: z.coerce
      .number()
      .int('Rating must be a whole number from 1 to 5.')
      .min(1, 'Rating must be between 1 and 5 stars.')
      .max(5, 'Rating must be between 1 and 5 stars.'),
    comment: z
      .string()
      .trim()
      .min(10, 'Please share at least 10 characters about your experience.')
      .max(600, 'Review must be 600 characters or fewer.'),
    // Hidden honeypot trap for antiSpamGuard (invisible to humans)
    website: z.string().max(256).optional().default(''),
  })
  .strict()

export const updateFeaturedReviewsBodySchema = z
  .object({
    reviewIds: z
      .array(z.string().trim().min(4).max(64))
      .max(MAX_FEATURED_REVIEWS, `At most ${MAX_FEATURED_REVIEWS} reviews can be featured on the storefront.`)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Duplicate review IDs are not allowed.',
      }),
  })
  .strict()
