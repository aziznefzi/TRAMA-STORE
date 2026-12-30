import { z } from 'zod'
import { ALLOWED_COLORS, ALLOWED_SIZES } from './product.validator.js'

export const ORDER_STATUS_VALUES = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED']

export const orderIdParamsSchema = z
  .object({
    id: z.string().trim().min(4).max(64),
  })
  .strict()

export const listOrdersQuerySchema = z
  .object({
    status: z.enum(ORDER_STATUS_VALUES).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional().default(100),
  })
  .strict()

/**
 * Guest checkout schema:
 * SECURITY INVARIANT — NEVER accepts unit prices, discounts, shipping, or totals from client!
 * Backend computes 100% of money & stock atomically from PostgreSQL.
 */
export const createOrderBodySchema = z
  .object({
    customerName: z.string().trim().min(2, 'Full name is required').max(120),
    customerEmail: z.string().trim().email('Valid email address is required').max(254),
    customerPhone: z
      .string()
      .trim()
      .min(6, 'Phone number is required')
      .max(32)
      .regex(/^[+\d\s().-]+$/, 'Phone number contains invalid characters'),
    shippingAddress: z.string().trim().min(4, 'Shipping address is required').max(240),
    shippingCity: z.string().trim().min(2, 'City is required').max(100),
    deliveryNotes: z.string().trim().max(400).optional().default(''),
    paymentMethod: z.enum(['Card', 'Cash on Delivery']),
    couponCode: z.string().trim().max(32).optional().default(''),
    items: z
      .array(
        z
          .object({
            productId: z.string().trim().min(2).max(64),
            color: z.enum(ALLOWED_COLORS),
            size: z.enum(ALLOWED_SIZES),
            qty: z.coerce.number().int().min(1).max(20),
          })
          .strict(),
      )
      .min(1, 'Order must contain at least one item')
      .max(25),
    // Hidden honeypot trap for antiSpamGuard (invisible to humans)
    website: z.string().max(256).optional().default(''),
  })
  .strict()

export const updateOrderStatusBodySchema = z
  .object({
    status: z.enum(ORDER_STATUS_VALUES),
  })
  .strict()
