import { z } from 'zod'

const ALLOWED_CATEGORIES = ['Women', 'Men', 'Unisex']
const ALLOWED_TYPES = ['Tailoring', 'Knitwear', 'Dresses', 'Outerwear', 'Accessories']
const ALLOWED_SIZES = ['XS', 'S', 'M', 'L', 'XL']
export const MAX_FEATURED_PRODUCTS = 4

export const DEFAULT_COLOR_HEX_MAP = Object.freeze({
  Charcoal: '#272826',
  Oat: '#d8cbb6',
  Espresso: '#4d382e',
  Stone: '#9d8c78',
  Black: '#171717',
  Ivory: '#ede4d4',
  Navy: '#1e2a3a',
  Olive: '#4f5946',
  Burgundy: '#5d262c',
  Camel: '#b08968',
  Sand: '#cfc3b0',
  White: '#f5f4f0',
})

export const colorNameSchema = z
  .string()
  .trim()
  .min(2, 'Color name must be at least 2 characters')
  .max(40, 'Color name is too long')
  .regex(/^[a-zA-Z0-9\s'-]+$/, 'Color name contains invalid characters')

export const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-f]{6}$/i, 'Color swatch must be a valid 6-digit hex code')

/**
 * Validates product image URLs strictly:
 *   - Allows relative TRAMA assets (`/trama/...`) or backend uploaded files (`/api/v1/uploads/<uuid>.(jpg|jpeg|png|webp)`)
 *   - Allows external `https://` URLs (blocks `javascript:`, `data:`, `file:`, and internal private/loopback hosts)
 */
const safeImageUrlSchema = z
  .string()
  .trim()
  .min(1, 'Product image is required')
  .max(1024, 'Image URL is too long')
  .refine((val) => {
    if (/^\/trama\/[a-z0-9_-]+\.(webp|png|jpg|jpeg)$/i.test(val)) return true
    if (/^\/api\/v1\/uploads\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/i.test(val)) return true
    try {
      const parsed = new URL(val)
      if (parsed.protocol !== 'https:') return false
      const host = parsed.hostname.toLowerCase()
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host.endsWith('.local') ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
        /^169\.254\./.test(host)
      ) {
        return false
      }
      return true
    } catch {
      return false
    }
  }, 'Image URL must be a valid HTTPS link or an uploaded TRAMA image')

const productImageEntrySchema = z
  .object({
    url: safeImageUrlSchema,
    color: colorNameSchema,
    colorHex: hexColorSchema.optional(),
  })
  .strict()

export const productIdParamsSchema = z
  .object({
    id: z.string().trim().min(2).max(64),
  })
  .strict()

export const listProductsQuerySchema = z
  .object({
    category: z.enum(ALLOWED_CATEGORIES).optional(),
    type: z.enum(ALLOWED_TYPES).optional(),
    search: z.string().trim().max(120).optional(),
    includeInactive: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
  })
  .strict()

export const createProductBodySchema = z
  .object({
    name: z.string().trim().min(2, 'Product name must be at least 2 characters').max(120),
    category: z.enum(ALLOWED_CATEGORIES),
    type: z.enum(ALLOWED_TYPES),
    price: z.coerce.number().positive('Price must be greater than 0').max(100_000),
    // Multi-image gallery where each image is linked to a specific color
    images: z.array(productImageEntrySchema).min(1).max(30).optional(),
    // Backwards-compatible fallback fields if caller sends single imageUrl + colors
    imageUrl: safeImageUrlSchema.optional(),
    colors: z
      .array(colorNameSchema)
      .min(1)
      .max(12)
      .transform((arr) => Array.from(new Set(arr)))
      .optional(),
    badge: z.string().trim().max(24).optional().default(''),
    note: z.string().trim().max(600).optional().default(''),
    defaultStock: z.coerce.number().int().min(0).max(9999).optional().default(5),
  })
  .strict()
  .refine(
    (data) => Boolean((data.images && data.images.length > 0) || (data.imageUrl && data.colors?.length)),
    'Add at least one product image with its assigned color',
  )

export const updateProductBodySchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    category: z.enum(ALLOWED_CATEGORIES).optional(),
    type: z.enum(ALLOWED_TYPES).optional(),
    price: z.coerce.number().positive().max(100_000).optional(),
    images: z.array(productImageEntrySchema).min(1).max(30).optional(),
    imageUrl: safeImageUrlSchema.optional(),
    badge: z.string().trim().max(24).optional(),
    note: z.string().trim().max(600).optional(),
    colors: z
      .array(colorNameSchema)
      .min(1)
      .max(12)
      .transform((arr) => Array.from(new Set(arr)))
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided')

export const updateVariantsBodySchema = z
  .object({
    variants: z
      .array(
        z
          .object({
            color: colorNameSchema,
            colorHex: hexColorSchema.optional(),
            size: z.enum(ALLOWED_SIZES),
            stock: z.coerce.number().int().min(0).max(9999),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict()

export const setFeaturedProductsBodySchema = z
  .object({
    productIds: z
      .array(z.string().trim().min(2).max(64))
      .max(
        MAX_FEATURED_PRODUCTS,
        `You may select at most ${MAX_FEATURED_PRODUCTS} homepage products`,
      )
      .refine((ids) => new Set(ids).size === ids.length, 'Duplicate product IDs are not allowed'),
  })
  .strict()

export { ALLOWED_SIZES }
