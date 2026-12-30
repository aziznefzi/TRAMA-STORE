import { Router } from 'express'
import { validateRequest } from '../middlewares/validate.middleware.js'
import {
  createReviewBodySchema,
  listReviewsQuerySchema,
  reviewIdParamsSchema,
  updateFeaturedReviewsBodySchema,
} from '../validators/review.validator.js'

/**
 * Isolated Route Module: Customer Reviews & Admin Featured Curation (`/api/v1/reviews`)
 *   - Public `GET /featured` returns ONLY the up to 3 Admin-selected storefront reviews.
 *   - Guest `POST /` enforces Ban Guard + Review Anti-Spam Profile + Honeypot + Device ID + Strict Zod.
 *   - Admin `GET /`, `PUT /featured`, and `DELETE /:id` enforce Ban + Anti-Spam + Device + Admin Session.
 */
export function createReviewsRoutes({
  reviewsController,
  banGuard,
  antiSpamGuard,
  deviceGuard,
  requireAdminAuth,
}) {
  const router = Router()

  // Public Storefront Showcase (up to 3 Admin-chosen reviews)
  router.get(
    '/featured',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    reviewsController.listFeatured,
  )

  // Guest Review Submission (no customer login; protected by Ban + Review Anti-Spam + Honeypot + Device ID)
  router.post(
    '/',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'review' }),
    deviceGuard.requireValidDeviceId,
    validateRequest({ body: createReviewBodySchema }),
    reviewsController.create,
  )

  // Admin-Only Review Management & 3-Slot Curation
  router.get(
    '/',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ query: listReviewsQuerySchema }),
    reviewsController.listAdmin,
  )

  router.put(
    '/featured',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ body: updateFeaturedReviewsBodySchema }),
    reviewsController.setFeatured,
  )

  router.delete(
    '/:id',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ params: reviewIdParamsSchema }),
    reviewsController.remove,
  )

  return router
}
