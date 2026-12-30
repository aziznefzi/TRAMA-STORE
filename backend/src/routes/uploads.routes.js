import express, { Router } from 'express'
import { validateRequest } from '../middlewares/validate.middleware.js'
import { uploadFilenameParamsSchema } from '../validators/commerce.validator.js'

/**
 * Isolated Route Module: Hardened Product Image Uploads (`/api/v1/uploads`)
 *   - `POST /product-image`: Admin-only, runs Ban + Anti-Spam + Device ID + Admin Auth BEFORE
 *     reading up to 5MB raw JPEG/PNG/WebP bytes, followed by magic-byte verification (blocks SVG/XSS!).
 *   - `GET /:filename`: Protected by Ban + Anti-Spam + strict UUID regex (blocks path traversal).
 */
export function createUploadsRoutes({
  uploadsController,
  banGuard,
  antiSpamGuard,
  deviceGuard,
  requireAdminAuth,
}) {
  const router = Router()

  router.post(
    '/product-image',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp'],
      limit: '5mb',
    }),
    uploadsController.uploadProductImage,
  )

  router.get(
    '/:filename',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    validateRequest({ params: uploadFilenameParamsSchema }),
    uploadsController.serveProductImage,
  )

  return router
}
