import { Router } from 'express'
import { validateRequest } from '../middlewares/validate.middleware.js'
import { analyticsOverviewQuerySchema } from '../validators/commerce.validator.js'

/**
 * Isolated Route Module: Admin Analytics & Statistics (`/api/v1/analytics`)
 * Strictly protected by Ban Guard + Anti-Spam + Device ID + Admin Session.
 */
export function createAnalyticsRoutes({
  analyticsController,
  banGuard,
  antiSpamGuard,
  deviceGuard,
  requireAdminAuth,
}) {
  const router = Router()

  router.use(
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
  )

  router.get(
    '/overview',
    validateRequest({ query: analyticsOverviewQuerySchema }),
    analyticsController.getOverview,
  )

  return router
}
